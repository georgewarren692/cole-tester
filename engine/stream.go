package main

// Amazon's own devices, and streaming sticks and boxes (George, 31 Dec 2026).
//   - Fire tablets are read over the cable like any Android tablet (android.go). Here: their real names and Fire OS.
//   - Streaming sticks can't be plugged into a computer. A Fire Stick with ADB debugging on, or any Roku, is read over
//     the shop network from the address shown on the TV. The newest Fire Sticks run Vega OS and can't be read at all.
// SAFETY: read only, and only ever asks an address on the local network.

import (
	"encoding/xml"
	"errors"
	"io"
	"net"
	"net/http"
	"net/netip"
	"strings"
	"time"
)

// fireNames is what each of Amazon's own model codes is sold as (Amazon's developer pages).
var fireNames = map[string]string{
	"Kindle Fire": "Kindle Fire (1st gen, 2011)", "KFOT": "Kindle Fire (2nd gen, 2012)", "KFTT": "Kindle Fire HD 7 (2012)",
	"KFJWI": "Kindle Fire HD 8.9 (2012)", "KFJWA": "Kindle Fire HD 8.9 4G (2012)", "KFSOWI": "Kindle Fire HD 7 (2013)",
	"KFTHWI": "Kindle Fire HDX 7 (2013)", "KFTHWA": "Kindle Fire HDX 7 4G (2013)", "KFAPWI": "Kindle Fire HDX 8.9 (2013)", "KFAPWA": "Kindle Fire HDX 8.9 4G (2013)",
	"KFARWI": "Fire HD 6 (2014)", "KFASWI": "Fire HD 7 (2014)", "KFSAWI": "Fire HDX 8.9 (2014)", "KFSAWA": "Fire HDX 8.9 4G (2014)",
	"KFFOWI": "Fire 7 (2015)", "KFMEWI": "Fire HD 8 (2015)", "KFTBWI": "Fire HD 10 (2015)", "KFGIWI": "Fire HD 8 (2016)",
	"KFAUWI": "Fire 7 (2017)", "KFDOWI": "Fire HD 8 (2017)", "KFSUWI": "Fire HD 10 (2017)", "KFKAWI": "Fire HD 8 (2018)",
	"KFMUWI": "Fire 7 (2019)", "KFMAWI": "Fire HD 10 (2019)", "KFONWI": "Fire HD 8 (2020)", "KFTRWI": "Fire HD 10 (2021)", "KFTRPWI": "Fire HD 10 Plus (2021)",
	"KFQUWI": "Fire 7 (2022)", "KFRAWI": "Fire HD 8 (2022)", "KFRAPWI": "Fire HD 8", "KFTUWI": "Fire HD 10 (2023)", "KFSNWI": "Fire Max 11 (2023)", "KFRASWI": "Fire HD 8 (2024)",
	// Streaming. The names match the list in ui/src/checklists.js.
	"AFTB": "Fire TV (1st gen, 2014)", "AFTM": "Fire TV Stick (1st gen, 2014)", "AFTS": "Fire TV (2nd gen, 2015)", "AFTT": "Fire TV Stick (2nd gen, 2016)",
	"AFTN": "Fire TV (3rd gen, 2017)", "AFTMM": "Fire TV Stick 4K (1st gen, 2018)", "AFTA": "Fire TV Cube (1st gen, 2018)", "AFTR": "Fire TV Cube (2nd gen, 2019)",
	"AFTSSS": "Fire TV Stick (3rd gen, 2020)", "AFTSS": "Fire TV Stick Lite (2020) or HD (2024)", "AFTKA": "Fire TV Stick 4K Max (1st gen, 2021)", "AFTGAZL": "Fire TV Cube (3rd gen, 2022)",
	"AFTKM": "Fire TV Stick 4K (2nd gen, 2023)", "AFTKRT": "Fire TV Stick 4K Max (2nd gen, 2023)", "AFTMA08C15": "Fire TV Stick 4K Plus (2025)",
}

// fireEnded: tablets from 2012 or earlier. Amazon stopped supporting them on 20 May 2026.
var fireEnded = map[string]bool{"Kindle Fire": true, "KFOT": true, "KFTT": true, "KFJWI": true, "KFJWA": true}

// fireName is the name on the box for an Amazon model code, or "" if it isn't known.
func fireName(model, ram string) string {
	if model == "KFONWI" && ram == "3 GB" { // the same code; only the Plus has 3 GB
		return "Fire HD 8 Plus (2020)"
	}
	return fireNames[model]
}

// fireOS is the version Amazon shows in Settings, or its main number worked out from the Android under it.
func fireOS(prop map[string]string) string {
	for _, k := range []string{"ro.build.version.fireos", "ro.build.version.name"} {
		if v := strings.TrimSpace(strings.TrimPrefix(prop[k], "Fire OS")); v != "" {
			return "Fire OS " + strings.Fields(v)[0]
		}
	}
	major := map[string]string{"11": "8", "9": "7", "7.1.2": "6", "7.1.1": "6", "7.1": "6", "5.1.1": "5", "5.1": "5"}[prop["ro.build.version.release"]]
	return strings.TrimSpace("Fire OS " + major)
}

// ── Streaming sticks and boxes ──

const adbPort, rokuPort = "5555", "8060"

// localAddress accepts a plain address on the shop network, and nothing else.
func localAddress(s string) (string, error) {
	a, err := netip.ParseAddr(strings.TrimSpace(s))
	if err != nil || !a.Is4() || !a.IsPrivate() {
		return "", errors.New("That isn't an address on the shop network. It should look like 192.168.1.50.")
	}
	return a.String(), nil
}

// readStream reads the stick or box at an address: a Roku if it answers as one, otherwise a Fire Stick or Android box.
func readStream(address string) (Device, error) {
	ip, err := localAddress(address)
	if err != nil {
		return Device{}, err
	}
	if d, ok := readRoku("http://" + net.JoinHostPort(ip, rokuPort)); ok {
		return d, nil
	}
	if androidTool() != "ready" {
		return Device{}, errors.New("It didn't answer as a Roku. To read a Fire Stick, this computer needs Google's free Android tool first.")
	}
	at := net.JoinHostPort(ip, adbPort)
	c, err := net.DialTimeout("tcp", at, 3*time.Second)
	if err != nil {
		return Device{}, errors.New("Nothing to read at " + ip + ". Check the address, that it's on the same network as this computer, and that ADB debugging is on. The newest Fire Sticks can't be read.")
	}
	c.Close()
	adb("connect", at)
	defer adb("disconnect", at)
	// The TV asks for permission the first time, so give someone 20 seconds to say yes.
	for try := 0; ; try++ {
		text, _ := adb("devices")
		if adbStates(text)[at] == "device" {
			break
		}
		if try == 10 {
			return Device{}, errors.New("Look at the TV. If it asks to allow debugging, choose Allow, then press Read it again.")
		}
		time.Sleep(2 * time.Second)
	}
	return streamDevice(func(cmd string) string { s, _ := adb("-s", at, "shell", cmd); return s })
}

// streamDevice is an Android reading without the lines that mean nothing on a stick: it has no battery or screen, and
// the account on it is the shop's own, signed in for this test.
func streamDevice(ask func(string) string) (Device, error) {
	all := androidDevice(Device{ID: "stream", Kind: "stream"}, strings.TrimSpace(ask("getprop ro.serialno")), ask)
	if all.State != "ready" {
		return all, errors.New("It connected but didn't answer. Press Read it again.")
	}
	d := all
	d.Rows = nil
	for _, r := range all.Rows {
		switch r.Label {
		case "Model", "Model number", "Storage", "RAM", "Software", "Security update", "System software", "Serial number":
			d.Rows = append(d.Rows, r)
		}
	}
	return d, nil
}

// readRoku asks a Roku for its details, which it gives to anything on its own network. False if it isn't one.
func readRoku(base string) (Device, bool) {
	client := &http.Client{Timeout: 3 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	r, err := client.Get(base + "/query/device-info")
	if err != nil {
		return Device{}, false
	}
	defer r.Body.Close()
	var info struct {
		XMLName  xml.Name `xml:"device-info"`
		Friendly string   `xml:"friendly-model-name"`
		Model    string   `xml:"model-name"`
		Number   string   `xml:"model-number"`
		Software string   `xml:"software-version"`
		Serial   string   `xml:"serial-number"`
	}
	if r.StatusCode != 200 || xml.NewDecoder(io.LimitReader(r.Body, 256<<10)).Decode(&info) != nil {
		return Device{}, false
	}
	d := Device{ID: "stream", Kind: "stream", State: "ready", Name: nonEmpty(info.Friendly, info.Model, "Roku")[0]}
	d.add("Model", d.Name, "")
	d.add("Model number", info.Number, "")
	if info.Software != "" {
		d.add("Software", "Roku OS "+info.Software, "")
	}
	d.add("Serial number", info.Serial, "")
	return d, true
}
