package main

// Android phones and tablets, through Google's free "adb" tool. Read only.

import (
	"archive/zip"
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Google's own address for the tool. It is only fetched when someone presses the button.
var adbURL = "https://dl.google.com/android/repository/platform-tools-latest-" + runtime.GOOS + ".zip"

var adbState struct {
	sync.Mutex
	busy bool
	err  string
}

func adbPath() string {
	name := "adb"
	if runtime.GOOS == "windows" {
		name = "adb.exe"
	}
	return filepath.Join(homeDir(), "platform-tools", name)
}

func androidTool() string {
	adbState.Lock()
	defer adbState.Unlock()
	if adbState.busy {
		return "getting"
	}
	if _, err := os.Stat(adbPath()); err == nil {
		return "ready"
	}
	if adbState.err != "" {
		return "failed"
	}
	return "missing"
}

func getAdb() {
	adbState.Lock()
	if adbState.busy {
		adbState.Unlock()
		return
	}
	adbState.busy, adbState.err = true, ""
	adbState.Unlock()
	err := fetchAdb()
	adbState.Lock()
	adbState.busy = false
	if err != nil {
		adbState.err = err.Error()
		logf("Android tool: %v", err)
	}
	adbState.Unlock()
}

func fetchAdb() error {
	client := &http.Client{Timeout: 5 * time.Minute}
	r, err := client.Get(adbURL)
	if err != nil {
		return err
	}
	defer r.Body.Close()
	if r.StatusCode != 200 {
		return fmt.Errorf("Google answered %d", r.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(r.Body, 100<<20))
	if err != nil {
		return err
	}
	// Only the files needed to read a phone.
	return unzip(data, homeDir(), func(n string) bool {
		return n == "platform-tools/adb.exe" || n == "platform-tools/adb" || n == "platform-tools/AdbWinApi.dll" || n == "platform-tools/AdbWinUsbApi.dll"
	})
}

// unzip writes the wanted files of a zip under dir.
func unzip(data []byte, dir string, want func(string) bool) error {
	z, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return err
	}
	for _, f := range z.File {
		if f.FileInfo().IsDir() || !want(f.Name) || !filepath.IsLocal(filepath.FromSlash(f.Name)) {
			continue
		}
		to := filepath.Join(dir, filepath.FromSlash(f.Name))
		if err := os.MkdirAll(filepath.Dir(to), 0o755); err != nil {
			return err
		}
		in, err := f.Open()
		if err != nil {
			return err
		}
		out, err := os.OpenFile(to, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0o755)
		if err == nil {
			_, err = io.Copy(out, in)
			if e := out.Close(); err == nil {
				err = e
			}
		}
		in.Close()
		if err != nil {
			return err
		}
	}
	return nil
}

func adb(args ...string) (string, error) {
	ctx, stop := context.WithTimeout(context.Background(), 20*time.Second)
	defer stop()
	out, err := hidden(ctx, adbPath(), args...).Output()
	return strings.ReplaceAll(string(out), "\r", ""), err
}

// adbPhones gives serial → state ("device", "unauthorized", "offline").
func adbPhones() map[string]string {
	out := map[string]string{}
	if androidTool() != "ready" {
		return out
	}
	text, _ := adb("devices")
	for serial, state := range adbStates(text) {
		// One with an address is a streaming stick being read over the network (stream.go), not something plugged in.
		if !strings.Contains(serial, ":") {
			out[serial] = state
		}
	}
	return out
}

// adbStates reads adb's own list: serial (or address) → state.
func adbStates(text string) map[string]string {
	out := map[string]string{}
	for _, line := range strings.Split(text, "\n") {
		if f := strings.Split(strings.TrimSpace(line), "\t"); len(f) == 2 && !strings.HasPrefix(f[0], "emulator-") {
			out[f[0]] = f[1]
		}
	}
	return out
}

func readAndroid(serial, state string) Device {
	d := Device{ID: "android:" + serial, Kind: "phone", Name: "Android phone", State: "action"}
	if state == "unauthorized" {
		d.Note = "Unlock it and tap Allow when it asks about USB debugging."
		return d
	}
	if state != "device" {
		d.Note = "It isn't answering. Unlock it, unplug it and plug it back in."
		return d
	}
	ask := func(cmd string) string { s, _ := adb("-s", serial, "shell", cmd); return s }
	return androidDevice(d, serial, ask)
}

var propLine = regexp.MustCompile(`(?m)^\[([^\]]+)\]: \[(.*)\]$`)

// androidDevice turns the phone's answers into the lines staff see.
func androidDevice(d Device, serial string, ask func(string) string) Device {
	prop := map[string]string{}
	for _, m := range propLine.FindAllStringSubmatch(ask("getprop"), -1) {
		prop[m[1]] = m[2]
	}
	if len(prop) == 0 {
		d.State, d.Note = "error", "It didn't answer. Unlock it and press Check again."
		return d
	}
	d.State, d.Note = "ready", ""
	maker := prop["ro.product.manufacturer"]
	if maker != "" {
		maker = strings.ToUpper(maker[:1]) + maker[1:]
	}
	model := prop["ro.product.model"]
	name := ""
	for _, k := range []string{"ro.product.marketname", "ro.product.vendor.marketname", "ro.config.marketing_name", "ro.vendor.oplus.market.name"} {
		if name = prop[k]; name != "" {
			break
		}
	}
	storage, ram := androidStorage(ask("df -k /data")), androidRAM(ask("cat /proc/meminfo"))
	amazon := strings.EqualFold(maker, "Amazon")
	if amazon && fireName(model, ram) != "" { // Amazon's tablets and sticks only give a code, such as KFTUWI
		name = fireName(model, ram)
	}
	d.Name = strings.TrimSpace(name)
	if d.Name == "" {
		d.Name = model
	}
	if !strings.HasPrefix(strings.ToLower(d.Name), strings.ToLower(maker)) {
		d.Name = strings.TrimSpace(maker + " " + d.Name)
	}
	d.add("Model", d.Name, "")
	if model != "" && !strings.Contains(d.Name, model) {
		d.add("Model number", model, "")
	}
	if model == "KFRAPWI" {
		d.add("Which one", "Fire HD 8 Plus (2022) or Fire HD 8 (2024). They give the same code, so check the box or the back", "check")
	}
	if amazon && fireEnded[model] {
		d.add("Amazon support", "Ended in May 2026. Once it's reset it can't be signed in to again", "check")
	}
	d.add("Storage", storage, "")
	d.add("RAM", ram, "")
	d.addScreen(androidScreen(ask("wm size"), ask("dumpsys display")))
	version := "Android " + prop["ro.build.version.release"]
	if amazon {
		version = fireOS(prop)
	}
	d.add("Software", version, "")
	d.add("Security update", prop["ro.build.version.security_patch"], "")
	androidBattery(&d, ask("dumpsys battery"), ask("cat /sys/class/power_supply/battery/cycle_count 2>/dev/null"))

	if m := regexp.MustCompile(`Accounts: (\d+)`).FindStringSubmatch(ask("dumpsys account")); m == nil {
		d.add("Accounts", "Couldn't tell. Look in Settings > Accounts", "check")
	} else if m[1] == "0" {
		d.add("Accounts", "None signed in", "pass")
	} else if amazon {
		d.add("Accounts", m[1]+" still signed in. Deregister it in Settings before selling it", "check")
	} else {
		d.add("Accounts", m[1]+" still signed in. Remove them before resetting it, or the buyer could be locked out", "check")
	}
	if strings.Contains(ask("dumpsys device_policy"), "Device Owner:") {
		d.add("Managed", "Controlled by a company or school", "fail")
	}
	if v := prop["ro.boot.verifiedbootstate"]; v == "orange" || v == "yellow" {
		d.add("System software", "Changed from the maker's own", "check")
	}
	d.add("Serial number", serial, "")
	d.Specs = strings.Join(nonEmpty(d.Name, storage, joinIf(ram, " RAM"), version), ", ")
	return d
}

// androidStorage guesses the size on the box: the phone only reports the part left for the owner.
func androidStorage(df string) string {
	for _, line := range strings.Split(df, "\n") {
		if f := strings.Fields(line); len(f) >= 4 {
			if kb, err := strconv.ParseInt(f[1], 10, 64); err == nil && kb > 0 {
				return phoneStorage(kb * 1024)
			}
		}
	}
	return ""
}

func androidRAM(info string) string {
	m := regexp.MustCompile(`MemTotal:\s+(\d+) kB`).FindStringSubmatch(info)
	if m == nil {
		return ""
	}
	kb, _ := strconv.ParseFloat(m[1], 64)
	for _, gb := range []float64{1, 1.5, 2, 3, 4, 6, 8, 10, 12, 16, 18, 24} {
		if kb/1048576 <= gb {
			return fmt.Sprintf("%g GB", gb)
		}
	}
	return ""
}

func androidBattery(d *Device, dump, cycleFile string) {
	field := func(name string) (int, bool) {
		m := regexp.MustCompile(`(?mi)^\s*` + name + `:\s*(-?\d+)`).FindStringSubmatch(dump)
		if m == nil {
			return 0, false
		}
		n, _ := strconv.Atoi(m[1])
		return n, true
	}
	// Samsung keeps a health figure; most others only say good or bad.
	health, ok := field("mSavedBatteryAsoc")
	if !ok || health <= 0 || health > 100 {
		health, ok = field("mSavedBatteryBsoh")
	}
	if ok && health > 0 && health <= 100 {
		mark := "pass"
		if health < 80 {
			mark = "check"
		}
		d.add("Battery health", fmt.Sprintf("About %d%%", health), mark)
	} else {
		// No percentage (most non-Samsung phones). Show any warning the phone does give, and let staff enter a figure.
		if h, ok := field("health"); ok {
			words := map[int][2]string{3: {"Overheating", "fail"}, 4: {"Dead", "fail"}, 5: {"Over voltage", "fail"}, 6: {"Failed", "fail"}, 7: {"Too cold", "check"}}
			if w, ok := words[h]; ok {
				d.add("Battery health", w[0], w[1])
			}
		}
	}
	if n, err := strconv.Atoi(strings.TrimSpace(cycleFile)); err == nil && n > 0 {
		d.add("Charge cycles", strconv.Itoa(n), "")
	} else if n, ok := field("mSavedBatteryUsage"); ok && n > 100 { // Samsung: hundredths of a cycle
		d.add("Charge cycles", "About "+strconv.Itoa(n/100), "")
	}
}
