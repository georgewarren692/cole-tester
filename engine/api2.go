package main

// The newer questions the screens ask: on-phone tests, drives, sensor photos, history and settings.
// All of them are this computer only, behind the same token and address checks as the rest (handler in main.go).

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// ── Settings: the staff names and who is testing now. Kept by the engine, because the screens' own storage
// is tied to the engine's address, which changes every time the app starts. ──

type Settings struct {
	Staff   []string `json:"staff"`
	Current string   `json:"current"`
}

var settingsMu sync.Mutex

func settingsFile() string { return filepath.Join(homeDir(), "settings.json") }

func loadSettings() Settings {
	settingsMu.Lock()
	defer settingsMu.Unlock()
	s := Settings{Staff: []string{}}
	if b, err := os.ReadFile(settingsFile()); err == nil {
		json.Unmarshal(b, &s)
	}
	if s.Staff == nil {
		s.Staff = []string{}
	}
	return s
}

func saveSettings(s Settings) (Settings, error) {
	clean := []string{}
	seen := map[string]bool{}
	for _, n := range s.Staff {
		n = strings.TrimSpace(n)
		if n != "" && len(n) <= 40 && !seen[strings.ToLower(n)] && len(clean) < 30 {
			seen[strings.ToLower(n)] = true
			clean = append(clean, n)
		}
	}
	s.Staff = clean
	if !seen[strings.ToLower(strings.TrimSpace(s.Current))] {
		s.Current = ""
	}
	settingsMu.Lock()
	defer settingsMu.Unlock()
	os.MkdirAll(homeDir(), 0o700)
	b, _ := json.MarshalIndent(s, "", "  ")
	return s, os.WriteFile(settingsFile(), b, 0o600)
}

// ── Drives: Windows takes a few seconds to list them, so the list is kept and refreshed in the background. ──

var driveCache struct {
	sync.Mutex
	list    []Device
	err     string
	at      time.Time
	working bool
}

func cachedDrives() ([]Device, string) {
	driveCache.Lock()
	defer driveCache.Unlock()
	if !driveCache.working && time.Since(driveCache.at) > 4*time.Second {
		driveCache.working = true
		go func() {
			list, err := drives()
			driveCache.Lock()
			driveCache.list, driveCache.err, driveCache.at, driveCache.working = list, "", time.Now(), false
			if err != nil {
				driveCache.err = "Couldn't list the drives: " + err.Error()
			}
			driveCache.Unlock()
		}()
	}
	if driveCache.list == nil {
		return []Device{}, driveCache.err
	}
	return driveCache.list, driveCache.err
}

// driveRoot finds the drive by letter, and only one that was listed: never the Windows drive or anything else.
var driveRoot = func(letter string) (string, error) {
	list, _ := cachedDrives()
	for _, d := range list {
		if d.ID == "drive:"+letter && len(letter) == 1 {
			return letter + `:\`, nil
		}
	}
	return "", errors.New("That drive isn't plugged in any more.")
}

func addAPI(m *http.ServeMux, post func(string, func(*http.Request) (any, error)), get func(string, func(*http.Request) any)) {
	get("/api/phonetests", func(*http.Request) any { return phoneTests() })
	post("/api/phonelink", func(r *http.Request) (any, error) {
		var in struct{ Device string }
		json.NewDecoder(io.LimitReader(r.Body, 1024)).Decode(&in)
		if in.Device == "" {
			in.Device = "manual"
		}
		return newSession(in.Device)
	})

	get("/api/drives", func(*http.Request) any {
		list, err := cachedDrives()
		return map[string]any{"drives": list, "error": err, "checks": driveChecks()}
	})
	post("/api/drivecheck", func(r *http.Request) (any, error) {
		var in struct {
			Letter string
			Full   bool
		}
		json.NewDecoder(io.LimitReader(r.Body, 1024)).Decode(&in)
		root, err := driveRoot(in.Letter)
		if err != nil {
			return nil, err
		}
		return struct{}{}, startDriveCheck(in.Letter, in.Full, root)
	})
	post("/api/drivestop", func(r *http.Request) (any, error) {
		var in struct{ Letter string }
		json.NewDecoder(io.LimitReader(r.Body, 1024)).Decode(&in)
		stopDriveCheck(in.Letter)
		return struct{}{}, nil
	})

	post("/api/sensor", func(r *http.Request) (any, error) {
		photo, err := io.ReadAll(io.LimitReader(r.Body, 120<<20))
		if err != nil {
			return nil, err
		}
		if r.URL.Query().Get("kind") == "dust" {
			return sensorDust(photo)
		}
		return deadPixels(photo)
	})

	get("/api/kinect", func(*http.Request) any { return kinect() })

	get("/api/history", func(*http.Request) any { return history(500) })
	post("/api/history", func(r *http.Request) (any, error) {
		var s Saved
		if err := json.NewDecoder(io.LimitReader(r.Body, 256<<10)).Decode(&s); err != nil {
			return nil, err
		}
		return saveTest(s)
	})
	post("/api/history/delete", func(r *http.Request) (any, error) {
		var in struct{ ID string }
		json.NewDecoder(io.LimitReader(r.Body, 1024)).Decode(&in)
		return struct{}{}, deleteTest(in.ID)
	})

	addColeAPI(post, get)
	post("/api/watch", func(*http.Request) (any, error) {
		list, why := readWatches()
		if len(list) == 0 {
			return nil, errors.New(why)
		}
		return list, nil
	})
	post("/api/ereader", func(*http.Request) (any, error) { return readEreader() })
	post("/api/stream", func(r *http.Request) (any, error) {
		var in struct{ Address string }
		json.NewDecoder(io.LimitReader(r.Body, 1024)).Decode(&in)
		return readStream(in.Address)
	})
	addPS3API(m, post, get)

	get("/api/settings", func(*http.Request) any { return loadSettings() })
	post("/api/settings", func(r *http.Request) (any, error) {
		var s Settings
		if err := json.NewDecoder(io.LimitReader(r.Body, 16<<10)).Decode(&s); err != nil {
			return nil, err
		}
		return saveSettings(s)
	})
}
