package main

// Sending test details to COLE (George, 24 Dec 2026). This computer is linked once, with a 6-digit code from COLE's
// Settings; COLE then gives it a long key of its own, kept in cole.json. Every saved test with a SKU is sent, and
// one that can't be sent waits and is tried again every minute.
// IMEIs and serial numbers never leave this computer: forCOLE takes them out, and COLE refuses them as well.

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

// What a saved test's Cole says.
const (
	coleNoSKU   = "sku"     // waiting for a SKU
	coleWaiting = "waiting" // to be sent
	coleSent    = "sent"
	coleRefused = "refused" // COLE won't take it; ColeNote says why
)

type coleLink struct {
	Address string `json:"address"`
	Key     string `json:"key"`
}

var (
	coleMu     sync.Mutex
	coleTrying string // why the last try didn't get through ("" = fine)
	coleKick   = make(chan struct{}, 1)
	coleHTTP   = &http.Client{Timeout: 15 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error {
		return http.ErrUseLastResponse // never carry the key to another address
	}}
	skuShape   = regexp.MustCompile(`(?i)^(SC|WC)(\d{6})([a-z]\d*)?$`)
	idLabel    = regexp.MustCompile(`(?i)serial|imei|meid|\beid\b|udid|iccid|mac address`)
	longNumber = regexp.MustCompile(`\d(?:[ -]?\d){13,}`)
)

func coleFile() string { return filepath.Join(homeDir(), "cole.json") }

func loadCole() coleLink {
	coleMu.Lock()
	defer coleMu.Unlock()
	var c coleLink
	if b, err := os.ReadFile(coleFile()); err == nil {
		json.Unmarshal(b, &c)
	}
	return c
}

func saveCole(c coleLink) error {
	coleMu.Lock()
	defer coleMu.Unlock()
	os.MkdirAll(homeDir(), 0o700)
	b, _ := json.Marshal(c)
	return os.WriteFile(coleFile(), b, 0o600)
}

// cleanSKU: "wc 056651J" is WC056651j, as COLE writes it. "" stays "", anything else is an error.
func cleanSKU(s string) (string, error) {
	s = strings.Join(strings.Fields(s), "")
	if s == "" {
		return "", nil
	}
	m := skuShape.FindStringSubmatch(s)
	if m == nil {
		return "", errors.New("That isn't a SKU. It should look like WC056651 or WC056651j.")
	}
	return strings.ToUpper(m[1]) + m[2] + strings.ToLower(m[3]), nil
}

// coleHome is where COLE is, the same address its desktop app uses. COLE_ADDRESS changes it, for testing.
func coleHome() string {
	if a := os.Getenv("COLE_ADDRESS"); a != "" {
		return a
	}
	return "http://192.168.1.16:5000"
}

// coleAddress tidies an address: "192.168.1.5:5000/#x" is http://192.168.1.5:5000.
func coleAddress(s string) (string, error) {
	s = strings.TrimSpace(s)
	if !strings.Contains(s, "://") {
		s = "http://" + s
	}
	u, err := url.Parse(s)
	if err != nil || u.Host == "" || (u.Scheme != "http" && u.Scheme != "https") {
		return "", errors.New("That isn't an address. It should look like http://192.168.1.16:5000.")
	}
	return u.Scheme + "://" + u.Host, nil
}

// askCole sends one question. The status is 0 when COLE couldn't be reached.
func askCole(c coleLink, method, path string, body, out any) (int, error) {
	var send io.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		send = bytes.NewReader(b)
	}
	req, err := http.NewRequest(method, c.Address+path, send)
	if err != nil {
		return 0, err
	}
	req.Header.Set("Content-Type", "application/json")
	if c.Key != "" {
		req.Header.Set("X-Tester-Key", c.Key)
	}
	r, err := coleHTTP.Do(req)
	if err != nil {
		logf("COLE: %v", err)
		return 0, errors.New("Can't reach COLE. Check this computer is on the shop network or the VPN, and can open COLE.")
	}
	defer r.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if to := r.Header.Get("Location"); to != "" && r.StatusCode/100 == 3 {
		return r.StatusCode, errors.New("COLE has moved to " + to + ".")
	}
	if r.StatusCode != 200 {
		var e struct{ Error string }
		if json.Unmarshal(b, &e) == nil && e.Error != "" {
			return r.StatusCode, errors.New(e.Error)
		}
		if r.StatusCode == 404 {
			return r.StatusCode, errors.New("COLE is there but can't take tests yet. It needs version 3.5.0 or newer.")
		}
		return r.StatusCode, errors.New("COLE had a problem. It will be tried again.")
	}
	if json.Unmarshal(b, out) != nil {
		return 0, errors.New("Something answered at " + c.Address + ", but it isn't COLE.")
	}
	return 200, nil
}

func linkCole(address, code string) error {
	address, err := coleAddress(address)
	if err != nil {
		return err
	}
	name, _ := os.Hostname()
	var got struct{ Key string }
	if _, err := askCole(coleLink{Address: address}, "POST", "/tester/link", map[string]string{"code": code, "name": name}, &got); err != nil {
		return err
	}
	if got.Key == "" {
		return errors.New("Something answered at " + address + ", but it isn't COLE.")
	}
	if err := saveCole(coleLink{address, got.Key}); err != nil {
		return err
	}
	setTrying("")
	kickCole()
	return nil
}

func setTrying(s string) { coleMu.Lock(); coleTrying = s; coleMu.Unlock() }

// coleState is what the screens show. Never the key.
func coleState() map[string]any {
	c := loadCole()
	waiting := 0
	for _, s := range history(1 << 30) {
		if s.Cole == coleWaiting {
			waiting++
		}
	}
	coleMu.Lock()
	defer coleMu.Unlock()
	return map[string]any{"address": c.Address, "linked": c.Key != "", "waiting": waiting, "problem": coleTrying}
}

// checkCole is the Test connection button.
func checkCole() error {
	c := loadCole()
	if c.Key == "" {
		return errors.New("This computer isn't linked to COLE.")
	}
	_, err := askCole(c, "GET", "/tester/ping", nil, &struct{}{})
	if err != nil {
		setTrying(err.Error())
		return err
	}
	setTrying("")
	kickCole()
	return nil
}

// forCOLE is the test as COLE gets it: no IMEI, no serial number (nor either one inside a note), no staff name.
func forCOLE(s Saved) map[string]any {
	var ids []string
	for _, r := range s.Rows {
		if v := strings.TrimSpace(r.Value); idLabel.MatchString(r.Label) && len(v) >= 5 {
			ids = append(ids, regexp.QuoteMeta(v))
		}
	}
	var own *regexp.Regexp
	if len(ids) > 0 {
		own = regexp.MustCompile("(?i)" + strings.Join(ids, "|"))
	}
	clean := func(v string) string {
		if own != nil {
			v = own.ReplaceAllString(v, "[number removed]")
		}
		return longNumber.ReplaceAllString(v, "[number removed]")
	}
	rows := []Row{}
	for _, r := range s.Rows {
		if !idLabel.MatchString(r.Label) {
			rows = append(rows, Row{r.Label, clean(r.Value), r.Mark})
		}
	}
	return map[string]any{"id": s.ID, "sku": s.SKU, "when": s.When, "kind": s.Kind, "name": clean(s.Name), "verdict": s.Verdict, "notes": clean(s.Notes), "rows": rows}
}

func kickCole() {
	select {
	case coleKick <- struct{}{}:
	default:
	}
}

// sendWaiting sends everything that's waiting, oldest first, and stops at the first sign COLE can't be reached.
func sendWaiting() {
	c := loadCole()
	if c.Key == "" {
		return
	}
	list := history(1 << 30)
	for i := len(list) - 1; i >= 0; i-- {
		s := list[i]
		if s.Cole != coleWaiting {
			continue
		}
		var got struct{ SKU, Title string }
		status, err := askCole(c, "POST", "/tester/tests", forCOLE(s), &got)
		state, note := coleSent, got.Title
		if status == 400 {
			state, note = coleRefused, err.Error()
		} else if err != nil {
			setTrying(err.Error())
			return
		}
		setTrying("")
		// Only if it's still the copy that was sent: it may have been saved again, or given another SKU, meanwhile.
		if err := changeTest(s.ID, func(x *Saved) {
			if x.When.Equal(s.When) && x.SKU == s.SKU {
				x.Cole, x.ColeNote = state, note
			}
		}); err != nil {
			logf("COLE: couldn't mark %s as sent: %v", s.ID, err)
			return
		}
	}
}

func coleLoop() {
	for {
		sendWaiting()
		select {
		case <-coleKick:
		case <-time.After(time.Minute):
		}
	}
}

// setSKU adds or corrects the SKU of a saved test, and sends it.
func setSKU(id, sku string) (Saved, error) {
	sku, err := cleanSKU(sku)
	if err == nil && sku == "" {
		err = errors.New("Type or scan a SKU first.")
	}
	if err != nil {
		return Saved{}, err
	}
	var out Saved
	err = changeTest(id, func(s *Saved) { s.SKU, s.Cole, s.ColeNote = sku, coleWaiting, ""; out = *s })
	kickCole()
	return out, err
}

func addColeAPI(post func(string, func(*http.Request) (any, error)), get func(string, func(*http.Request) any)) {
	read := func(r *http.Request, v any) { json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(v) }
	get("/api/cole", func(*http.Request) any { return coleState() })
	post("/api/cole/link", func(r *http.Request) (any, error) {
		var in struct{ Code string }
		read(r, &in)
		if err := linkCole(coleHome(), in.Code); err != nil {
			return nil, err
		}
		return coleState(), nil
	})
	post("/api/cole/check", func(*http.Request) (any, error) {
		if err := checkCole(); err != nil {
			return nil, err
		}
		return coleState(), nil
	})
	post("/api/cole/unlink", func(*http.Request) (any, error) {
		setTrying("")
		err := saveCole(coleLink{Address: loadCole().Address})
		return coleState(), err
	})
	post("/api/history/sku", func(r *http.Request) (any, error) {
		var in struct{ ID, SKU string }
		read(r, &in)
		return setSKU(in.ID, in.SKU)
	})
	get("/api/history/one", func(r *http.Request) any {
		for _, s := range history(1 << 30) {
			if s.ID == r.URL.Query().Get("id") {
				return s
			}
		}
		return nil
	})
}
