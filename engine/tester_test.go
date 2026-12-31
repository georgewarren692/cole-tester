package main

// Checks with pretend devices: a stand-in iPhone that talks the real language over a real encrypted line, and
// saved answers for Android phones, cameras and laptops.

import (
	"crypto/rand"
	"crypto/rsa"
	"crypto/tls"
	"crypto/x509"
	"encoding/binary"
	"encoding/json"
	"encoding/pem"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"
)

func value(d Device, label string) string {
	for _, r := range d.Rows {
		if r.Label == label {
			return r.Mark + "|" + r.Value
		}
	}
	return "missing"
}

func asks(d Device, what string) bool {
	for _, a := range d.Asks {
		if a == what {
			return true
		}
	}
	return false
}

func want(t *testing.T, d Device, pairs ...string) {
	t.Helper()
	for i := 0; i < len(pairs); i += 2 {
		if got := value(d, pairs[i]); got != pairs[i+1] {
			t.Errorf("%s: %s = %q, want %q", d.Name, pairs[i], got, pairs[i+1])
		}
	}
}

// ── A pretend iPhone ── Apple's driver, the phone's lockdown service and its diagnostics, in one ──

type fakePhone struct {
	key       *rsa.PrivateKey
	trusted   dict
	pairError string
	forget    bool
	findMy    bool
	stuck     string // a question it never answers
	oldPlace  bool   // battery figures only in the last place looked
	isWatch   bool
	watch     *fakePhone // the watch paired with it
}

func (f *fakePhone) listen(t *testing.T) {
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	muxNetwork, muxAddress = "tcp", l.Addr().String()
	t.Setenv("LOCALAPPDATA", t.TempDir())
	t.Cleanup(func() { l.Close() })
	go func() {
		for {
			c, err := l.Accept()
			if err != nil {
				return
			}
			go f.mux(c)
		}
	}()
}

func (f *fakePhone) mux(c net.Conn) {
	defer c.Close()
	for {
		head := make([]byte, 16)
		if _, err := io.ReadFull(c, head); err != nil {
			return
		}
		body := make([]byte, binary.LittleEndian.Uint32(head)-16)
		io.ReadFull(c, body)
		v, _ := readPlist(body)
		q := v.(dict)
		reply := func(d dict) {
			b := writePlist(d)
			binary.LittleEndian.PutUint32(head, uint32(len(b)+16))
			c.Write(append(head, b...))
		}
		switch q["MessageType"] {
		case "ListDevices":
			// A real driver answers with a list, which writePlist doesn't need to make: spell it out.
			b := []byte(`<plist version="1.0"><dict><key>DeviceList</key><array><dict><key>DeviceID</key><integer>7</integer><key>Properties</key><dict><key>ConnectionType</key><string>USB</string><key>SerialNumber</key><string>UDID-1</string></dict></dict><dict><key>DeviceID</key><integer>8</integer><key>Properties</key><dict><key>ConnectionType</key><string>Network</string><key>SerialNumber</key><string>UDID-2</string></dict></dict></array></dict></plist>`)
			binary.LittleEndian.PutUint32(head, uint32(len(b)+16))
			c.Write(append(head, b...))
		case "Connect":
			port := uint16(num(q, "PortNumber"))
			port = port>>8 | port<<8
			reply(dict{"MessageType": "Result", "Number": 0})
			if port == lockdownPort {
				f.lockdown(c)
			} else if port == 50001 {
				f.diagnostics(c)
			} else if port == 50002 {
				f.companion(f.tls(c))
			} else if port >= 51000 && f.watch != nil { // passed on to the watch: 51000 is its lockdown
				if port == 51000 {
					f.watch.lockdown(c)
				} else {
					f.watch.diagnostics(c)
				}
			}
			return
		case "ReadBUID":
			reply(dict{"BUID": "BUID-1"})
		default:
			reply(dict{"MessageType": "Result", "Number": 2})
		}
	}
}

func hear(c net.Conn) (dict, bool) {
	head := make([]byte, 4)
	if _, err := io.ReadFull(c, head); err != nil {
		return nil, false
	}
	body := make([]byte, binary.BigEndian.Uint32(head))
	io.ReadFull(c, body)
	v, err := readPlist(body)
	d, _ := v.(dict)
	return d, err == nil
}
func say(c net.Conn, d dict) {
	b := writePlist(d)
	c.Write(append(binary.BigEndian.AppendUint32(nil, uint32(len(b))), b...))
}

// tls makes the phone's side of the secure line, insisting on the certificate that was handed over at pairing.
func (f *fakePhone) tls(c net.Conn) net.Conn {
	block, _ := pem.Decode(f.trusted["DeviceCertificate"].([]byte))
	root, _ := pem.Decode(f.trusted["RootCertificate"].([]byte))
	ca, _ := x509.ParseCertificate(root.Bytes)
	pool := x509.NewCertPool()
	pool.AddCert(ca)
	return tls.Server(c, &tls.Config{Certificates: []tls.Certificate{{Certificate: [][]byte{block.Bytes}, PrivateKey: f.key}},
		ClientAuth: tls.RequireAnyClientCert, ClientCAs: pool, VerifyPeerCertificate: func(raw [][]byte, _ [][]*x509.Certificate) error {
			got, err := x509.ParseCertificate(raw[0])
			if err != nil {
				return err
			}
			return ca.CheckSignature(got.SignatureAlgorithm, got.RawTBSCertificate, got.Signature)
		}})
}

func (f *fakePhone) lockdown(c net.Conn) {
	open := false
	for {
		q, ok := hear(c)
		if !ok {
			return
		}
		switch q["Request"] {
		case "GetValue":
			switch {
			case q["Key"] == "DevicePublicKey":
				say(c, dict{"Value": pem.EncodeToMemory(&pem.Block{Type: "RSA PUBLIC KEY", Bytes: x509.MarshalPKCS1PublicKey(&f.key.PublicKey)})})
			case q["Key"] == "WiFiAddress":
				say(c, dict{"Value": "aa:bb"})
			case !open:
				say(c, dict{"Error": "InvalidService"})
			case q["Domain"] == "com.apple.disk_usage" && q["Key"] == nil || q["Key"] == f.stuck && f.stuck != "":
				time.Sleep(time.Hour) // a real phone adds up everything on it
			case q["Domain"] == "com.apple.disk_usage":
				say(c, dict{"Value": map[bool]int{true: 31000000000, false: 128000000000}[f.isWatch]})
			case q["Domain"] == "com.apple.fmip":
				say(c, dict{"Value": f.findMy})
			case q["Domain"] == "com.apple.mobile.chaperone":
				say(c, dict{"Value": false})
			default:
				if f.isWatch {
					say(c, dict{"Value": dict{"ProductType": "Watch6,15", "ProductVersion": "11.2", "SerialNumber": "WATCHSERIAL", "InternationalMobileEquipmentIdentity": "350000000000002"}})
					continue
				}
				say(c, dict{"Value": dict{"ProductType": "iPhone14,5", "ProductVersion": "26.1", "DeviceClass": "iPhone", "SerialNumber": "F2L<&1", "InternationalMobileEquipmentIdentity": "350000000000001", "ActivationState": "Activated"}})
			}
		case "Pair":
			if f.pairError != "" {
				say(c, dict{"Error": f.pairError})
				continue
			}
			f.trusted, _ = q["PairRecord"].(dict)
			if f.trusted["HostPrivateKey"] != nil {
				say(c, dict{"Error": "PrivateKeyWasSent"})
				continue
			}
			say(c, dict{"EscrowBag": []byte("bag")})
		case "StartSession":
			if f.forget || f.trusted == nil || q["HostID"] != f.trusted["HostID"] {
				f.forget = false
				say(c, dict{"Error": "InvalidHostID"})
				continue
			}
			say(c, dict{"SessionID": "1", "EnableSessionSSL": true})
			c, open = f.tls(c), true
		case "StartService":
			say(c, dict{"Port": map[bool]int{true: 50002, false: 50001}[q["Service"] == companion], "EnableServiceSSL": true})
		}
	}
}

func (f *fakePhone) diagnostics(c net.Conn) {
	c = f.tls(c)
	for {
		q, ok := hear(c)
		if !ok {
			return
		}
		if f.oldPlace && q["EntryClass"] == "IOPMPowerSource" {
			say(c, dict{"Status": "Success", "Diagnostics": dict{"IORegistry": dict{"CycleCount": 412, "BatteryData": dict{"Temperature": 1}}}})
			continue
		} else if f.oldPlace && q["EntryClass"] == nil {
			say(c, dict{"Status": "Failure"})
			continue
		}
		say(c, dict{"Status": "Success", "Diagnostics": dict{"IORegistry": dict{"CycleCount": 412, "MaxCapacity": 100,
			"BatteryData": dict{"DesignCapacity": 3227}, "NominalChargeCapacity": 2743}}})
	}
}

func TestIPhone(t *testing.T) {
	key, _ := rsa.GenerateKey(rand.Reader, 2048)
	f := &fakePhone{key: key, pairError: "PairingDialogResponsePending"}
	f.listen(t)
	list, err := muxPhones()
	if err != nil || len(list) != 1 || list[0].udid != "UDID-1" {
		t.Fatalf("phones on the cable: %v %v", list, err)
	}
	if d := readIPhone(list[0]); d.State != "action" || !strings.Contains(d.Note, "Trust") {
		t.Errorf("waiting for Trust: %+v", d)
	}
	f.pairError = "PasswordProtected"
	if d := readIPhone(list[0]); !strings.Contains(d.Note, "passcode") {
		t.Errorf("locked: %+v", d)
	}
	f.pairError = ""
	d := readIPhone(list[0])
	want(t, d, "Model", "|iPhone 13", "Storage", "|128 GB", "Software", "|iOS 26.1", "Battery health", "check|Enter it from Settings, Battery, Battery Health",
		"Charge cycles", "|412", "Find My", "pass|Off", "Serial number", "|F2L<&1", "Activation", "missing", "Managed", "missing")
	if !asks(d, "battery") || d.Estimate != 85 {
		t.Errorf("battery: asks %v, estimate %d", d.Asks, d.Estimate)
	}
	if d.Specs != "iPhone 13, 128 GB, iOS 26.1" {
		t.Errorf("specs %q", d.Specs)
	}
	// Second time: already trusted, so it must not ask again. Then Find My on, and a phone that forgot us.
	f.pairError, f.findMy = "ShouldNotPairAgain", true
	if d = readIPhone(list[0]); !strings.HasPrefix(value(d, "Find My"), "fail|ON") {
		t.Errorf("second read: %+v", d)
	}
	// One question it never answers must not lose the others, and the reason is given.
	f.stuck, questionTime = "TotalDiskCapacity", 300*time.Millisecond
	d = readIPhone(list[0])
	want(t, d, "Battery health", "check|Enter it from Settings, Battery, Battery Health", "Charge cycles", "|412", "Storage", "|Not given. Look in Settings > General > About")
	if !strings.HasPrefix(value(d, "Find My"), "fail|ON") || d.Why != "storage: took too long" {
		t.Errorf("one stuck question: %q %+v", d.Why, d.Rows)
	}
	f.stuck, f.oldPlace = "", true
	if d := readIPhone(list[0]); d.Estimate != 85 || !asks(d, "battery") || value(d, "Charge cycles") != "|412" {
		t.Errorf("battery in the old place: %+v", d)
	}
	f.oldPlace = false
	f.forget, f.pairError = true, ""
	if d = readIPhone(list[0]); d.State != "ready" {
		t.Errorf("after forgetting: %+v", d)
	}
}

func TestIPhoneWithoutAnswers(t *testing.T) {
	d := iphoneDevice(Device{}, dict{"ProductType": "iPhone99,1", "DeviceClass": "iPhone", "ProductVersion": "30.0"}, nil, nil, nil, nil)
	want(t, d, "Model", "|iPhone iPhone99,1", "Storage", "|Not given. Look in Settings > General > About", "Battery health", "check|Enter it from Settings, Battery, Battery Health",
		"Find My", "check|Couldn't tell. Open Settings and tap the name at the top, then Find My", "Charge cycles", "missing")
}

func TestAndroid(t *testing.T) {
	samsung := map[string]string{
		"getprop":           "[ro.product.manufacturer]: [samsung]\n[ro.product.model]: [SM-S911B]\n[ro.build.version.release]: [16]\n[ro.build.version.security_patch]: [2026-11-01]\n[ro.boot.verifiedbootstate]: [green]\n",
		"df -k /data":       "Filesystem     1K-blocks     Used Available Use% Mounted on\n/dev/block/dm-52 230692864 90000000 140000000  40% /data\n",
		"dumpsys battery":   "Current Battery Service state:\n  level: 80\n  health: 2\n  mSavedBatteryAsoc: 78\n  mSavedBatteryUsage: 51234\n",
		"dumpsys account":   "User UserInfo{0:Owner:c13}:\n  Accounts: 2\n    Account {name=a@b.c, type=com.google}\n",
		"cat /proc/meminfo": "MemTotal:        7650000 kB\nMemFree: 1 kB\n",
	}
	d := androidDevice(Device{}, "R5C", func(c string) string { return samsung[c] })
	want(t, d, "Model", "|Samsung SM-S911B", "Storage", "|256 GB", "RAM", "|8 GB", "Software", "|Android 16", "Battery health", "check|About 78%",
		"Charge cycles", "|About 512", "Managed", "missing", "System software", "missing")
	if len(d.Asks) != 0 {
		t.Errorf("Android should ask for nothing now (no IMEI, no battery box): %v", d.Asks)
	}
	if v := value(d, "Accounts"); !strings.HasPrefix(v, "check|2 still") {
		t.Error(v)
	}
	if j, _ := json.Marshal(d); strings.Contains(string(j), "a@b.c") {
		t.Error("someone's email address got into the result")
	}
	pixel := map[string]string{"getprop": "[ro.product.manufacturer]: [Google]\n[ro.product.model]: [Pixel 7]\n[ro.build.version.release]: [15]\n",
		"dumpsys battery": "  health: 2\n", "dumpsys account": "  Accounts: 0\n", "dumpsys device_policy": "  Device Owner: \n    admin=x",
		"cat /sys/class/power_supply/battery/cycle_count 2>/dev/null": "233\n"}
	d = androidDevice(Device{}, "X", func(c string) string { return pixel[c] })
	want(t, d, "Model", "|Google Pixel 7", "Charge cycles", "|233", "Accounts", "pass|None signed in", "Managed", "fail|Controlled by a company or school",
		"Battery health", "missing")
	if len(d.Asks) != 0 {
		t.Errorf("Android should ask for nothing: %v", d.Asks)
	}
	if d = androidDevice(Device{}, "X", func(string) string { return "" }); d.State != "error" {
		t.Error("no answer should be an error")
	}
}

// Fire tablets and streaming sticks: Amazon's codes become names, and a stick loses the lines that mean nothing on it.
func TestAmazon(t *testing.T) {
	give := func(model, release, more, kb string) func(string) string {
		a := map[string]string{"getprop": "[ro.product.manufacturer]: [Amazon]\n[ro.product.model]: [" + model + "]\n[ro.build.version.release]: [" + release + "]\n" + more,
			"cat /proc/meminfo": "MemTotal: " + kb + " kB\n", "dumpsys account": "  Accounts: 1\n    Account {name=Bob, type=com.amazon.account}\n",
			"df -k /data": "Filesystem 1K-blocks Used Available Use% Mounted on\n/dev/x 5000000 1 1 1% /data\n", "getprop ro.serialno": "G0X123\n", "wm size": "Physical size: 1920x1080\n", "dumpsys battery": "  health: 2\n"}
		return func(c string) string { return a[c] }
	}
	d := androidDevice(Device{}, "G0", give("KFTUWI", "11", "[ro.build.version.name]: [Fire OS 8.3.2.4 (PS1)]\n", "2900000"))
	want(t, d, "Model", "|Amazon Fire HD 10 (2023)", "Model number", "|KFTUWI", "RAM", "|3 GB", "Software", "|Fire OS 8.3.2.4", "Accounts", "check|1 still signed in. Deregister it in Settings before selling it", "Amazon support", "missing", "Which one", "missing")
	want(t, androidDevice(Device{}, "G0", give("KFONWI", "9", "", "2900000")), "Model", "|Amazon Fire HD 8 Plus (2020)", "Software", "|Fire OS 7")
	want(t, androidDevice(Device{}, "G0", give("KFONWI", "9", "", "1900000")), "Model", "|Amazon Fire HD 8 (2020)")
	want(t, androidDevice(Device{}, "G0", give("KFNEW", "14", "", "1900000")), "Model", "|Amazon KFNEW", "Software", "|Fire OS")
	if v := value(androidDevice(Device{}, "G0", give("KFTT", "4.0.4", "", "900000")), "Amazon support"); !strings.HasPrefix(v, "check|Ended") {
		t.Error("a 2012 tablet should warn: " + v)
	}
	if v := value(androidDevice(Device{}, "G0", give("KFRAPWI", "11", "", "2900000")), "Which one"); !strings.HasPrefix(v, "check|") {
		t.Error("a shared code should ask which it is: " + v)
	}
	s, err := streamDevice(give("AFTKA", "9", "", "1900000"))
	if err != nil {
		t.Fatal(err)
	}
	want(t, s, "Model", "|Amazon Fire TV Stick 4K Max (1st gen, 2021)", "Storage", "|8 GB", "Software", "|Fire OS 7", "Serial number", "|G0X123", "Accounts", "missing", "Resolution", "missing", "Battery health", "missing")
	if _, err := streamDevice(func(string) string { return "" }); err == nil {
		t.Error("no answer should be an error")
	}
	if got := adbStates("List of devices attached\n192.168.1.9:5555\tunauthorized\nR5C\tdevice\n"); got["192.168.1.9:5555"] != "unauthorized" || got["R5C"] != "device" {
		t.Errorf("adb list: %v", got)
	}
}

func TestEreader(t *testing.T) {
	root := t.TempDir()
	put := func(name, text string) {
		os.MkdirAll(root+"/"+name[:strings.LastIndex(name, "/")], 0o755)
		os.WriteFile(root+"/"+name, []byte(text), 0o644)
	}
	oldList, oldFolder := listDrives, driveFolder
	defer func() { listDrives, driveFolder = oldList, oldFolder }()
	listDrives = func() ([]driveInfo, error) {
		return []driveInfo{{Letter: "D", Size: 4e9}, {Letter: "E", Size: 28.9e9}}, nil
	}
	driveFolder = func(l string) string { return root + "/" + l }
	put("D/system/other.txt", "Kindle 9")
	if _, err := readEreader(); err == nil {
		t.Error("an ordinary drive was taken for an e-reader")
	}
	put("E/.kobo/version", "N418180000000,4.1.15,4.38.21908,4.1.15,4.1.15,00000000-0000-0000-0000-000000000388")
	d, err := readEreader()
	if err != nil || d.Name != "Kobo Libra 2" {
		t.Fatalf("%v %+v", err, d)
	}
	want(t, d, "Storage", "|32 GB", "Software", "|Kobo software 4.38.21908", "Serial number", "|N418180000000")
	put("E/.kobo/version", "N999,1,4.99.1,1,1,999")
	if d, _ = readEreader(); d.Name != "Kobo" {
		t.Error("a new Kobo should still be read: " + d.Name)
	}
	os.RemoveAll(root + "/E")
	put("D/system/version.txt", "Kindle 5.10.3 (3410980082)\r\n")
	if d, err = readEreader(); err != nil || d.Name != "Kindle" {
		t.Fatalf("%v %+v", err, d)
	}
	want(t, d, "Storage", "|4 GB", "Software", "|Kindle software 5.10.3", "Model", "missing")
}

func TestRoku(t *testing.T) {
	answer := `<?xml version="1.0"?><device-info><serial-number>YY00</serial-number><model-name>Roku 4</model-name><model-number>4400X</model-number>` +
		`<friendly-model-name>Roku Express</friendly-model-name><network-name>Home Wi-Fi</network-name><software-version>14.1.4</software-version></device-info>`
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/query/device-info" {
			io.WriteString(w, answer)
		}
	}))
	defer s.Close()
	d, ok := readRoku(s.URL)
	if !ok || d.Name != "Roku Express" {
		t.Fatalf("%v %+v", ok, d)
	}
	want(t, d, "Model number", "|4400X", "Software", "|Roku OS 14.1.4", "Serial number", "|YY00")
	if j, _ := json.Marshal(d); strings.Contains(string(j), "Home Wi-Fi") {
		t.Error("the network's name got into the result")
	}
	answer = "<html>a router</html>"
	if _, ok := readRoku(s.URL); ok {
		t.Error("something else was taken for a Roku")
	}
	for _, bad := range []string{"", "8.8.8.8", "127.0.0.1", "192.168.1.5:80", "example.com", "http://192.168.1.5"} {
		if _, err := localAddress(bad); err == nil {
			t.Error("should be refused: " + bad)
		}
	}
	if a, err := localAddress(" 192.168.1.50 "); err != nil || a != "192.168.1.50" {
		t.Error(a, err)
	}
}

func TestCamera(t *testing.T) {
	for _, c := range []struct{ json, name, count string }{
		{`{"Make":"NIKON CORPORATION","Model":"NIKON D750","ShutterCount":48213,"SerialNumber":6012345,"DateTimeOriginal":"2026:12:21 14:02:11"}`, "Nikon D750", "pass|48,213"},
		{`{"Make":"SONY","Model":"ILCE-7M3","ShutterCount":9120}`, "Sony ILCE-7M3", "pass|9,120"},
		{`{"Make":"FUJIFILM","Model":"X-T3","ImageCount":15022}`, "Fujifilm X-T3", "pass|15,022. A firmware update can reset this"},
		{`{"Make":"Canon","Model":"Canon EOS 80D"}`, "Canon EOS 80D", "check|This Canon doesn't put it in photos"},
		{`{"Make":"Canon","Model":"Canon EOS R6","ShutterCount":3100}`, "Canon EOS R6", "pass|3,100"},
		{`{"Make":"NIKON CORPORATION","Model":"NIKON D3200"}`, "Nikon D3200", "check|Not in this photo. Take a new photo with the camera, saved as a normal JPEG"},
	} {
		var tag map[string]any
		json.Unmarshal([]byte(c.json), &tag)
		d := cameraDevice(Device{}, tag, "DSC_0001.JPG")
		if d.Name != c.name || value(d, "Shutter count") != c.count {
			t.Errorf("%s: %q %q", c.name, d.Name, value(d, "Shutter count"))
		}
	}
}

func TestNewestPhoto(t *testing.T) {
	dir := t.TempDir()
	if _, ok := readCard(dir); ok {
		t.Error("an ordinary USB stick isn't a camera")
	}
	os.MkdirAll(dir+"/DCIM/100NIKON", 0o755)
	if d, ok := readCard(dir); !ok || d.State != "action" {
		t.Error("an empty card should ask for a photo")
	}
	for _, n := range []string{"DSC_0002.JPG", "DSC_0003.MOV", "._DSC_0009.JPG"} {
		os.WriteFile(dir+"/DCIM/100NIKON/"+n, []byte("x"), 0o644)
	}
	if p := newestPhoto(dir); !strings.HasSuffix(p, "DSC_0002.JPG") {
		t.Error(p)
	}
}

func TestLaptop(t *testing.T) {
	read := func(s string) Device {
		var f laptopFacts
		if err := json.Unmarshal([]byte(s), &f); err != nil {
			t.Fatal(err)
		}
		return laptopDevice(Device{Name: "This computer"}, f)
	}
	d := read(`{"computer":{"maker":"LENOVO","model":"20W0005AUK","version":"ThinkPad T14 Gen 2i","serial":"PF3ABCDE"},"cpu":"11th Gen Intel(R) Core(TM) i5-1135G7 @ 2.40GHz",
	 "ram":{"bytes":17179869184.0,"type":26,"sticks":2},"disks":[{"name":"SAMSUNG MZVLB512","bytes":512110190592.0,"kind":"SSD","bus":"NVMe","health":"Healthy"}],
	 "windows":{"name":"Microsoft Windows 10 Home","version":"22H2","build":"19045","bits":"64-bit"},"activated":true,"graphics":["Intel(R) Iris(R) Xe Graphics"],
	 "battery":[{"design":50000.0,"full":36500.0,"cycles":311}],"drivers":["Unknown device"],"crashes":0,"poweroffs":4,"problems":[]}`)
	want(t, d, "Model", "|Lenovo ThinkPad T14 Gen 2i (20W0005AUK)", "Processor", "|Intel Core i5-1135G7", "RAM", "|16 GB DDR4 (2 sticks)", "Storage", "|512 GB NVMe SSD",
		"Drive health", "pass|Healthy (SAMSUNG MZVLB512)", "Software", "|Windows 10 Home 22H2 64-bit (build 19045)", "Windows activated", "pass|Yes",
		"Battery", "check|Holds 73% of what it did when new. Worn", "Charge cycles", "|311", "Missing drivers", "check|1: Unknown device",
		"Blue screens, last 30 days", "pass|0", "Lost power suddenly, last 30 days", "check|4", "Graphics", "|Intel Iris Xe Graphics")
	if d.Specs != "Lenovo ThinkPad T14 Gen 2i (20W0005AUK), Intel Core i5-1135G7, 16 GB RAM, 512 GB NVMe SSD, Windows 10 Home" {
		t.Errorf("specs %q", d.Specs)
	}
	d = read(`{"computer":{"maker":"HP","model":"HP Pavilion 15","version":"Default string","serial":"To be filled by O.E.M."},"cpu":"AMD Ryzen 5 5500U with Radeon Graphics         ",
	 "disks":[{"name":"ST1000","bytes":1000204886016,"kind":"HDD","bus":"SATA","health":"Warning"}],"battery":[],"problems":["ram: Access denied"]}`)
	want(t, d, "Model", "|HP Pavilion 15", "Processor", "|AMD Ryzen 5 5500U", "RAM", "|Couldn't be read", "Storage", "|1 TB hard drive", "Battery", "check|None found",
		"Drive health", "fail|Windows says this drive is starting to fail (ST1000)", "Software", "|Couldn't be read", "Missing drivers", "missing", "Serial number", "missing")
}

func TestBatteryInSettings(t *testing.T) {
	for _, c := range [][3]string{
		{"iPhone14,5", "26.1", "yes"}, {"iPhone7,2", "12.5.7", "yes"}, {"iPhone7,2", "11.2", "Not shown before iOS 11.3. Update it to see Battery Health"},
		{"iPhone6,1", "12.5", "Not shown on iPhones before the iPhone 6"}, {"iPad16,3", "18.0", "maybe"}, {"iPod9,1", "15.0", "Not shown on this device"},
	} {
		if got := batteryInSettings(c[0], c[1]); got != c[2] {
			t.Errorf("%s %s: %q", c[0], c[1], got)
		}
	}
	d := iphoneDevice(Device{}, dict{"ProductType": "iPhone6,1", "DeviceClass": "iPhone", "ProductVersion": "12.5"}, nil, nil, nil, nil)
	if asks(d, "battery") || value(d, "Battery health") != "|Not shown on iPhones before the iPhone 6" {
		t.Errorf("old iPhone: %+v", d)
	}
}

// companion is the iPhone's service for its watch: the list, what it knows, and passing ports on.
func (f *fakePhone) companion(c net.Conn) {
	for {
		q, ok := hear(c)
		if !ok {
			return
		}
		switch q["Command"] {
		case "GetDeviceRegistry":
			if f.watch == nil {
				say(c, dict{"Error": "NoPairedWatches"})
				continue
			}
			b := []byte(`<plist version="1.0"><dict><key>PairedDevicesArray</key><array><string>WATCH-1</string></array></dict></plist>`)
			c.Write(append(binary.BigEndian.AppendUint32(nil, uint32(len(b))), b...))
		case "GetValueFromRegistry":
			if q["GetValueKeyKey"] == "ProductType" && q["GetValueGizmoUDIDKey"] == "WATCH-1" {
				say(c, dict{"RetrievedValueDictionary": dict{"ProductType": "Watch6,15"}})
			} else {
				say(c, dict{"Error": "UnsupportedWatchKey"})
			}
		case "StartForwardingServicePort":
			if num(q, "GizmoRemotePortNumber") == lockdownPort {
				say(c, dict{"CompanionProxyServicePort": 51000})
			} else {
				say(c, dict{"CompanionProxyServicePort": 51001})
			}
		}
	}
}

func TestWatch(t *testing.T) {
	key, _ := rsa.GenerateKey(rand.Reader, 2048)
	f := &fakePhone{key: key}
	f.listen(t)
	if list, why := readWatches(); len(list) != 0 || !strings.Contains(why, "Pair the watch first") {
		t.Fatalf("no watch: %v %q", list, why)
	}
	f.watch = &fakePhone{key: key, isWatch: true, findMy: true, pairError: "PairingDialogResponsePending"}
	list, _ := readWatches()
	if len(list) != 1 || list[0].Type != "Watch6,15" || !strings.Contains(list[0].Note, "tap Trust") {
		t.Fatalf("before Trust, what the iPhone knows: %+v", list)
	}
	f.watch.pairError = ""
	list, _ = readWatches()
	w := list[0]
	if w.Serial != "WATCHSERIAL" || w.IMEI != "350000000000002" || w.Software != "11.2" || w.Storage != "32 GB" || w.Battery != 85 || w.Cycles != 412 || w.Lock != "on" || w.Note != "" || w.Missing != "" {
		t.Fatalf("%+v", w)
	}
	// Remembered: the watch isn't asked to trust this computer twice. And the iPhone itself still reads as before.
	f.watch.pairError, f.watch.findMy = "ShouldNotPairAgain", false
	if list, _ = readWatches(); list[0].Lock != "off" || list[0].Serial != "WATCHSERIAL" {
		t.Fatalf("second read: %+v", list[0])
	}
}
