package main

// Test history: every finished test saved on this computer, with who tested it, for looking back and reprinting.
// It stays here: it is never sent to COLE or anywhere else. Each test is one line in history.jsonl.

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
}

var historyMu sync.Mutex

func historyFile() string { return filepath.Join(homeDir(), "history.jsonl") }

func saveTest(s Saved) (Saved, error) {
	clip := func(v string, n int) string { v = strings.TrimSpace(v); return v[:min(len(v), n)] }
	s.Staff, s.Kind, s.Name, s.Verdict, s.Notes = clip(s.Staff, 40), clip(s.Kind, 20), clip(s.Name, 120), clip(s.Verdict, 40), clip(s.Notes, 1000)
	if s.Name == "" || len(s.Rows) == 0 {
		return s, errors.New("nothing to save")
	}
	if len(s.Rows) > 80 {
		s.Rows = s.Rows[:80]
	}
	b := make([]byte, 6)
	rand.Read(b)
	s.ID, s.When = hex.EncodeToString(b), time.Now()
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
	historyMu.Lock()
	defer historyMu.Unlock()
	b, err := os.ReadFile(historyFile())
	if err != nil {
		return err
	}
	var keep []string
	for _, line := range strings.Split(strings.TrimSpace(string(b)), "\n") {
		var s Saved
		if json.Unmarshal([]byte(line), &s) == nil && s.ID == id {
			continue
		}
		if line != "" {
			keep = append(keep, line)
		}
	}
	tmp := historyFile() + ".new"
	if err := os.WriteFile(tmp, []byte(strings.Join(keep, "\n")+"\n"), 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, historyFile())
}
