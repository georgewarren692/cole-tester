package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestSKU(t *testing.T) {
	for in, want := range map[string]string{"": "", "wc 056651J": "WC056651j", "SC016096": "SC016096"} {
		if got, err := cleanSKU(in); got != want || err != nil {
			t.Errorf("%q: %q %v", in, got, err)
		}
	}
	for _, bad := range []string{"hello", "WC12", "XX056651"} {
		if _, err := cleanSKU(bad); err == nil {
			t.Errorf("%q should be refused", bad)
		}
	}
	if a, err := coleAddress(" 192.168.1.5:5000/#review "); a != "http://192.168.1.5:5000" || err != nil {
		t.Error(a, err)
	}
}

func TestSendToCOLE(t *testing.T) {
	t.Setenv("LOCALAPPDATA", t.TempDir())
	t.Setenv("HOME", t.TempDir())
	status, sent := 200, []string{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/tester/link" {
			io.WriteString(w, `{"key":"k123"}`)
			return
		}
		if r.Header.Get("X-Tester-Key") != "k123" {
			t.Error("sent without the key")
		}
		b, _ := io.ReadAll(r.Body)
		sent = append(sent, string(b))
		w.WriteHeader(status)
		io.WriteString(w, `{"title":"iPhone 13 128GB","error":"No."}`)
	}))
	defer srv.Close()

	rows := []Row{{"Storage", "128 GB", ""}, {"Serial number", "F2LXK1ABCD", ""}, {"IMEI", "351234567890123", ""}, {"Name", "box says f2lxk1abcd", ""}}
	a, _ := saveTest(Saved{Name: "iPhone 13", Staff: "Sam", Kind: "phone", Notes: "imei 35 123456 789012 3", Rows: rows})
	if a.Cole != coleNoSKU {
		t.Fatal("it should wait for a SKU: ", a.Cole)
	}
	if err := linkCole(srv.URL, "123456"); err != nil {
		t.Fatal(err)
	}
	sendWaiting()
	if len(sent) != 0 {
		t.Fatal("no SKU, nothing sent")
	}
	if _, err := setSKU(a.ID, "nope"); err == nil {
		t.Fatal("bad SKU")
	}
	setSKU(a.ID, "wc056651")
	status = 500
	sendWaiting()
	if history(1)[0].Cole != coleWaiting || coleState()["problem"] == "" || coleState()["waiting"] != 1 {
		t.Fatal("it should wait when COLE has a problem", coleState())
	}
	status = 200
	sendWaiting()
	h := history(1)[0]
	if h.Cole != coleSent || h.ColeNote != "iPhone 13 128GB" || coleState()["problem"] != "" {
		t.Fatalf("%+v", h)
	}
	body := sent[len(sent)-1]
	for _, secret := range []string{"F2LXK1ABCD", "f2lxk1abcd", "351234567890123", "35 123456", "Sam", "IMEI"} {
		if strings.Contains(body, secret) {
			t.Errorf("%s was sent: %s", secret, body)
		}
	}
	if len(h.Rows) != 4 {
		t.Error("the copy here must stay whole")
	}
	sendWaiting()
	if len(sent) != 2 {
		t.Error("sent twice")
	}
	// Saved again: same entry, sent again; the SKU can be corrected but not taken away.
	h.Notes, h.SKU = "charger", ""
	saveTest(h)
	if n := history(9); len(n) != 1 || n[0].SKU != "WC056651" || n[0].Cole != coleWaiting {
		t.Fatalf("%+v", n)
	}
	status = 400
	sendWaiting()
	if h = history(1)[0]; h.Cole != coleRefused || h.ColeNote != "No." {
		t.Fatalf("%+v", h)
	}
	b, _ := json.Marshal(coleState())
	if strings.Contains(string(b), "k123") {
		t.Error("the screens must never get the key")
	}
}
