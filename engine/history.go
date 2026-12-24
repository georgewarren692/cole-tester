package main

// Test history: every finished test saved on this computer, with who tested it, for looking back and reprinting.
// The full test, with its IMEI and serial number, stays here. One with a SKU is also sent to COLE without them
// (cole.go). Each test is one line in history.jsonl.

import (
	"bufio"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

type Saved struct {
	ID      string    `json:"id"`
	When    time.Time `json:"when"`
	Staff   string    `json:"staff"`
	Kind    string    `json:"kind"`
	Name    string    `json:"name"`
	Verdict string    `json:"verdict"`
	Notes   string    `json:"notes"`
	Rows    []Row     `json:"rows"`
	SKU     string    `json:"sku"`
	// Whether COLE has it (the cole… words in cole.go; "" for tests saved before 1.7.0), and COLE's title for the SKU.
	Cole     string `json:"cole"`
	ColeNote string `json:"coleNote"`
}

var historyMu sync.Mutex

func historyFile() string { return filepath.Join(homeDir(), "history.jsonl") }

// saveTest saves a new test, or, given the ID of one already saved, puts it in that one's place.
func saveTest(s Saved) (Saved, error) {
	clip := func(v string, n int) string { v = strings.TrimSpace(v); return v[:min(len(v), n)] }
	s.Staff, s.Kind, s.Name, s.Verdict, s.Notes = clip(s.Staff, 40), clip(s.Kind, 20), clip(s.Name, 120), clip(s.Verdict, 40), clip(s.Notes, 1000)
	if s.Name == "" || len(s.Rows) == 0 {
		return s, errors.New("nothing to save")
	}
	if len(s.Rows) > 80 {
		s.Rows = s.Rows[:80]
	}
	var err error
	if s.SKU, err = cleanSKU(s.SKU); err != nil {
		return s, err
	}
	s.Cole, s.ColeNote, s.When = coleWaiting, "", time.Now()
	if s.SKU == "" {
		s.Cole = coleNoSKU
	}
	defer kickCole()
	if s.ID != "" {
		return s, changeTest(s.ID, func(old *Saved) {
			if s.SKU == "" && old.Cole == coleSent { // COLE has it under that SKU: it can be corrected, not taken away
				s.SKU, s.Cole = old.SKU, coleWaiting
			}
			*old = s
		})
	}
	b := make([]byte, 6)
	rand.Read(b)
	s.ID = hex.EncodeToString(b)
	line, _ := json.Marshal(s)
	historyMu.Lock()
	defer historyMu.Unlock()
	if err := os.MkdirAll(homeDir(), 0o700); err != nil {
		return s, err
	}
	f, err := os.OpenFile(historyFile(), os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o600)
	if err != nil {
		return s, err
	}
	defer f.Close()
	_, err = f.Write(append(line, '\n'))
	return s, err
}

// history gives the saved tests, newest first, up to limit.
func history(limit int) []Saved {
	historyMu.Lock()
	defer historyMu.Unlock()
	out := []Saved{}
	f, err := os.Open(historyFile())
	if err != nil {
		return out
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	sc.Buffer(make([]byte, 1<<20), 1<<20)
	for sc.Scan() {
		var s Saved
		if json.Unmarshal(sc.Bytes(), &s) == nil {
			out = append(out, s)
		}
	}
	for i, j := 0, len(out)-1; i < j; i, j = i+1, j-1 {
		out[i], out[j] = out[j], out[i]
	}
	return out[:min(len(out), limit)]
}

func deleteTest(id string) error {
	return rewrite(func(s *Saved) bool { return s.ID != id })
}

// changeTest changes one saved test.
func changeTest(id string, change func(*Saved)) error {
	found := false
	err := rewrite(func(s *Saved) bool {
		if s.ID == id {
			change(s)
			found = true
		}
		return true
	})
	if err == nil && !found {
		err = errors.New("That test isn't in the history any more.")
	}
	return err
}

// rewrite goes through every saved test, keeping the ones keep says yes to, with any change it made. A line that
// can't be read is left as it is.
func rewrite(keep func(*Saved) bool) error {
	historyMu.Lock()
	defer historyMu.Unlock()
	b, err := os.ReadFile(historyFile())
	if err != nil {
		return err
	}
	var out strings.Builder
	for _, line := range strings.Split(strings.TrimSpace(string(b)), "\n") {
		var s Saved
		if json.Unmarshal([]byte(line), &s) == nil {
			if !keep(&s) {
				continue
			}
			b, _ := json.Marshal(s)
			line = string(b)
		}
		if line != "" {
			out.WriteString(line + "\n")
		}
	}
	tmp := historyFile() + ".new"
	if err := os.WriteFile(tmp, []byte(out.String()), 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, historyFile())
}
