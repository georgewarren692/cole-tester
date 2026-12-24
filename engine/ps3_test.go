//go:build !windows

package main

import (
	"bufio"
	"encoding/json"
	"errors"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

type fakePS3 struct {
	report  []byte
	started bool
	sent    [][]byte
	gone    bool
}

func (f *fakePS3) Read(b []byte) (int, error) {
	time.Sleep(2 * time.Millisecond)
	if !f.started || f.gone {
		return 0, errors.New("nothing")
	}
	return copy(b, f.report), nil
}
func (f *fakePS3) Control(kind, request byte, value uint16, data []byte) (int, error) {
	if kind == 0x21 && value == 0x03F4 {
		f.started = true
	}
	if value == 0x0201 {
		f.sent = append(f.sent, append([]byte{}, data...))
	}
	if kind == 0xA1 { // a copy that doesn't know these
		return 0, errors.New("stall")
	}
	return len(data), nil
}
func (f *fakePS3) Close() error { return nil }

func ps3Report() []byte {
	b := make([]byte, 49)
	b[0] = 1
	b[2], b[3], b[4] = 0x20|0x01, 0x40|0x01, 1 // right, Select, Cross, L2, PS
	b[6], b[7], b[8], b[9] = 128, 0, 255, 138
	b[15], b[18], b[24] = 100, 255, 51
	b[30] = 0xEE
	copy(b[41:], []byte{2, 0, 2, 10, 1, 0x90, 1, 0xF0})
	return b
}

func TestPS3Decode(t *testing.T) {
	s, ok := ps3Decode(ps3Report())
	if !ok {
		t.Fatal("not read")
	}
	var on []int
	for i, p := range s.Pressed {
		if p {
			on = append(on, i)
		}
	}
	if j, _ := json.Marshal(on); string(j) != "[0,6,8,15,16]" {
		t.Error("pressed", on)
	}
	if s.Pressure[0] != 0.2 || s.Pressure[6] != 1 || s.Axes[1] != -1 || s.Axes[2] != 1 || s.Axes[0] > 0.005 || s.Battery != "Charging" || s.Motion[1] != 522 {
		t.Errorf("%+v", s)
	}
	if _, ok := ps3Decode(make([]byte, 49)); ok {
		t.Error("an empty report isn't one")
	}
}

func TestPS3Live(t *testing.T) {
	f := &fakePS3{report: ps3Report()}
	ps3Supported, ps3Find, ps3Open = true, func() (bool, bool) { return !f.gone, !f.gone }, func() (ps3Line, error) { return f, nil }
	srv := httptest.NewServer(handler())
	defer srv.Close()
	address = strings.TrimPrefix(srv.URL, "http://")
	r, err := srv.Client().Get(srv.URL + "/api/ps3/live")
	if err != nil {
		t.Fatal(err)
	}
	lines := bufio.NewScanner(r.Body)
	next := func(want string) {
		for lines.Scan() {
			if strings.HasPrefix(lines.Text(), "data:") && strings.Contains(lines.Text(), want) {
				return
			}
		}
		t.Fatal("never saw ", want)
	}
	next(`"battery":"Charging"`)
	ps3.Lock()
	ps3Rumble(ps3.line, "L")
	ps3.Unlock()
	if b := f.sent[len(f.sent)-1]; b[4] != 255 || b[2] != 0 || b[9] != 2 || b[10] != 0xFF {
		t.Errorf("rumble %v", b)
	}
	f.gone = true
	next("null")
	r.Body.Close()
}
