package main

// What every test produces: a name, a state, and lines of label, value and mark.

import (
	"fmt"
	"strings"
)

// Row is one line of a result. Mark is "", "pass", "check" or "fail".
type Row struct {
	Label string `json:"label"`
	Value string `json:"value"`
	Mark  string `json:"mark"`
}

// Device is one thing that was tested. State is "reading", "action" (staff must do something), "error" or "ready".
type Device struct {
	ID    string `json:"id"`
	Kind  string `json:"kind"`
	Name  string `json:"name"`
	State string `json:"state"`
	Note  string `json:"note"`
	Specs string `json:"specs"`
	Rows  []Row  `json:"rows"`
	Why   string `json:"why"` // what couldn't be read, and the reason
	// Asks: things staff must read off the device itself, because they can't be read over the cable. "battery" (the
	// Settings battery-health figure) and "imei". Estimate: COLE Tester's own battery reading, shown as a hint only.
	Asks     []string `json:"asks,omitempty"`
	Estimate int      `json:"estimate,omitempty"`
}

// add puts a line in, unless there is nothing to say.
func (d *Device) add(label, value, mark string) {
	if value != "" {
		d.Rows = append(d.Rows, Row{label, value, mark})
	}
}

// niceSize is the size on the box: 512,110,190,592 bytes is "512 GB".
func niceSize(b int64) string {
	gb := float64(b) / 1e9
	switch {
	case b <= 0:
		return ""
	case gb >= 950:
		return strings.Replace(fmt.Sprintf("%.1f TB", gb/1000), ".0 ", " ", 1)
	}
	for _, size := range []float64{16, 32, 64, 120, 128, 240, 250, 256, 320, 480, 500, 512, 640, 750} {
		if gb > size*0.985 && gb < size*1.015 {
			return fmt.Sprintf("%.0f GB", size)
		}
	}
	return fmt.Sprintf("%.0f GB", gb)
}

// phoneStorage turns a phone's raw storage reading into the size on the box. A phone's usable partition is always a
// little under the marketed size (a "128 GB" phone reads about 112-128 GB), so it rounds up to the nearest size a
// phone is sold as. iPhone and Android both use this, so they read the same. Not for drives, where the true size is
// the whole point.
func phoneStorage(b int64) string {
	if b <= 0 {
		return ""
	}
	gb := float64(b) / 1e9
	for _, size := range []float64{8, 16, 32, 64, 128, 256, 512, 1024, 2048} {
		if gb <= size*1.02 {
			if size >= 1024 {
				return fmt.Sprintf("%.0f TB", size/1024)
			}
			return fmt.Sprintf("%.0f GB", size)
		}
	}
	return niceSize(b)
}

func commas(s string) string {
	for i := len(s) - 3; i > 0; i -= 3 {
		s = s[:i] + "," + s[i:]
	}
	return s
}

func nonEmpty(list ...string) []string {
	var out []string
	for _, s := range list {
		if strings.TrimSpace(s) != "" {
			out = append(out, s)
		}
	}
	return out
}

func joinIf(s, tail string) string {
	if s == "" {
		return ""
	}
	return s + tail
}
