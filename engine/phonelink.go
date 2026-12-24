package main

// On-phone tests. A web page can't reach a phone's screen, speakers, microphone or cameras over the cable, so the
// phone opens a test page instead: COLE Tester shows a QR code, the phone (on the shop Wi-Fi) scans it, runs each
// test, and sends each answer back here, where it joins that phone's diagnostic.
//
// SAFETY: this is the only part of the engine reachable from other devices. It answers on the local network only,
// serves nothing but the test page, and only for a session code made a moment ago (unguessable, 30 minutes). It
// reads nothing from this computer. Phones only allow the camera and microphone on secure (https) pages, so it has
// its own certificate, made on first use and kept, so a phone only has to accept it once.

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

//go:embed phone.html
var phoneHTML string

const phonePort = 5078 // fixed, so the Windows firewall only has to allow it once
const sessionLife = 30 * time.Minute

// Check is one on-phone test's answer.
type Check struct {
	ID    string `json:"id"`
	Label string `json:"label"`
	Value string `json:"value"`
	Mark  string `json:"mark"`
}

type phoneSession struct {
	Code    string    `json:"-"`
	Device  string    `json:"device"` // the phone's id in the diagnostic, or "manual" for a phone without a cable
	URL     string    `json:"url"`
	Opened  bool      `json:"opened"`
	Phone   string    `json:"phone"` // what the phone's browser says it is
	Checks  []Check   `json:"checks"`
	Done    bool      `json:"done"`
	Started time.Time `json:"started"`
}

var link struct {
	sync.Mutex
	on       bool
	err      string
	ip       string
	sessions map[string]*phoneSession // by code
}

// findLAN can be swapped by the tests.
var findLAN = lanIP

// lanIP is this computer's address on the shop network: a private IPv4 address on a working interface.
func lanIP() string {
	ifs, _ := net.Interfaces()
	var found []string
	for _, i := range ifs {
		if i.Flags&net.FlagUp == 0 || i.Flags&net.FlagLoopback != 0 {
			continue
		}
		addrs, _ := i.Addrs()
		for _, a := range addrs {
			if n, ok := a.(*net.IPNet); ok && n.IP.To4() != nil && n.IP.IsPrivate() {
				found = append(found, n.IP.String())
			}
		}
	}
	sort.Slice(found, func(a, b int) bool {
		return strings.HasPrefix(found[a], "192.168.") && !strings.HasPrefix(found[b], "192.168.")
	})
	if len(found) == 0 {
		return ""
	}
	return found[0]
}

// phoneCert is the certificate phones see: made once and kept, so a phone that has accepted it keeps working.
func phoneCert() (tls.Certificate, error) {
	file := filepath.Join(homeDir(), "phone-link.pem")
	if b, err := os.ReadFile(file); err == nil {
		if c, err := tls.X509KeyPair(b, b); err == nil {
			if leaf, err := x509.ParseCertificate(c.Certificate[0]); err == nil && time.Until(leaf.NotAfter) > 30*24*time.Hour {
				return c, nil
			}
		}
	}
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return tls.Certificate{}, err
	}
	serial, _ := rand.Int(rand.Reader, big.NewInt(1<<62))
	host, _ := os.Hostname()
	t := &x509.Certificate{SerialNumber: serial, Subject: pkix.Name{CommonName: "COLE Tester " + host, Organization: []string{"New & Used Trading Ltd"}},
		NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().AddDate(5, 0, 0), KeyUsage: x509.KeyUsageDigitalSignature,
		ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}, IPAddresses: []net.IP{net.ParseIP("127.0.0.1")}}
	if ip := net.ParseIP(findLAN()); ip != nil {
		t.IPAddresses = append(t.IPAddresses, ip)
	}
	der, err := x509.CreateCertificate(rand.Reader, t, t, &key.PublicKey, key)
	if err != nil {
		return tls.Certificate{}, err
	}
	kb, _ := x509.MarshalECPrivateKey(key)
	b := append(pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der}), pem.EncodeToMemory(&pem.Block{Type: "EC PRIVATE KEY", Bytes: kb})...)
	os.MkdirAll(homeDir(), 0o700)
	os.WriteFile(file, b, 0o600)
	return tls.X509KeyPair(b, b)
}

// startLink opens the phone address the first time someone asks for on-phone tests.
func startLink() error {
	link.Lock()
	defer link.Unlock()
	if link.on {
		return nil
	}
	if link.ip = findLAN(); link.ip == "" {
		return errors.New("This computer isn't on a network the phone can reach. Connect it to the shop Wi-Fi or network")
	}
	cert, err := phoneCert()
	if err != nil {
		return err
	}
	l, err := tls.Listen("tcp", fmt.Sprintf(":%d", phonePort), &tls.Config{Certificates: []tls.Certificate{cert}, MinVersion: tls.VersionTLS12})
	if err != nil {
		return fmt.Errorf("Couldn't open the phone address (%v). Is another COLE Tester open?", err)
	}
	link.on, link.sessions = true, map[string]*phoneSession{}
	go (&http.Server{Handler: phoneHandler(), ReadHeaderTimeout: 10 * time.Second, MaxHeaderBytes: 16 << 10}).Serve(l)
	return nil
}

// newSession makes a fresh test page address for one phone.
func newSession(device string) (*phoneSession, error) {
	if err := startLink(); err != nil {
		return nil, err
	}
	b := make([]byte, 12)
	rand.Read(b)
	s := &phoneSession{Code: hex.EncodeToString(b), Device: device, Started: time.Now(), Checks: []Check{}}
	s.URL = fmt.Sprintf("https://%s:%d/p/%s", link.ip, phonePort, s.Code)
	link.Lock()
	defer link.Unlock()
	for code, old := range link.sessions { // one page per phone, and none left lying about
		if old.Device == device || time.Since(old.Started) > sessionLife {
			delete(link.sessions, code)
		}
	}
	link.sessions[s.Code] = s
	return s, nil
}

// phoneTests gives every session's answers, by phone, for the screens.
func phoneTests() map[string]phoneSession {
	link.Lock()
	defer link.Unlock()
	out := map[string]phoneSession{}
	for _, s := range link.sessions {
		if time.Since(s.Started) < sessionLife {
			c := *s
			c.Checks = append([]Check(nil), s.Checks...)
			out[s.Device] = c
		}
	}
	return out
}

func session(code string) *phoneSession {
	link.Lock()
	defer link.Unlock()
	s := link.sessions[code]
	if s == nil || time.Since(s.Started) > sessionLife {
		return nil
	}
	return s
}

func phoneHandler() http.Handler {
	m := http.NewServeMux()
	m.HandleFunc("GET /p/{code}", func(w http.ResponseWriter, r *http.Request) {
		s := session(r.PathValue("code"))
		if s == nil {
			http.Error(w, "This test page has expired. Scan the new code on the testing computer.", http.StatusNotFound)
			return
		}
		link.Lock()
		s.Opened, s.Phone = true, phoneName(r.UserAgent())
		link.Unlock()
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src 'self' blob:; img-src 'self' data: blob:; connect-src 'self'")
		w.Header().Set("Permissions-Policy", "camera=(self), microphone=(self), accelerometer=(self), gyroscope=(self)")
		io.WriteString(w, phoneHTML)
	})
	m.HandleFunc("POST /p/{code}/check", func(w http.ResponseWriter, r *http.Request) {
		s := session(r.PathValue("code"))
		if s == nil {
			http.Error(w, "expired", http.StatusNotFound)
			return
		}
		var c Check
		if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&c); err != nil || c.ID == "" || len(c.ID) > 40 {
			http.Error(w, "not understood", http.StatusBadRequest)
			return
		}
		clip := func(v string, n int) string {
			v = strings.TrimSpace(v)
			return strings.ToValidUTF8(v[:min(len(v), n)], "")
		}
		c.Label, c.Value, c.ID = clip(c.Label, 60), clip(c.Value, 400), clip(c.ID, 40)
		if c.Mark != "pass" && c.Mark != "check" && c.Mark != "fail" {
			c.Mark = ""
		}
		link.Lock()
		defer link.Unlock()
		if c.ID == "done" {
			s.Done = true
		} else {
			replaced := false
			for i := range s.Checks {
				if s.Checks[i].ID == c.ID {
					s.Checks[i], replaced = c, true
				}
			}
			if !replaced && len(s.Checks) < 40 {
				s.Checks = append(s.Checks, c)
			}
		}
		io.WriteString(w, "{}")
	})
	return m
}

// phoneName turns a browser's description into something staff recognise ("iPhone, iOS 18.2", "Android 15, SM-S911B").
func phoneName(ua string) string {
	switch {
	case strings.Contains(ua, "iPhone"):
		return "iPhone" + iosVersion(ua)
	case strings.Contains(ua, "iPad"), strings.Contains(ua, "Macintosh") && strings.Contains(ua, "Mobile"):
		return "iPad" + iosVersion(ua)
	case strings.Contains(ua, "Android"):
		i := strings.Index(ua, "Android")
		part := ua[i:]
		if j := strings.Index(part, ")"); j > 0 {
			part = part[:j]
		}
		return strings.ReplaceAll(part, ";", ",")
	}
	return "Phone"
}

func iosVersion(ua string) string {
	i := strings.Index(ua, " OS ")
	if i < 0 {
		return ""
	}
	v := ua[i+4:]
	if j := strings.Index(v, " "); j > 0 {
		v = v[:j]
	}
	return ", iOS " + strings.ReplaceAll(v, "_", ".")
}
