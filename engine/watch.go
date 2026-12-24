package main

// Apple Watches (George, 24 Dec 2026). A watch can't be plugged into a computer, but the iPhone it's paired with can
// be. The iPhone's "companion proxy" service lists its watches, gives what it knows about each, and can pass a line
// through to the watch itself. The watch then answers the same questions as an iPhone, once Trust is tapped on it.
// Read only. Which facts a watch gives varies with its watchOS, so each one is optional and the screen asks for the rest.

import (
	"errors"
	"fmt"
	"net"
	"sort"
	"strings"
	"time"
)

// Watch is what the screen fills in. Empty: not given, so staff copy it from the watch.
type Watch struct {
	UDID     string `json:"-"`
	Type     string `json:"type"` // Watch6,15
	Software string `json:"software"`
	Serial   string `json:"serial"`
	IMEI     string `json:"imei"`
	Storage  string `json:"storage"`
	Battery  int    `json:"battery"` // the watch's own reading, 0 if not given
	Cycles   int64  `json:"cycles"`
	Lock     string `json:"lock"`    // "on", "off" or ""
	Managed  bool   `json:"managed"` // controlled by a company or school
	Note     string `json:"note"`    // what to do to get more
	Missing  string `json:"missing"` // what it wouldn't give, and why
}

const companion = "com.apple.companion_proxy"

// service opens one of the phone's own services.
func (l *phoneLine) service(name string) (net.Conn, error) {
	s, err := l.ask(dict{"Request": "StartService", "Service": name})
	if err != nil {
		return nil, err
	}
	c, err := l.p.connect(uint16(num(s, "Port")))
	if err != nil {
		return nil, err
	}
	if on, _ := s["EnableServiceSSL"].(bool); on {
		t, err := secure(c, l.rec)
		if err != nil {
			c.Close()
			return nil, err
		}
		c = t
	}
	c.SetDeadline(time.Now().Add(questionTime))
	return c, nil
}

func (l *phoneLine) companionAsk(q dict) (dict, error) {
	c, err := l.service(companion)
	if err != nil {
		return nil, err
	}
	defer c.Close()
	return phoneAsk(c, q)
}

// The names the iPhone may keep each fact under. They aren't published and have changed over the years, so each is tried.
var registryNames = map[string][]string{
	"type":     {"ProductType", "productType"},
	"software": {"ProductVersion", "systemVersion"},
	"serial":   {"SerialNumber", "serialNumber"},
	"imei":     {"InternationalMobileEquipmentIdentity", "IMEI"},
}

func (l *phoneLine) registry(udid string) map[string]string {
	out := map[string]string{}
	for fact, names := range registryNames {
		for _, n := range names {
			d, err := l.companionAsk(dict{"Command": "GetValueFromRegistry", "GetValueGizmoUDIDKey": udid, "GetValueKeyKey": n})
			if err != nil {
				continue
			}
			v := d["RetrievedValueDictionary"]
			if m, ok := v.(dict); ok {
				if v = m[n]; v == nil {
					for _, only := range m {
						v = only
					}
				}
			}
			if s, ok := v.(string); ok && s != "" {
				out[fact] = s
				break
			}
		}
	}
	return out
}

// through is the watch as something to connect to: each port is passed on by the iPhone for as long as hold is open.
func (l *phoneLine) through(udid string, hold *[]net.Conn) muxPhone {
	return muxPhone{id: l.p.id, udid: "watch-" + udid, dial: func(port uint16) (net.Conn, error) {
		c, err := l.service(companion)
		if err != nil {
			return nil, err
		}
		d, err := phoneAsk(c, dict{"Command": "StartForwardingServicePort", "GizmoRemotePortNumber": int(port), "IsServiceLowPriority": false, "PreferWifi": false})
		if err == nil && num(d, "CompanionProxyServicePort") == 0 {
			err = errors.New("the iPhone wouldn't pass the line through")
		}
		if err != nil {
			c.Close()
			return nil, err
		}
		c.SetDeadline(time.Time{})
		*hold = append(*hold, c)
		return l.p.connect(uint16(num(d, "CompanionProxyServicePort")))
	}}
}

// readWatches reads every watch paired with every iPhone on a cable. The second answer says what to do when there are none.
func readWatches() ([]Watch, string) {
	phones, err := muxPhones()
	if err != nil {
		return nil, "This computer needs Apple's free Apple Devices app. Get it from the Microsoft Store and open it once."
	}
	if len(phones) == 0 {
		return nil, "No iPhone found. Plug in the iPhone the watch is paired with, and unlock it."
	}
	var out []Watch
	why := "That iPhone has no watch paired with it. Pair the watch first, then try again."
	for _, p := range phones {
		l, d := trusted(p, Device{})
		if l == nil {
			why = d.Note
			continue
		}
		list, err := l.companionAsk(dict{"Command": "GetDeviceRegistry"})
		if err != nil {
			logf("watches: %v", plainError(err))
			if !strings.Contains(err.Error(), "NoPairedWatches") {
				why = "The iPhone wouldn't say which watches it has. Unlock it and try again."
			}
			l.close()
			continue
		}
		udids, _ := list["PairedDevicesArray"].([]any)
		for _, u := range udids {
			if udid, ok := u.(string); ok && udid != "" {
				out = append(out, l.readWatch(udid))
			}
		}
		l.close()
	}
	if len(out) > 0 {
		why = ""
	}
	return out, why
}

func (l *phoneLine) readWatch(udid string) Watch {
	known := l.registry(udid)
	w := Watch{UDID: udid, Type: known["type"], Software: known["software"], Serial: known["serial"], IMEI: known["imei"], Cycles: -1}
	var hold []net.Conn
	defer func() {
		for _, c := range hold {
			c.Close()
		}
	}()
	line, d := trusted(l.through(udid, &hold), Device{})
	if line == nil {
		w.Note = "The watch didn't answer. Put it on its charger next to the iPhone, unlock it and read it again."
		if d.State == "action" {
			w.Note = "Look at the watch: unlock it, tap Trust, then read it again."
			if strings.Contains(d.Note, "Don't Trust") {
				w.Note = "\"Don't Trust\" was tapped on the watch. Read it again and tap Trust."
			}
		}
		return w
	}
	defer line.close()

	missing := []string{}
	note := func(what string, err error) {
		if err != nil {
			missing = append(missing, what+": "+plainError(err))
		}
	}
	r, err := line.ask(dict{"Request": "GetValue"})
	note("details", err)
	all, _ := r["Value"].(dict)
	for to, key := range map[*string]string{&w.Type: "ProductType", &w.Software: "ProductVersion", &w.Serial: "SerialNumber", &w.IMEI: "InternationalMobileEquipmentIdentity"} {
		if v := str(all, key); v != "" {
			*to = v
		}
	}
	size, err := line.value([2]string{"com.apple.disk_usage", "TotalDiskCapacity"}, [2]string{"com.apple.disk_usage.factory", "TotalDiskCapacity"})
	note("storage", err)
	if n := num(dict{"n": size}, "n"); n > 0 {
		w.Storage = watchStorage(n)
	}
	on, err := line.value([2]string{"com.apple.fmip", "IsAssociated"})
	note("lock", err)
	if b, ok := on.(bool); ok {
		w.Lock = map[bool]string{true: "on", false: "off"}[b]
	}
	if m, _ := line.value([2]string{"com.apple.mobile.chaperone", "DeviceIsChaperoned"}); m == true {
		w.Managed = true
	}
	bat, err := iphoneBattery(line)
	note("battery", err)
	if health, cycles, ok := appleBattery(bat); ok || cycles >= 0 {
		w.Cycles = cycles
		if ok {
			w.Battery = health
		}
	}
	sort.Strings(missing)
	w.Missing = strings.Join(missing, "; ")
	if w.Missing != "" {
		logf("watch %s %s: %s", w.Type, w.Software, w.Missing)
	}
	return w
}

// watchStorage is the size on the box: watches come with less than phones do.
func watchStorage(b int64) string {
	for _, gb := range []int64{8, 16, 32, 64, 128} {
		if b <= gb*1_050_000_000 {
			return fmt.Sprintf("%d GB", gb)
		}
	}
	return phoneStorage(b)
}
