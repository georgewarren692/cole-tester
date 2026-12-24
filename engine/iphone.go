package main

// iPhones and iPads over the cable. Apple's own Windows driver (from the free "Apple Devices" app or iTunes)
// shares the cable on 127.0.0.1:27015; we ask it for the phone, and the phone's "lockdown" service for the facts.
// Read only: nothing on the phone is changed, apart from the phone remembering this computer as trusted.

import (
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha1"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	_ "embed"
	"encoding/asn1"
	"encoding/binary"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"time"
)

// A Mac has the driver built in, on a socket of its own.
var muxNetwork, muxAddress = func() (string, string) {
	if runtime.GOOS == "darwin" {
		return "unix", "/var/run/usbmuxd"
	}
	return "tcp", "127.0.0.1:27015"
}()

const lockdownPort = 62078

//go:embed apple_models.json
var appleModelsJSON []byte
var appleModels = func() map[string]string { m := map[string]string{}; json.Unmarshal(appleModelsJSON, &m); return m }()

// ── The cable ── Apple's driver, one connection per question ──

type muxPhone struct {
	id   int64
	udid string
	// For a watch, which is reached through its iPhone (watch.go). nil: straight down the cable.
	dial func(port uint16) (net.Conn, error)
}

func (p muxPhone) connect(port uint16) (net.Conn, error) {
	if p.dial != nil {
		return p.dial(port)
	}
	return muxConnect(p.id, port)
}

func muxDial() (net.Conn, error) {
	c, err := net.DialTimeout(muxNetwork, muxAddress, 2*time.Second)
	if err == nil {
		c.SetDeadline(time.Now().Add(20 * time.Second))
	}
	return c, err
}

func muxAsk(c net.Conn, q dict) (dict, error) {
	q["ClientVersionString"], q["ProgName"], q["kLibUSBMuxVersion"] = "COLE Tester", "COLE Tester", 3
	body := writePlist(q)
	head := make([]byte, 16)
	binary.LittleEndian.PutUint32(head, uint32(len(body)+16))
	binary.LittleEndian.PutUint32(head[4:], 1) // version: property lists
	binary.LittleEndian.PutUint32(head[8:], 8) // message: a property list
	binary.LittleEndian.PutUint32(head[12:], 1)
	if _, err := c.Write(append(head, body...)); err != nil {
		return nil, err
	}
	if _, err := io.ReadFull(c, head); err != nil {
		return nil, err
	}
	n := binary.LittleEndian.Uint32(head)
	if n < 16 || n > 8<<20 {
		return nil, errors.New("unexpected answer from Apple's driver")
	}
	body = make([]byte, n-16)
	if _, err := io.ReadFull(c, body); err != nil {
		return nil, err
	}
	v, err := readPlist(body)
	d, _ := v.(dict)
	return d, err
}

// muxPhones lists what is plugged in by cable (Wi-Fi ones are left out).
func muxPhones() ([]muxPhone, error) {
	c, err := muxDial()
	if err != nil {
		return nil, err
	}
	defer c.Close()
	d, err := muxAsk(c, dict{"MessageType": "ListDevices"})
	if err != nil {
		return nil, err
	}
	var out []muxPhone
	list, _ := d["DeviceList"].([]any)
	for _, x := range list {
		item, _ := x.(dict)
		p, _ := item["Properties"].(dict)
		if str(p, "ConnectionType") == "Network" {
			continue
		}
		id := num(item, "DeviceID")
		if id == 0 {
			id = num(p, "DeviceID")
		}
		out = append(out, muxPhone{id: id, udid: str(p, "SerialNumber")})
	}
	return out, nil
}

// muxConnect opens a line to one port on the phone itself.
func muxConnect(id int64, port uint16) (net.Conn, error) {
	c, err := muxDial()
	if err != nil {
		return nil, err
	}
	d, err := muxAsk(c, dict{"MessageType": "Connect", "DeviceID": id, "PortNumber": int(port>>8 | port<<8)})
	if err == nil && num(d, "Number") != 0 {
		err = fmt.Errorf("the phone refused the connection (%d)", num(d, "Number"))
	}
	if err != nil {
		c.Close()
		return nil, err
	}
	return c, nil
}

// ── The phone ── questions and answers, each with its length in front ──

func phoneAsk(c net.Conn, q dict) (dict, error) {
	body := writePlist(q)
	if _, err := c.Write(append(binary.BigEndian.AppendUint32(nil, uint32(len(body))), body...)); err != nil {
		return nil, err
	}
	head := make([]byte, 4)
	if _, err := io.ReadFull(c, head); err != nil {
		return nil, err
	}
	n := binary.BigEndian.Uint32(head)
	if n > 32<<20 {
		return nil, errors.New("unexpected answer from the phone")
	}
	body = make([]byte, n)
	if _, err := io.ReadFull(c, body); err != nil {
		return nil, err
	}
	v, err := readPlist(body)
	if err != nil {
		return nil, err
	}
	d, _ := v.(dict)
	if e := str(d, "Error"); e != "" {
		return d, errors.New(e)
	}
	return d, nil
}

func lockdownValue(c net.Conn, domain, key string) (any, error) {
	q := dict{"Label": "COLE Tester", "Request": "GetValue"}
	if domain != "" {
		q["Domain"] = domain
	}
	if key != "" {
		q["Key"] = key
	}
	d, err := phoneAsk(c, q)
	return d["Value"], err
}

// ── Trust ── the "Trust This Computer?" question, and the certificates that come with it ──

func pairFile(udid string) string {
	return filepath.Join(homeDir(), "trusted", filepath.Base(udid)+".plist")
}

func loadPair(udid string) dict {
	if c, err := muxDial(); err == nil {
		defer c.Close()
		if d, err := muxAsk(c, dict{"MessageType": "ReadPairRecord", "PairRecordID": udid}); err == nil {
			if raw, ok := d["PairRecordData"].([]byte); ok {
				if v, err := readPlist(raw); err == nil {
					if r, ok := v.(dict); ok && r["HostCertificate"] != nil {
						return r
					}
				}
			}
		}
	}
	for _, f := range []string{pairFile(udid), filepath.Join(os.Getenv("ProgramData"), "Apple", "Lockdown", filepath.Base(udid)+".plist")} {
		if raw, err := os.ReadFile(f); err == nil {
			if v, err := readPlist(raw); err == nil {
				if r, ok := v.(dict); ok && r["HostCertificate"] != nil {
					return r
				}
			}
		}
	}
	return nil
}

func newPair(c net.Conn, p muxPhone) (dict, error) {
	v, err := lockdownValue(c, "", "DevicePublicKey")
	if err != nil {
		return nil, err
	}
	raw, _ := v.([]byte)
	rec, err := makeCertificates(raw)
	if err != nil {
		return nil, err
	}
	wifi, _ := lockdownValue(c, "", "WiFiAddress")
	rec["WiFiMACAddress"], _ = wifi.(string)
	rec["HostID"] = newUUID()
	rec["SystemBUID"] = newUUID()
	if m, err := muxDial(); err == nil {
		if d, err := muxAsk(m, dict{"MessageType": "ReadBUID"}); err == nil && str(d, "BUID") != "" {
			rec["SystemBUID"] = str(d, "BUID")
		}
		m.Close()
	}
	host, _ := os.Hostname()
	send := dict{}
	for k, v := range rec {
		if k != "HostPrivateKey" { // stays on this computer
			send[k] = v
		}
	}
	d, err := phoneAsk(c, dict{"Label": "COLE Tester", "Request": "Pair", "PairRecord": send, "ProtocolVersion": "2",
		"HostName": host, "PairingOptions": dict{"ExtendedPairingErrors": true}})
	if err != nil {
		return nil, err
	}
	if bag, ok := d["EscrowBag"].([]byte); ok {
		rec["EscrowBag"] = bag
	}
	data := writePlist(rec)
	if p.dial != nil { // a watch: Apple's driver has no record of it, so it's only kept here
	} else if m, err := muxDial(); err == nil { // Apple's driver remembers it, so the phone only asks once
		a, err := muxAsk(m, dict{"MessageType": "SavePairRecord", "PairRecordID": p.udid, "PairRecordData": data, "DeviceID": p.id})
		m.Close()
		if n, ok := a["Number"].(int64); err == nil && ok && n == 0 && loadPair(p.udid) != nil {
			return rec, nil
		}
	}
	if os.MkdirAll(filepath.Dir(pairFile(p.udid)), 0o700) == nil {
		os.WriteFile(pairFile(p.udid), data, 0o600)
	}
	return rec, nil
}

func newUUID() string {
	b := make([]byte, 16)
	rand.Read(b)
	return strings.ToUpper(fmt.Sprintf("%x-%x-%x-%x-%x", b[:4], b[4:6], b[6:8], b[8:10], b[10:]))
}

// makeCertificates builds the three certificates a phone expects: a root, one for us, one for the phone's own key.
func makeCertificates(phoneKey []byte) (dict, error) {
	block, _ := pem.Decode(phoneKey)
	if block == nil {
		return nil, errors.New("the phone didn't give its key")
	}
	pub, err := x509.ParsePKCS1PublicKey(block.Bytes)
	if err != nil {
		any, err2 := x509.ParsePKIXPublicKey(block.Bytes)
		var ok bool
		if pub, ok = any.(*rsa.PublicKey); err2 != nil || !ok {
			return nil, err
		}
	}
	rootKey, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		return nil, err
	}
	hostKey, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		return nil, err
	}
	base := func(ca bool) *x509.Certificate {
		t := &x509.Certificate{SerialNumber: big.NewInt(1), Subject: pkix.Name{}, NotBefore: time.Now().Add(-time.Minute),
			NotAfter: time.Now().AddDate(10, 0, 0), BasicConstraintsValid: true, IsCA: ca, SignatureAlgorithm: x509.SHA256WithRSA}
		if !ca {
			t.KeyUsage = x509.KeyUsageDigitalSignature | x509.KeyUsageKeyEncipherment
		}
		return t
	}
	root := base(true)
	rootDER, err := x509.CreateCertificate(rand.Reader, root, root, &rootKey.PublicKey, rootKey)
	if err != nil {
		return nil, err
	}
	hostDER, err := x509.CreateCertificate(rand.Reader, base(false), root, &hostKey.PublicKey, rootKey)
	if err != nil {
		return nil, err
	}
	phone := base(false)
	bits, _ := asn1.Marshal(struct {
		N *big.Int
		E int
	}{pub.N, pub.E})
	id := sha1.Sum(bits)
	phone.SubjectKeyId = id[:]
	phoneDER, err := x509.CreateCertificate(rand.Reader, phone, root, pub, rootKey)
	if err != nil {
		return nil, err
	}
	cert := func(der []byte) []byte { return pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der}) }
	key := func(k *rsa.PrivateKey) []byte {
		der, _ := x509.MarshalPKCS8PrivateKey(k)
		return pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: der})
	}
	return dict{"RootCertificate": cert(rootDER), "HostCertificate": cert(hostDER), "DeviceCertificate": cert(phoneDER),
		"RootPrivateKey": key(rootKey), "HostPrivateKey": key(hostKey)}, nil
}

// secure switches a line to the phone over to encryption, using the trust record.
func secure(c net.Conn, rec dict) (net.Conn, error) {
	cert, _ := rec["HostCertificate"].([]byte)
	key, _ := rec["HostPrivateKey"].([]byte)
	pair, err := tls.X509KeyPair(cert, key)
	if err != nil {
		return nil, err
	}
	var suites []uint16
	for _, s := range append(tls.CipherSuites(), tls.InsecureCipherSuites()...) { // older iPhones only know the older ones
		suites = append(suites, s.ID)
	}
	// The other end is the phone on our own cable, with a certificate made during pairing: there is no name to check.
	t := tls.Client(c, &tls.Config{Certificates: []tls.Certificate{pair}, InsecureSkipVerify: true, MinVersion: tls.VersionTLS10, CipherSuites: suites})
	if err := t.Handshake(); err != nil {
		return nil, err
	}
	return t, nil
}

// ── Reading one phone ──

// phoneLine is a trusted conversation with one phone. If a question gets stuck, the next one starts on a new line.
type phoneLine struct {
	p   muxPhone
	rec dict
	c   net.Conn
}

var questionTime = 12 * time.Second

func startSession(c net.Conn, rec dict) (net.Conn, error) {
	s, err := phoneAsk(c, dict{"Label": "COLE Tester", "Request": "StartSession", "HostID": str(rec, "HostID"), "SystemBUID": str(rec, "SystemBUID")})
	if err != nil {
		return c, err
	}
	if on, _ := s["EnableSessionSSL"].(bool); on {
		return secure(c, rec)
	}
	return c, nil
}

// ask puts one question, on a new line if the last one broke.
func (l *phoneLine) ask(q dict) (dict, error) {
	if l.c == nil {
		c, err := l.p.connect(lockdownPort)
		if err != nil {
			return nil, err
		}
		s, err := startSession(c, l.rec)
		if err != nil {
			c.Close()
			return nil, err
		}
		l.c = s
	}
	l.c.SetDeadline(time.Now().Add(questionTime))
	q["Label"] = "COLE Tester"
	d, err := phoneAsk(l.c, q)
	if err != nil && str(d, "Error") == "" { // the line broke or timed out, not a polite no
		l.c.Close()
		l.c = nil
	}
	return d, err
}

// value asks for one fact, trying each {domain, key} until the phone gives it.
func (l *phoneLine) value(places ...[2]string) (v any, err error) {
	for _, p := range places {
		q := dict{"Request": "GetValue", "Key": p[1]}
		if p[0] != "" {
			q["Domain"] = p[0]
		}
		var d dict
		if d, err = l.ask(q); err == nil && d["Value"] != nil {
			return d["Value"], nil
		}
	}
	if err == nil {
		err = errors.New("the phone gave no answer")
	}
	return nil, err
}

// trusted opens a conversation with a phone, asking for its trust if this computer doesn't have it yet. If it can't,
// the Device says what staff should do.
func trusted(p muxPhone, d Device) (*phoneLine, Device) {
	c, err := p.connect(lockdownPort)
	if err != nil {
		d.Note = "Couldn't talk to it. Unplug it, unlock it and plug it back in."
		return nil, d
	}
	rec := loadPair(p.udid)
	var open net.Conn
	if rec != nil {
		if open, err = startSession(c, rec); err != nil { // the phone has forgotten this computer
			c.Close()
			os.Remove(pairFile(p.udid))
			rec = nil
			if c, err = p.connect(lockdownPort); err != nil {
				d.Note = "Couldn't talk to it. Unplug it, unlock it and plug it back in."
				return nil, d
			}
		}
	}
	if rec == nil {
		if rec, err = newPair(c, p); err != nil {
			c.Close()
			d.State = "action"
			switch {
			case strings.Contains(err.Error(), "PasswordProtected"):
				d.Note = "Unlock it with its passcode, and leave it plugged in."
			case strings.Contains(err.Error(), "UserDenied"):
				d.Note = "\"Don't Trust\" was tapped. Unplug it, plug it back in and tap Trust."
			default:
				d.Note = "Unlock it and tap Trust, then type its passcode."
				if runtime.GOOS == "darwin" {
					d.Note += " If the Mac asks to let an accessory connect, choose Allow."
				}
			}
			return nil, d
		}
		if open, err = startSession(c, rec); err != nil {
			c.Close()
			d.Note = "It's trusted now, but it didn't answer. Press Check again."
			return nil, d
		}
	}
	return &phoneLine{p: p, rec: rec, c: open}, d
}

func (l *phoneLine) close() {
	if l.c != nil {
		l.c.Close()
	}
}

func readIPhone(p muxPhone) Device {
	l, d := trusted(p, Device{ID: "apple:" + p.udid, Kind: "phone", Name: "iPhone or iPad", State: "error"})
	if l == nil {
		return d
	}
	defer l.close()

	r, err := l.ask(dict{"Request": "GetValue"})
	all, _ := r["Value"].(dict)
	if err != nil || all == nil {
		d.Note = "It didn't answer. Unlock it and press Check again."
		return d
	}
	// NOTE: ask for single facts. Asking for all of disk_usage makes the phone add up everything on it, which took so
	// long on a real iPhone 13 (iOS 27) that nothing after it was read either.
	var why []string
	note := func(what string, err error) {
		if err != nil {
			why = append(why, what+": "+plainError(err))
		}
	}
	bat, err := iphoneBattery(l)
	note("battery", err)
	findMy, err := l.value([2]string{"com.apple.fmip", "IsAssociated"})
	note("Find My", err)
	size, err := l.value([2]string{"com.apple.disk_usage", "TotalDiskCapacity"}, [2]string{"com.apple.disk_usage.factory", "TotalDiskCapacity"})
	note("storage", err)
	managed, _ := l.value([2]string{"com.apple.mobile.chaperone", "DeviceIsChaperoned"})
	d = iphoneDevice(d, all, dict{"TotalDiskCapacity": size}, dict{"IsAssociated": findMy}, dict{"DeviceIsChaperoned": managed}, bat)
	d.Why = strings.Join(why, "; ")
	return d
}

// plainError is short and holds nothing private, so it can be passed on when asking for help.
func plainError(err error) string {
	var n net.Error
	if errors.As(err, &n) && n.Timeout() {
		return "took too long"
	}
	s := err.Error()
	return s[:min(len(s), 250)]
}

// iphoneBattery asks the phone's diagnostics service about its battery. The figures have moved about between iOS
// versions, so it looks in each place until it has enough to work out the health.
func iphoneBattery(l *phoneLine) (dict, error) {
	s, err := l.ask(dict{"Request": "StartService", "Service": "com.apple.mobile.diagnostics_relay"})
	if err != nil {
		return nil, err
	}
	line, err := l.p.connect(uint16(num(s, "Port")))
	if err != nil {
		return nil, err
	}
	defer func() { line.Close() }()
	if on, _ := s["EnableServiceSSL"].(bool); on {
		t, err := secure(line, l.rec)
		if err != nil {
			return nil, err
		}
		line = t
	}
	found, last := dict{}, errors.New("no battery figures given")
	for _, q := range []dict{{"EntryClass": "IOPMPowerSource"}, {"EntryName": "AppleSmartBattery"}, {"EntryClass": "AppleSmartBatteryPack"}} {
		q["Request"] = "IORegistry"
		line.SetDeadline(time.Now().Add(questionTime))
		r, err := phoneAsk(line, q)
		if err != nil {
			last = err
			break
		}
		if st := str(r, "Status"); st != "" && st != "Success" {
			last = errors.New("the phone said " + st)
			continue
		}
		diag, _ := r["Diagnostics"].(dict)
		reg, _ := diag["IORegistry"].(dict)
		for k, v := range reg {
			if _, have := found[k]; !have {
				found[k] = v
			} else if a, ok := found[k].(dict); ok && k == "BatteryData" {
				if b, ok := v.(dict); ok {
					for k2, v2 := range b {
						if _, have := a[k2]; !have {
							a[k2] = v2
						}
					}
				}
			}
		}
		if _, _, known := appleBattery(found); known {
			return found, nil
		}
	}
	if len(found) > 0 { // which figures it does give, by name only, so the right one can be found
		var names []string
		inner, _ := found["BatteryData"].(dict)
		for _, m := range []dict{found, inner} {
			for k := range m {
				if strings.Contains(k, "Capacity") || strings.Contains(k, "Health") || strings.Contains(k, "Cycle") {
					names = append(names, k)
				}
			}
		}
		sort.Strings(names)
		return found, errors.New("no full capacity. It gives " + strings.Join(names, ", "))
	}
	return nil, last
}

// iphoneDevice turns the phone's answers into the lines staff see.
func iphoneDevice(d Device, all, disk, findMy, managed, bat dict) Device {
	d.State, d.Note = "ready", ""
	d.Name = appleModels[str(all, "ProductType")]
	if d.Name == "" {
		d.Name = strings.TrimSpace(str(all, "DeviceClass") + " " + str(all, "ProductType"))
	}
	system := "iOS"
	if str(all, "DeviceClass") == "iPad" {
		system = "iPadOS"
	}
	size := num(disk, "TotalDiskCapacity")
	d.add("Model", d.Name, "")
	if size > 0 {
		d.add("Storage", phoneStorage(size), "")
	} else {
		d.add("Storage", "Not given. Look in Settings > General > About", "")
	}
	d.addScreen(appleScreen(d.Name))
	d.add("Software", system+" "+str(all, "ProductVersion"), "")

	// Battery health: the only exact figure is the one in Settings (Apple's own readings over the cable can be a few
	// percent off it), so staff enter that. Only on devices whose Settings show it: iPhone 6 and later on iOS 11.3 and
	// later, and some newer iPads.
	health, cycles, known := appleBattery(bat)
	switch shows := batteryInSettings(str(all, "ProductType"), str(all, "ProductVersion")); shows {
	case "yes", "maybe":
		d.Asks = append(d.Asks, "battery")
		if known {
			d.Estimate = health
		}
		where := "Settings, Battery, Battery Health"
		if shows == "maybe" {
			where += " (if this iPad has it)"
		}
		d.add("Battery health", "Enter it from "+where, "check")
	default:
		d.add("Battery health", shows, "")
	}
	if cycles >= 0 {
		d.add("Charge cycles", fmt.Sprint(cycles), "")
	}
	if on, ok := findMy["IsAssociated"].(bool); ok && on {
		d.add("Find My", "ON. It's locked to someone's Apple account. Don't buy or sell it until it's off", "fail")
	} else if ok {
		d.add("Find My", "Off", "pass")
	} else {
		d.add("Find My", "Couldn't tell. Open Settings and tap the name at the top, then Find My", "check")
	}
	if s := str(all, "ActivationState"); s != "" && !strings.HasSuffix(s, "Activated") {
		d.add("Activation", "Not activated ("+s+")", "check")
	}
	if on, _ := managed["DeviceIsChaperoned"].(bool); on {
		d.add("Managed", "Controlled by a company or school", "fail")
	}
	d.add("Serial number", str(all, "SerialNumber"), "")
	d.add("IMEI", str(all, "InternationalMobileEquipmentIdentity"), "")
	d.Specs = strings.Join(nonEmpty(d.Name, phoneStorage(size), system+" "+str(all, "ProductVersion")), ", ")
	return d
}

// appleBattery works out health from the battery's own figures. They have moved about between iOS versions.
func appleBattery(b dict) (health int, cycles int64, known bool) {
	cycles = -1
	if b == nil {
		return
	}
	inner, _ := b["BatteryData"].(dict)
	get := func(k string) int64 {
		if n := num(b, k); n > 0 {
			return n
		}
		return num(inner, k)
	}
	if _, ok := b["CycleCount"]; ok {
		cycles = num(b, "CycleCount")
	} else if _, ok := inner["CycleCount"]; ok {
		cycles = num(inner, "CycleCount")
	}
	design := get("DesignCapacity")
	for _, k := range []string{"NominalChargeCapacity", "AppleRawMaxCapacity", "FullChargeCapacity"} {
		if full := get(k); design > 200 && full > 200 {
			return min(100, int((full*100+design/2)/design)), cycles, true
		}
	}
	return
}

// batteryInSettings says whether this device shows Battery Health in its Settings: "yes", "maybe" (iPads: only the
// newest show it), or why not.
func batteryInSettings(productType, version string) string {
	var major int
	if strings.HasPrefix(productType, "iPhone") {
		fmt.Sscanf(strings.TrimPrefix(productType, "iPhone"), "%d", &major)
		if major > 0 && major < 7 {
			return "Not shown on iPhones before the iPhone 6"
		}
		if v := strings.Split(version+".0.0", "."); atoi(v[0]) < 11 || (atoi(v[0]) == 11 && atoi(v[1]) < 3) {
			return "Not shown before iOS 11.3. Update it to see Battery Health"
		}
		return "yes"
	}
	if strings.HasPrefix(productType, "iPad") {
		return "maybe"
	}
	return "Not shown on this device"
}

func atoi(s string) int { n := 0; fmt.Sscanf(s, "%d", &n); return n }
