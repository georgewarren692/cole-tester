package main

// PS3 controllers over USB (George, 24 Dec 2026). Windows sees one but never tells it to start talking, so nothing
// can read it. Here Windows' own general USB driver, WinUSB, is put on the controller (ps3_windows.go), and this file
// starts it and reads it directly: raw sticks with no dead zone, button pressure, motion and battery.
// It's only read while the Controllers page is open.

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"sync"
	"time"
)

// ps3Line is an open line to one controller.
type ps3Line interface {
	Read([]byte) (int, error) // one report
	Control(kind, request byte, value uint16, data []byte) (int, error)
	Close() error
}

// PS3State is one report in the order browsers use for a standard controller, so the page can treat it like any other.
type PS3State struct {
	Pressed  []bool    `json:"pressed"`
	Pressure []float64 `json:"pressure"`
	Axes     []float64 `json:"axes"`   // left x, y, right x, y: -1 to 1
	Motion   []int     `json:"motion"` // tilt x, y, z and turn; still is about 512
	Battery  string    `json:"battery"`
}

// Where each button is: its byte and bit, and the byte with how hard it's pressed (0: it only says yes or no).
var ps3Buttons = [][3]int{
	{3, 0x40, 24}, {3, 0x20, 23}, {3, 0x80, 25}, {3, 0x10, 22}, // Cross, Circle, Square, Triangle
	{3, 0x04, 20}, {3, 0x08, 21}, {3, 0x01, 18}, {3, 0x02, 19}, // L1, R1, L2, R2
	{2, 0x01, 0}, {2, 0x08, 0}, {2, 0x02, 0}, {2, 0x04, 0}, // Select, Start, L3, R3
	{2, 0x10, 14}, {2, 0x40, 16}, {2, 0x80, 17}, {2, 0x20, 15}, // up, down, left, right
	{4, 0x01, 0}, // PS
}

func ps3Decode(b []byte) (PS3State, bool) {
	var s PS3State
	if len(b) < 49 || b[0] != 1 {
		return s, false
	}
	for _, k := range ps3Buttons {
		on, hard := b[k[0]]&byte(k[1]) != 0, 0.0
		if k[2] > 0 {
			hard = float64(b[k[2]]) / 255
		} else if on {
			hard = 1
		}
		s.Pressed, s.Pressure = append(s.Pressed, on), append(s.Pressure, hard)
	}
	for _, v := range b[6:10] {
		s.Axes = append(s.Axes, float64(v)/127.5-1)
	}
	for i := 41; i < 49; i += 2 {
		s.Motion = append(s.Motion, int(b[i])<<8|int(b[i+1]))
	}
	switch v := b[30]; {
	case v == 0xEE:
		s.Battery = "Charging"
	case v == 0xEF:
		s.Battery = "Full"
	case v <= 5:
		s.Battery = []string{"Empty", "Nearly empty", "About 25%", "About 50%", "About 75%", "Full"}[v]
	}
	return s, true
}

// ps3Start wakes the controller up: the same requests a PlayStation makes. Copies often miss one out, so no answer to
// the first two isn't a failure.
func ps3Start(l ps3Line) error {
	l.Control(0xA1, 1, 0x03F2, make([]byte, 17))
	l.Control(0xA1, 1, 0x03F5, make([]byte, 8))
	if _, err := l.Control(0x21, 9, 0x03F4, []byte{0x42, 0x0C, 0, 0}); err != nil {
		return err
	}
	return ps3Rumble(l, "")
}

// ps3Rumble buzzes one side for about a second (the controller times it itself) and lights the first light.
func ps3Rumble(l ps3Line, side string) error {
	b := make([]byte, 48)
	switch side { // the big motor is on the left
	case "L":
		b[3], b[4] = 200, 255
	case "R":
		b[1], b[2] = 200, 1
	}
	b[9] = 1 << 1
	for i := 10; i < 30; i += 5 {
		copy(b[i:], []byte{0xFF, 0x27, 0x10, 0x00, 0x32})
	}
	_, err := l.Control(0x21, 9, 0x0201, b)
	return err
}

var ps3 struct {
	sync.Mutex
	line     ps3Line
	watching int
	running  bool // one reader at a time
	last     []byte
	seq      uint64
	problem  string
}

// ps3Loop reads the controller for as long as a page is watching.
func ps3Loop() {
	for {
		ps3.Lock()
		on := ps3.watching > 0
		ps3.running = on
		ps3.Unlock()
		if !on {
			return
		}
		if _, ready := ps3Find(); !ready {
			time.Sleep(500 * time.Millisecond)
			continue
		}
		l, err := ps3Open()
		if err == nil {
			err = ps3Start(l)
			if err != nil {
				l.Close()
			}
		}
		ps3.Lock()
		ps3.problem = ""
		if err != nil {
			ps3.problem = "It's plugged in but didn't answer. Unplug it and plug it back in."
			logf("PS3 controller: %v", err)
		} else {
			ps3.line = l
		}
		ps3.Unlock()
		if err != nil {
			time.Sleep(time.Second)
			continue
		}
		b := make([]byte, 64)
		quiet := 0
		for quiet < 3 { // it reports 100 times a second, so 3 empty seconds means it has gone
			n, err := l.Read(b)
			ps3.Lock()
			on = ps3.watching > 0
			if s, ok := ps3Decode(b[:max(n, 0)]); err == nil && ok {
				quiet = 0
				ps3.last, _ = json.Marshal(s)
				ps3.seq++
			} else {
				quiet++
			}
			ps3.Unlock()
			if !on {
				break
			}
			if err != nil {
				if _, here := ps3Find(); !here {
					break
				}
			}
		}
		ps3.Lock()
		ps3.line, ps3.last = nil, nil
		ps3.seq++
		ps3.Unlock()
		l.Close()
	}
}

func ps3Status() map[string]any {
	here, ready := ps3Find()
	ps3.Lock()
	defer ps3.Unlock()
	return map[string]any{"supported": ps3Supported, "here": here, "ready": ready, "problem": ps3.problem}
}

// ps3Live streams every report to the page (server-sent events). An empty message means it was unplugged.
func ps3Live(w http.ResponseWriter, r *http.Request) {
	f, ok := w.(http.Flusher)
	if !ok || !ps3Supported {
		http.Error(w, "no", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-store")
	io.WriteString(w, ": hello\n\n")
	f.Flush()
	ps3.Lock()
	ps3.watching++
	if !ps3.running {
		ps3.running = true
		go ps3Loop()
	}
	ps3.Unlock()
	defer func() { ps3.Lock(); ps3.watching--; ps3.Unlock() }()
	var seen uint64
	tick := time.NewTicker(8 * time.Millisecond)
	defer tick.Stop()
	for {
		select {
		case <-r.Context().Done():
			return
		case <-tick.C:
		}
		ps3.Lock()
		seq, last := ps3.seq, ps3.last
		ps3.Unlock()
		if seq == seen {
			continue
		}
		seen = seq
		if last == nil {
			last = []byte("null")
		}
		if _, err := fmt.Fprintf(w, "data: %s\n\n", last); err != nil {
			return
		}
		f.Flush()
	}
}

func addPS3API(m *http.ServeMux, post func(string, func(*http.Request) (any, error)), get func(string, func(*http.Request) any)) {
	m.HandleFunc("GET /api/ps3/live", ps3Live)
	get("/api/ps3", func(*http.Request) any { return ps3Status() })
	post("/api/ps3/setup", func(r *http.Request) (any, error) {
		var in struct{ Undo bool }
		json.NewDecoder(io.LimitReader(r.Body, 1024)).Decode(&in)
		if err := ps3AskSetup(in.Undo); err != nil {
			return nil, err
		}
		return ps3Status(), nil
	})
	post("/api/ps3/rumble", func(r *http.Request) (any, error) {
		var in struct{ Side string }
		json.NewDecoder(io.LimitReader(r.Body, 1024)).Decode(&in)
		ps3.Lock()
		defer ps3.Unlock()
		if ps3.line == nil {
			return nil, errors.New("The controller isn't connected.")
		}
		return struct{}{}, ps3Rumble(ps3.line, in.Side)
	})
}
