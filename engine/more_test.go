package main

import (
	"bytes"
	"crypto/tls"
	"encoding/json"
	"image"
	"image/color"
	"image/jpeg"
	"net/http"
	"os"
	"strings"
	"testing"
	"time"
)

func photo(t *testing.T, w, h int, base uint8, marks func(*image.Gray)) []byte {
	img := image.NewGray(image.Rect(0, 0, w, h))
	for i := range img.Pix {
		img.Pix[i] = base
	}
	if marks != nil {
		marks(img)
	}
	var b bytes.Buffer
	if err := jpeg.Encode(&b, img, &jpeg.Options{Quality: 95}); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

func TestDeadPixels(t *testing.T) {
	clean := photo(t, 2000, 1500, 4, nil)
	r, err := deadPixels(clean)
	if err != nil || r.Spots != 0 || r.Rows[0].Mark != "pass" {
		t.Fatalf("clean: %+v %v", r, err)
	}
	bad := photo(t, 2000, 1500, 4, func(g *image.Gray) {
		for _, p := range [][2]int{{100, 100}, {101, 100}, {900, 700}, {1500, 1200}, {30, 1400}, {1990, 10}} {
			g.SetGray(p[0], p[1], color.Gray{255})
		}
	})
	r, err = deadPixels(bad)
	if err != nil || r.Spots != 5 || r.Rows[0].Mark != "fail" {
		t.Fatalf("five dots (two side by side count once): %+v %v", r, err)
	}
	if _, err := deadPixels(photo(t, 2000, 1500, 200, nil)); err == nil {
		t.Fatal("a bright photo should be refused")
	}
	if _, err := deadPixels([]byte("not a photo")); err == nil {
		t.Fatal("not a JPEG should be refused")
	}
}

func TestSensorDust(t *testing.T) {
	vignette := func(g *image.Gray) { // darker corners, as every lens gives: not dust
		w, h := g.Rect.Dx(), g.Rect.Dy()
		for y := 0; y < h; y++ {
			for x := 0; x < w; x++ {
				dx, dy := float64(x-w/2)/float64(w), float64(y-h/2)/float64(h)
				g.Pix[y*w+x] = uint8(225 - 120*(dx*dx+dy*dy))
			}
		}
	}
	r, err := sensorDust(photo(t, 2400, 1600, 0, vignette))
	if err != nil || r.Spots != 0 {
		t.Fatalf("vignetting isn't dust: %+v %v", r, err)
	}
	dusty := func(g *image.Gray) {
		vignette(g)
		for _, c := range [][2]int{{600, 400}, {1800, 1200}, {1200, 800}} {
			for y := -14; y <= 14; y++ {
				for x := -14; x <= 14; x++ {
					if x*x+y*y <= 196 {
						i := (c[1]+y)*g.Rect.Dx() + c[0] + x
						g.Pix[i] = uint8(float64(g.Pix[i]) * 0.8)
					}
				}
			}
		}
	}
	r, err = sensorDust(photo(t, 2400, 1600, 0, dusty))
	if err != nil || r.Spots != 3 {
		t.Fatalf("three dust spots: %+v %v", r, err)
	}
}

func TestDriveCheck(t *testing.T) {
	dir := t.TempDir()
	if err := startDriveCheck("Z", false, dir); err != nil {
		t.Fatal(err)
	}
	var c driveCheck
	for i := 0; i < 600; i++ {
		c = driveChecks()["Z"]
		if c.Phase != "writing" && c.Phase != "reading" {
			break
		}
		time.Sleep(100 * time.Millisecond)
	}
	if c.Phase != "done" || c.BadAt != 0 || c.Write <= 0 || c.Total != 1<<30 {
		t.Fatalf("check: %+v", c)
	}
	rows := driveCheckRows(c, 64e9)
	if rows[0].Label != "Real size" || rows[0].Mark != "" {
		t.Fatalf("rows: %+v", rows)
	}
	if left, _ := os.ReadDir(dir); len(left) != 0 {
		t.Fatal("the test files must be removed afterwards")
	}
	fake := driveCheckRows(driveCheck{Phase: "done", BadAt: 32e9, Full: true}, 2e12)
	if fake[0].Mark != "fail" || !strings.Contains(fake[0].Value, "FAKE") {
		t.Fatalf("fake: %+v", fake)
	}
}

func TestDriveRows(t *testing.T) {
	wear, errs := 85.0, 0.0
	d := driveDevice(driveInfo{Letter: "E", Disk: "SanDisk Ultra", Bus: "USB", Media: "SSD", Health: "Healthy", Size: 128e9, Free: 100e9, DiskSize: 128e9, Wear: &wear, ReadErrors: &errs, WriteErrors: &errs})
	got := map[string]Row{}
	for _, r := range d.Rows {
		got[r.Label] = r
	}
	if got["Health"].Mark != "pass" || got["Wear"].Mark != "fail" || got["Errors"].Mark != "pass" || !strings.Contains(got["Size"].Value, "SSD") {
		t.Fatalf("%+v", d.Rows)
	}
}

func TestHistoryAndSettings(t *testing.T) {
	t.Setenv("LOCALAPPDATA", t.TempDir())
	t.Setenv("HOME", os.Getenv("LOCALAPPDATA"))
	if _, err := saveTest(Saved{Name: "iPhone 13", Rows: nil}); err == nil {
		t.Fatal("an empty test shouldn't save")
	}
	a, _ := saveTest(Saved{Staff: "Sam", Kind: "phone", Name: "iPhone 13", Verdict: "Sell", Rows: []Row{{"Battery health", "88%", "pass"}}})
	saveTest(Saved{Staff: "Lee", Kind: "camera", Name: "Nikon D750", Verdict: "Sell", Rows: []Row{{"Shutter count", "12,000", "pass"}}})
	h := history(10)
	if len(h) != 2 || h[0].Name != "Nikon D750" || h[1].Staff != "Sam" {
		t.Fatalf("newest first: %+v", h)
	}
	if deleteTest(a.ID) != nil || len(history(10)) != 1 {
		t.Fatal("delete")
	}
	s, _ := saveSettings(Settings{Staff: []string{"Sam", " sam ", "", "Lee"}, Current: "Lee"})
	if len(s.Staff) != 2 || loadSettings().Current != "Lee" {
		t.Fatalf("settings: %+v", s)
	}
	s, _ = saveSettings(Settings{Staff: []string{"Sam"}, Current: "Lee"})
	if s.Current != "" {
		t.Fatal("a removed name can't be the current one")
	}
}

func TestPhoneLink(t *testing.T) {
	t.Setenv("LOCALAPPDATA", t.TempDir())
	if lanIP() == "" {
		findLAN = func() string { return "127.0.0.1" } // no network here: use this computer
		defer func() { findLAN = lanIP }()
	}
	s, err := newSession("apple:abc")
	if err != nil {
		t.Fatal(err)
	}
	c := &http.Client{Transport: &http.Transport{TLSClientConfig: &tls.Config{InsecureSkipVerify: true}}, Timeout: 5 * time.Second}
	r, err := c.Get(s.URL)
	if err != nil || r.StatusCode != 200 {
		t.Fatalf("page: %v %v", r, err)
	}
	r.Body.Close()
	if r, _ := c.Get(strings.Replace(s.URL, s.Code, "0000", 1)); r.StatusCode != 404 {
		t.Fatal("a wrong code must be refused")
	}
	post := func(body string) int {
		r, err := c.Post(s.URL+"/check", "application/json", strings.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		r.Body.Close()
		return r.StatusCode
	}
	post(`{"id":"touch","label":"Touchscreen","value":"Every area responds","mark":"pass"}`)
	post(`{"id":"touch","label":"Touchscreen","value":"3 of 48 areas didn't respond","mark":"fail"}`)
	post(`{"id":"mic","label":"Microphone","value":"Records clearly","mark":"evil"}`)
	if post(`nonsense`) != 400 {
		t.Fatal("nonsense must be refused")
	}
	post(`{"id":"done"}`)
	got := phoneTests()["apple:abc"]
	b, _ := json.Marshal(got)
	if len(got.Checks) != 2 || got.Checks[0].Mark != "fail" || got.Checks[1].Mark != "" || !got.Done || !got.Opened {
		t.Fatalf("%s", b)
	}
	// A new code for the same phone replaces the old one.
	s2, _ := newSession("apple:abc")
	if r, _ := c.Get(s.URL); r.StatusCode != 404 || s2.Code == s.Code {
		t.Fatal("the old code should stop working")
	}
}

func TestPhoneName(t *testing.T) {
	for ua, want := range map[string]string{
		"Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15":    "iPhone, iOS 18.2",
		"Mozilla/5.0 (Linux; Android 15; SM-S911B) AppleWebKit/537.36 Chrome/131 Mobile": "Android 15, SM-S911B",
		"Mozilla/5.0 (Windows NT 10.0; Win64; x64)":                                      "Phone",
	} {
		if got := phoneName(ua); got != want {
			t.Errorf("%q: got %q", ua, got)
		}
	}
}

func TestKinectModel(t *testing.T) {
	if kinectModel([]kinectPart{{Name: "Kinect V2 Video Sensor"}}) != "Kinect for Xbox One" || kinectModel([]kinectPart{{Name: "Kinect for Windows Camera"}}) != "Kinect for Xbox 360" || kinectModel(nil) != "" {
		t.Fatal("model")
	}
}

func TestPhoneStorage(t *testing.T) {
	same := func(b int64, want string) {
		if got := phoneStorage(b); got != want {
			t.Errorf("phoneStorage(%d) = %q, want %q", b, got, want)
		}
	}
	same(128_000_000_000, "128 GB")
	same(119_000_000_000, "128 GB")
	same(52_000_000_000, "64 GB")
	same(230692864*1024, "256 GB")
	same(500_000_000_000, "512 GB")
	same(900_000_000_000, "1 TB")
	same(1_900_000_000_000, "2 TB")
	same(0, "")
	// iPhone and Android must agree for the same real capacity.
	if phoneStorage(128_000_000_000) != androidStorage("x 112000000 1 1 1 /data") {
		t.Errorf("iPhone and Android disagree: %q vs %q", phoneStorage(128_000_000_000), androidStorage("x 112000000 1 1 1 /data"))
	}
}
