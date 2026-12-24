// COLE Tester engine: finds what is plugged into this computer and reads it. The COLE Tester app (Electron)
// starts it, shows its screens from it, and stops it. It talks only to this computer: nothing goes to COLE.
//
// Started as: cole-tester-engine [-port N]   with COLE_TESTER_TOKEN set by the app.
// When ready it prints "READY <port>" on one line. It stops when the app closes its input.
package main

import (
	"bufio"
	"crypto/rand"
	"embed"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"
)

var version = "dev" // set by the build

// The app's screens (ui/dist, copied in by the build) and the older test page that runs the browser-based tests.
//
//go:embed all:ui
var uiFiles embed.FS

//go:embed suite.html
var suiteHTML string

var (
	token      = os.Getenv("COLE_TESTER_TOKEN")
	address    string
	removeTray = func() {}
	again      = make(chan struct{}, 1)

	mu      sync.Mutex // guards everything below
	devices = map[string]Device{}
	laptop  *Device
)

// homeDir is where this computer keeps COLE Tester's own files: trusted phones, downloaded tools, the log.
func homeDir() string {
	base := os.Getenv("LOCALAPPDATA")
	if h, err := os.UserHomeDir(); runtime.GOOS == "darwin" && err == nil {
		base = filepath.Join(h, "Library", "Application Support")
	}
	if base == "" {
		base = os.TempDir()
	}
	return filepath.Join(base, "COLE Tester")
}

// logf writes to a small log, for working out problems on a shop computer.
func logf(format string, a ...any) {
	if os.MkdirAll(homeDir(), 0o755) != nil {
		return
	}
	file := filepath.Join(homeDir(), "engine-log.txt")
	if i, err := os.Stat(file); err == nil && i.Size() > 500_000 {
		os.Rename(file, file+".old")
	}
	if f, err := os.OpenFile(file, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644); err == nil {
		fmt.Fprintf(f, time.Now().Format("2006-01-02 15:04:05 ")+format+"\r\n", a...)
		f.Close()
	}
}

// ── Finding phones and cameras ── every 3 seconds, or straight away after "Check again" ──

func watch() {
	for {
		mu.Lock()
		old := make(map[string]Device, len(devices))
		for k, v := range devices {
			old[k] = v
		}
		mu.Unlock()
		next := scanCameras(old)
		phones, _ := muxPhones()
		for _, p := range phones {
			id := "apple:" + p.udid
			if d, ok := old[id]; ok && d.State == "ready" {
				next[id] = d
			} else {
				reading(id, "phone", "iPhone or iPad")
				next[id] = readIPhone(p)
			}
		}
		for serial, st := range adbPhones() {
			id := "android:" + serial
			if d, ok := old[id]; ok && d.State == "ready" && st == "device" {
				next[id] = d
			} else {
				reading(id, "phone", "Android phone")
				next[id] = readAndroid(serial, st)
			}
		}
		mu.Lock()
		devices = next
		mu.Unlock()
		select {
		case <-again:
			mu.Lock()
			devices = map[string]Device{}
			mu.Unlock()
			cable = map[string]*cableTry{}
		case <-time.After(3 * time.Second):
		}
	}
}

// reading shows that something has been found while it is still being read, which can take a while.
func reading(id, kind, name string) {
	mu.Lock()
	defer mu.Unlock()
	if _, ok := devices[id]; !ok {
		devices[id] = Device{ID: id, Kind: kind, Name: name, State: "reading", Note: "Reading it. This can take up to a minute."}
	}
}

func checkAgain() {
	select {
	case again <- struct{}{}:
	default:
	}
}

func checkLaptop() {
	mu.Lock()
	if laptop != nil && laptop.State == "reading" {
		mu.Unlock()
		return
	}
	laptop = &Device{ID: "this", Kind: "laptop", Name: "This computer", State: "reading"}
	mu.Unlock()
	d := readLaptop()
	mu.Lock()
	laptop = &d
	mu.Unlock()
}

func appleReady() bool {
	c, err := muxDial()
	if err == nil {
		c.Close()
	}
	return err == nil
}

func state() map[string]any {
	mu.Lock()
	defer mu.Unlock()
	list := []Device{}
	for _, id := range sortedIDs(devices) {
		list = append(list, devices[id])
	}
	return map[string]any{"version": version, "devices": list, "laptop": laptop, "android": androidTool(), "apple": appleReady(), "running": true, "latest": version, "phoneTests": phoneTests()}
}

// ── The screens and their questions ── this computer only ──

func page(html string) string {
	os := map[string]string{"darwin": "mac", "windows": "windows"}[runtime.GOOS]
	here, _ := json.Marshal(map[string]any{"token": token, "version": version, "os": os, "installed": true})
	html = strings.Replace(html, "var HERE = null;", "var HERE = "+string(here)+";", 1)
	return strings.Replace(html, "<!--TESTER-->", `<script>window.TESTER=`+string(here)+`</script>`, 1)
}

func handler() http.Handler {
	m := http.NewServeMux()
	ui, _ := fs.Sub(uiFiles, "ui")
	files := http.FileServer(http.FS(ui))
	html := func(w http.ResponseWriter, body string) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self'")
		io.WriteString(w, page(body))
	}
	m.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) {
		b, err := fs.ReadFile(ui, "index.html")
		if err != nil {
			http.Error(w, "The screens are missing from this build.", 500)
			return
		}
		html(w, string(b))
	})
	m.HandleFunc("GET /suite.html", func(w http.ResponseWriter, r *http.Request) { html(w, suiteHTML) })
	m.Handle("GET /assets/", files)
	read := func(path string, f func(http.ResponseWriter)) {
		m.HandleFunc("GET "+path, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Cache-Control", "no-store")
			f(w)
		})
	}
	read("/api/state", func(w http.ResponseWriter) { json.NewEncoder(w).Encode(state()) })
	read("/state", func(w http.ResponseWriter) { json.NewEncoder(w).Encode(state()) })           // the older test page
	read("/testing/devices", func(w http.ResponseWriter) { json.NewEncoder(w).Encode(state()) }) // the older test page
	read("/hello", func(w http.ResponseWriter) {
		json.NewEncoder(w).Encode(map[string]any{"app": "COLE Tester", "version": version, "installed": true})
	})
	do := func(path string, f func()) {
		m.HandleFunc("POST "+path, func(w http.ResponseWriter, r *http.Request) {
			if r.Header.Get("X-Token") != token {
				http.Error(w, "no", http.StatusForbidden)
				return
			}
			f()
			io.WriteString(w, "{}")
		})
	}
	for _, p := range []string{"/api/laptop", "/laptop"} {
		do(p, func() { go checkLaptop() })
	}
	for _, p := range []string{"/api/again", "/testing/again"} {
		do(p, checkAgain)
	}
	for _, p := range []string{"/api/android", "/android"} {
		do(p, func() { go getAdb() })
	}
	addAPI(m, func(path string, f func(*http.Request) (any, error)) {
		m.HandleFunc("POST "+path, func(w http.ResponseWriter, r *http.Request) {
			if r.Header.Get("X-Token") != token {
				http.Error(w, "no", http.StatusForbidden)
				return
			}
			out, err := f(r)
			w.Header().Set("Content-Type", "application/json")
			if err != nil {
				w.WriteHeader(http.StatusBadRequest)
				json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
				return
			}
			json.NewEncoder(w).Encode(out)
		})
	}, func(path string, f func(*http.Request) any) {
		m.HandleFunc("GET "+path, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("Content-Type", "application/json")
			json.NewEncoder(w).Encode(f(r))
		})
	})
	// Only this computer, asking for this address by name: no website can get in through it.
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != address {
			http.Error(w, "no", http.StatusForbidden)
			return
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		m.ServeHTTP(w, r)
	})
}

func main() {
	port := flag.Int("port", 0, "port to listen on (0: any free one)")
	setup := flag.String("ps3", "", "install or undo the PS3 controller setup, then stop (needs an administrator)")
	flag.Parse()
	if *setup != "" {
		os.Exit(ps3Setup(*setup))
	}
	if token == "" {
		b := make([]byte, 16)
		rand.Read(b)
		token = hex.EncodeToString(b)
	}
	l, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", *port))
	if err != nil {
		fmt.Println("ERROR", err)
		os.Exit(1)
	}
	address = l.Addr().String()
	go watch()
	go coleLoop()
	go (&http.Server{Handler: handler(), ReadHeaderTimeout: 10 * time.Second}).Serve(l)
	fmt.Printf("READY %d\n", l.Addr().(*net.TCPAddr).Port)
	// The app keeps this open. When it closes, by quitting or crashing, the engine stops too.
	io.Copy(io.Discard, bufio.NewReader(os.Stdin))
	if androidTool() == "ready" {
		adb("kill-server")
	}
}
