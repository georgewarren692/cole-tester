package main

// Cameras: the shutter count hidden in the newest photo. ExifTool (free, by Phil Harvey) reads the photo.
// The camera can be plugged in, or its card put in a reader. Only the newest photo is looked at, and nothing is kept.

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"
)

//go:embed camera.ps1
var cameraScript string

// USB maker numbers for cameras: Canon, Nikon, Sony, Fujifilm, Ricoh/Pentax, Olympus/OM System, Panasonic, Sigma, Leica.
var cameraMakers = regexp.MustCompile(`(?i)vid_(04a9|04b0|054c|04cb|25fb|0a17|07b4|33a2|04da|1003|1a98)`)
var photoFile = regexp.MustCompile(`(?i)\.(jpe?g|nef|nrw|arw|raf|pef|dng|cr2|cr3|orf|rw2|heif|hif)$`)

var exifOnce sync.Mutex

// exiftool gives the command that runs it, unpacking it the first time.
func exiftool() ([]string, error) {
	exifOnce.Lock()
	defer exifOnce.Unlock()
	dir := filepath.Join(homeDir(), "exiftool-"+version)
	exe := exiftoolCommand(dir)
	if _, err := os.Stat(filepath.Join(dir, "ready")); err == nil {
		return exe, nil
	}
	if err := unzip(exiftoolZip, dir, func(string) bool { return true }); err != nil {
		return nil, err
	}
	return exe, os.WriteFile(filepath.Join(dir, "ready"), nil, 0o644)
}

// newestPhoto finds the most recent photo in a drive's DCIM folder.
func newestPhoto(root string) string {
	best, when := "", time.Time{}
	filepath.WalkDir(filepath.Join(root, "DCIM"), func(p string, e fs.DirEntry, err error) error {
		if err != nil || e.IsDir() || !photoFile.MatchString(p) || strings.HasPrefix(e.Name(), "._") {
			return nil
		}
		if i, err := e.Info(); err == nil && (i.ModTime().After(when) || i.ModTime().Equal(when) && p > best) {
			best, when = p, i.ModTime()
		}
		return nil
	})
	return best
}

// readCard reads a camera or card that Windows shows as a drive.
func readCard(root string) (Device, bool) {
	d := Device{ID: "card:" + root, Kind: "camera", Name: "Camera or memory card", State: "error"}
	if _, err := os.Stat(filepath.Join(root, "DCIM")); err != nil {
		return d, false // an ordinary USB stick
	}
	reading(d.ID, "camera", d.Name)
	photo := newestPhoto(root)
	if photo == "" {
		d.State, d.Note = "action", "No photos on it. Take one photo, then plug it back in."
		return d, true
	}
	return readPhoto(d, photo), true
}

// readCableCamera reads a camera that Windows shows as a device without a drive letter.
func readCableCamera(id string) (Device, bool) {
	d := Device{ID: id, Kind: "camera", Name: "Camera", State: "error"}
	dir, err := os.MkdirTemp("", "cole-tester-")
	if err != nil {
		return d, false
	}
	defer os.RemoveAll(dir)
	out, err := powershell(90*time.Second, cameraScript, "COLE_TESTER_DIR="+dir)
	var r struct{ Name, File, Problem string }
	if err != nil || json.Unmarshal([]byte(out), &r) != nil {
		logf("camera script: %v %s", err, out)
		return d, false
	}
	if r.Name == "" {
		return d, false // the same maker's printer, say
	}
	d.Name = r.Name
	if r.File == "" {
		d.State, d.Note = "action", r.Problem
		return d, true
	}
	return readPhoto(d, filepath.Join(dir, filepath.Base(r.File))), true
}

func readPhoto(d Device, photo string) Device {
	exe, err := exiftool()
	if err != nil {
		d.State, d.Note = "error", "Couldn't start the photo reader: "+err.Error()
		return d
	}
	ctx, stop := context.WithTimeout(context.Background(), time.Minute)
	defer stop()
	out, _ := hidden(ctx, exe[0], append(exe[1:], "-j", "-charset", "filename=utf8", "-Make", "-Model", "-ShutterCount", "-MechanicalShutterCount",
		"-ImageCount", "-LensModel", "-LensID", "-FirmwareVersion", "-Software", "-SerialNumber", "-InternalSerialNumber", "-DateTimeOriginal", photo)...).Output()
	var list []map[string]any
	if json.Unmarshal(out, &list) != nil || len(list) == 0 {
		d.State, d.Note = "error", "Couldn't read the newest photo. Take another one and press Check again."
		return d
	}
	return cameraDevice(d, list[0], filepath.Base(photo))
}

// cameraDevice turns what the photo says into the lines staff see.
func cameraDevice(d Device, tag map[string]any, file string) Device {
	get := func(k string) string {
		if n, ok := tag[k].(float64); ok {
			return fmt.Sprintf("%.0f", n)
		}
		s, _ := tag[k].(string)
		return strings.TrimSpace(s)
	}
	make, model := get("Make"), get("Model")
	if model == "" {
		d.State, d.Note = "error", "The newest photo doesn't say which camera took it. Take a new photo and press Check again."
		return d
	}
	first := strings.Split(make+" ", " ")[0]
	d.State, d.Note = "ready", ""
	d.Name = model
	if first != "" && !strings.HasPrefix(strings.ToLower(model), strings.ToLower(first)) {
		d.Name = strings.TrimSpace(titleCase(first) + " " + model)
	} else if strings.HasPrefix(model, strings.ToUpper(first)+" ") {
		d.Name = titleCase(first) + model[len(first):]
	}
	brand := strings.ToLower(first)
	d.add("Camera", d.Name, "")
	count, mechanical := get("ShutterCount"), get("MechanicalShutterCount")
	switch {
	case count != "" && count != "0":
		d.add("Shutter count", commas(count), "pass")
		if mechanical != "" && mechanical != count {
			d.add("Mechanical only", commas(mechanical), "")
		}
	case brand == "fujifilm" && get("ImageCount") != "":
		count = get("ImageCount")
		d.add("Shutter count", commas(count)+". A firmware update can reset this", "pass")
	case brand == "canon":
		d.add("Shutter count", "This Canon doesn't put it in photos", "check")
	case brand == "panasonic" || brand == "olympus" || brand == "om":
		d.add("Shutter count", "This make doesn't put it in photos", "check")
	default:
		d.add("Shutter count", "Not in this photo. Take a new photo with the camera, saved as a normal JPEG", "check")
	}
	lens := get("LensModel")
	if l := get("LensID"); l != "" && !strings.Contains(l, "Unknown") && len(l) > len(lens) {
		lens = l
	}
	d.add("Lens", lens, "")
	firmware := get("FirmwareVersion")
	if firmware == "" {
		firmware = get("Software")
	}
	d.add("Firmware", firmware, "")
	d.add("Photo taken", niceExifDate(get("DateTimeOriginal"))+" ("+file+")", "")
	serial := get("SerialNumber")
	d.add("Serial number", serial, "")
	d.Note = "The count is from the newest photo. If you didn't just take it, take one now and press Check again."
	d.Specs = d.Name
	if count != "" && count != "0" {
		d.Specs += ", shutter count " + commas(count)
	}
	return d
}

func niceExifDate(s string) string {
	if t, err := time.Parse("2006:01:02 15:04:05", s); err == nil {
		return t.Format("2 Jan 2006, 15:04")
	}
	return "date not known"
}

func titleCase(s string) string {
	if s == "" || strings.EqualFold(s, "OM") {
		return s
	}
	return strings.ToUpper(s[:1]) + strings.ToLower(s[1:])
}

// ── Watching for them ──

type cableTry struct {
	tries int
	next  time.Time
	dev   *Device
}

var cable = map[string]*cableTry{}

// scanCameras reads anything new. known holds what has been read already, by ID.
func scanCameras(known map[string]Device) map[string]Device {
	out := map[string]Device{}
	for _, root := range removableDrives() {
		id := "card:" + root
		if d, ok := known[id]; ok && d.State == "ready" {
			out[id] = d
		} else if d, ok := readCard(root); ok {
			out[id] = d
		}
	}
	present := map[string]bool{}
	for _, dev := range usbDevices() {
		if !cameraMakers.MatchString(dev) {
			continue
		}
		id := "camera:" + dev
		present[id] = true
		t := cable[id]
		if t == nil {
			t = &cableTry{next: time.Now().Add(3 * time.Second)} // give Windows a moment to set it up
			cable[id] = t
		}
		if t.dev == nil && t.tries < 3 && time.Now().After(t.next) {
			if d, ok := readCableCamera(id); ok {
				t.dev = &d
			}
			t.tries++
			t.next = time.Now().Add(8 * time.Second)
		}
		if t.dev != nil {
			out[id] = *t.dev
		}
	}
	for id := range cable {
		if !present[id] {
			delete(cable, id)
		}
	}
	return out
}

func sortedIDs(m map[string]Device) []string {
	ids := make([]string, 0, len(m))
	for id := range m {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	return ids
}
