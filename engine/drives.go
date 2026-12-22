package main

// Drives and memory cards: their health, and whether they really hold what they say. Fake drives (a 32 GB chip
// sold as 2 TB) are common second-hand; they only show themselves when data is written past their real size.
//
// SAFETY: the check only ever writes new files into a folder of its own, in the drive's free space, and deletes
// them afterwards, even when stopped. It never touches files already on the drive, and never the Windows drive.

import (
	_ "embed"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/rand/v2"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

//go:embed drives.ps1
var drivesScript string

type driveInfo struct {
	Letter, Label, FS, Type, Disk, Bus, Media, Health string
	Size, Free, DiskSize                              float64
	Temp, Wear, ReadErrors, WriteErrors, Hours        *float64
}

// listDrives asks Windows for the drives. Elsewhere it lists nothing (tests set it).
var listDrives = func() ([]driveInfo, error) {
	out, err := powershell(time.Minute, drivesScript)
	if err != nil {
		return nil, err
	}
	var d []driveInfo
	if err := json.Unmarshal([]byte(strings.TrimSpace(out)), &d); err != nil {
		return nil, err
	}
	return d, nil
}

func driveDevice(d driveInfo) Device {
	name := strings.TrimSpace(d.Disk)
	if name == "" {
		name = "Drive " + d.Letter + ":"
	}
	dev := Device{ID: "drive:" + d.Letter, Kind: "drive", Name: name + " (" + d.Letter + ":)", State: "ready"}
	kind := map[string]string{"SSD": "SSD", "HDD": "hard drive"}[d.Media]
	if d.Bus == "SD" || d.Bus == "MMC" {
		kind = "memory card"
	}
	dev.add("Drive", name, "")
	dev.add("Size", strings.TrimSpace(niceSize(int64(max(d.DiskSize, d.Size)))+" "+kind), "")
	dev.add("Connected by", d.Bus, "")
	dev.add("Free space", niceSize(int64(d.Free))+" of "+niceSize(int64(d.Size)), "")
	switch d.Health {
	case "Healthy":
		dev.add("Health", "Healthy", "pass")
	case "Warning":
		dev.add("Health", "Windows says it's starting to fail", "fail")
	case "Unhealthy":
		dev.add("Health", "Windows says it's failing", "fail")
	default:
		dev.add("Health", "Not given by this drive", "")
	}
	num := func(p *float64) (float64, bool) {
		if p == nil {
			return 0, false
		}
		return *p, true
	}
	if w, ok := num(d.Wear); ok {
		mark := "pass"
		if w >= 80 {
			mark = "fail"
		} else if w >= 50 {
			mark = "check"
		}
		dev.add("Wear", fmt.Sprintf("%.0f%% used up", w), mark)
	}
	if h, ok := num(d.Hours); ok {
		dev.add("Hours used", fmt.Sprintf("%.0f", h), "")
	}
	if t, ok := num(d.Temp); ok && t > 0 {
		dev.add("Temperature", fmt.Sprintf("%.0f °C", t), map[bool]string{true: "check", false: ""}[t > 60])
	}
	r, ok1 := num(d.ReadErrors)
	w, ok2 := num(d.WriteErrors)
	if ok1 || ok2 {
		mark := "pass"
		if r+w > 0 {
			mark = "fail"
		}
		dev.add("Errors", fmt.Sprintf("%.0f read, %.0f write", r, w), mark)
	}
	dev.Specs = strings.TrimSpace(niceSize(int64(max(d.DiskSize, d.Size))) + " " + kind + " " + name)
	return dev
}

// ── The size and speed check ──

type driveCheck struct {
	Letter  string  `json:"letter"`
	Full    bool    `json:"full"`
	Phase   string  `json:"phase"` // writing, reading, done, stopped, error
	Done    float64 `json:"done"`  // bytes so far in this phase
	Total   float64 `json:"total"`
	Write   float64 `json:"write"` // MB/s
	Read    float64 `json:"read"`
	BadAt   float64 `json:"badAt"` // bytes written before the data went wrong; 0 when it didn't
	Message string  `json:"message"`
	stop    bool
}

var checks = struct {
	sync.Mutex
	m map[string]*driveCheck
}{m: map[string]*driveCheck{}}

const block = 64 << 20

func fillBlock(b []byte, seed uint64) {
	r := rand.New(rand.NewPCG(seed, 0x9e3779b97f4a7c15))
	for i := 0; i+8 <= len(b); i += 8 {
		binary.LittleEndian.PutUint64(b[i:], r.Uint64())
	}
}

// startDriveCheck writes and reads back test files on one drive. full: all the free space; else 1 GB.
func startDriveCheck(letter string, full bool, root string) error {
	checks.Lock()
	if c := checks.m[letter]; c != nil && (c.Phase == "writing" || c.Phase == "reading") {
		checks.Unlock()
		return errors.New("already checking this drive")
	}
	c := &driveCheck{Letter: letter, Full: full, Phase: "writing"}
	checks.m[letter] = c
	checks.Unlock()
	go runDriveCheck(c, root)
	return nil
}

func stopDriveCheck(letter string) {
	checks.Lock()
	if c := checks.m[letter]; c != nil {
		c.stop = true
	}
	checks.Unlock()
}

func set(c *driveCheck, f func()) { checks.Lock(); f(); checks.Unlock() }

func runDriveCheck(c *driveCheck, root string) {
	dir := filepath.Join(root, "COLE Tester check")
	last := checkDrive(c, dir)
	os.RemoveAll(dir) // always, whatever happened, and before the screens hear it's finished
	set(c, last)
}

// checkDrive does the writing and reading, and returns the final update.
func checkDrive(c *driveCheck, dir string) func() {
	fail := func(msg string) func() { return func() { c.Phase, c.Message = "error", msg } }
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return fail("Couldn't write to this drive. It may be locked or read-only.")
	}
	free, err := freeSpace(filepath.Dir(dir))
	if err != nil || free < 2*block {
		return fail("There isn't enough free space on it to check.")
	}
	total := float64(1 << 30)
	if c.Full || total > float64(free)-block {
		total = float64(free) - block // leave a little room, so Windows doesn't complain
	}
	n := int(total / block)
	set(c, func() { c.Total = float64(n) * block })
	buf, want := make([]byte, block), make([]byte, block)
	start := time.Now()
	for i := 0; i < n; i++ {
		if stopped(c) {
			return func() { c.Phase = "stopped" }
		}
		fillBlock(buf, uint64(i))
		if err := writeFile(filepath.Join(dir, fmt.Sprintf("%06d.bin", i)), buf); err != nil {
			// Running out of room early is itself the sign of a fake drive.
			return func() {
				c.Phase, c.BadAt = "done", float64(i)*block
				c.Message = "It ran out of room early: " + err.Error()
			}
		}
		set(c, func() { c.Done = float64(i+1) * block; c.Write = c.Done / 1e6 / time.Since(start).Seconds() })
	}
	set(c, func() { c.Phase, c.Done = "reading", 0 })
	start = time.Now()
	for i := 0; i < n; i++ {
		if stopped(c) {
			return func() { c.Phase = "stopped" }
		}
		f, err := os.Open(filepath.Join(dir, fmt.Sprintf("%06d.bin", i)))
		if err == nil {
			_, err = io.ReadFull(f, buf)
			f.Close()
		}
		fillBlock(want, uint64(i))
		if err != nil || string(buf) != string(want) {
			return func() { c.Phase, c.BadAt = "done", float64(i)*block }
		}
		set(c, func() { c.Done = float64(i+1) * block; c.Read = c.Done / 1e6 / time.Since(start).Seconds() })
	}
	return func() { c.Phase = "done" }
}

func writeFile(path string, b []byte) error {
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	if _, err = f.Write(b); err == nil {
		err = f.Sync() // make it reach the drive, not just memory
	}
	if e := f.Close(); err == nil {
		err = e
	}
	return err
}

// driveCheckRows turns a finished check into result lines.
func driveCheckRows(c driveCheck, claimed float64) []Row {
	var rows []Row
	switch {
	case c.Phase != "done":
	case c.BadAt > 0 || c.Message != "":
		rows = append(rows, Row{"Real size", fmt.Sprintf("FAKE or faulty: data went wrong after about %s. It says %s", niceSize(int64(c.BadAt)), niceSize(int64(claimed))), "fail"})
	case c.Full:
		rows = append(rows, Row{"Real size", "Every free byte checked and correct", "pass"})
	default:
		rows = append(rows, Row{"Real size", "First 1 GB correct. Run the full check to prove the whole size", ""})
	}
	if c.Write > 0 {
		rows = append(rows, Row{"Write speed", fmt.Sprintf("%.0f MB/s", c.Write), ""})
	}
	if c.Read > 0 && c.Total >= 4<<30 { // smaller reads come back from memory, not the drive
		rows = append(rows, Row{"Read speed", fmt.Sprintf("%.0f MB/s", c.Read), ""})
	}
	return rows
}

// drives lists them with any check results added.
func drives() ([]Device, error) {
	list, err := listDrives()
	if err != nil {
		return nil, err
	}
	out := []Device{}
	checks.Lock()
	defer checks.Unlock()
	for _, d := range list {
		dev := driveDevice(d)
		if c := checks.m[d.Letter]; c != nil {
			dev.Rows = append(dev.Rows, driveCheckRows(*c, max(d.DiskSize, d.Size))...)
		}
		out = append(out, dev)
	}
	return out, nil
}

func driveChecks() map[string]driveCheck {
	checks.Lock()
	defer checks.Unlock()
	out := map[string]driveCheck{}
	for k, v := range checks.m {
		out[k] = *v
	}
	return out
}

func stopped(c *driveCheck) bool { checks.Lock(); defer checks.Unlock(); return c.stop }
