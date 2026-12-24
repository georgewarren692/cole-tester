package main

import (
	"strings"
	"testing"
)

func TestAppleScreens(t *testing.T) {
	for id, name := range appleModels {
		if size, dots := appleScreen(name); size == "" || dots == "" {
			if !strings.HasPrefix(id, "iPhone99") {
				t.Errorf("no screen for %s (%s)", name, id)
			}
		}
	}
	for name, want := range map[string]string{
		"iPhone 13": "6.1 inches 1170 x 2532", "iPhone 13 Pro Max": "6.7 inches 1284 x 2778", "iPhone SE (1st gen)": "4 inches 640 x 1136", "iPhone SE (3rd gen)": "4.7 inches 750 x 1334",
		"iPhone XS Max (China)": "6.5 inches 1242 x 2688", "iPhone 14": "6.1 inches 1170 x 2532", "iPhone 14 Pro": "6.1 inches 1179 x 2556", "iPhone 16 Plus": "6.7 inches 1290 x 2796",
		"iPhone 18 Pro Max": "6.9 inches 1320 x 2868", "iPad": "9.7 inches 768 x 1024", "iPad (9th gen, WiFi)": "10.2 inches 1620 x 2160", "iPad mini (6th gen, WiFi)": "8.3 inches 1488 x 2266",
		"iPad Pro 11-inch (4th gen, WiFi)": "11 inches 1668 x 2388", "iPad Pro 11-inch (M4, WiFi)": "11 inches 1668 x 2420", "iPad Air (4th gen, WiFi)": "10.9 inches 1640 x 2360", "iPad (3rd gen, WiFi)": "9.7 inches 1536 x 2048",
	} {
		if size, dots := appleScreen(name); size+" "+dots != want {
			t.Errorf("%s: %s %s", name, size, dots)
		}
	}
}

func TestAndroidScreen(t *testing.T) {
	line := `  DisplayDeviceInfo{"Built-in Screen": uniqueId="local:1", 1080 x 2340, modeId 1, defaultModeId 1, density 420, 425.0 x 425.0 dpi, touch INTERNAL, rotation 0, type INTERNAL, state ON}`
	if s, d := androidScreen("Physical size: 1440x3120\nOverride size: 1080x2340", line); s != "About 6.1 inches" || d != "1440 x 3120" {
		t.Error(s, d)
	}
	if s, d := androidScreen("Physical size: 1080x2340", strings.ReplaceAll(line, "425.0", "420.0")); s != "" || d != "1080 x 2340" {
		t.Error("a repeated density isn't a size: ", s, d)
	}
	tv := strings.ReplaceAll(strings.ReplaceAll(line, "1080 x 2340", "3840 x 2160"), "type INTERNAL", "type EXTERNAL")
	if _, d := androidScreen("", line+"\n"+tv); d != "1080 x 2340" {
		t.Error("a TV isn't the phone's screen: ", d)
	}
	if s, d := androidScreen("", ""); s+d != "" {
		t.Error(s, d)
	}
}

func TestPanel(t *testing.T) {
	b := make([]byte, 128)
	copy(b, []byte{0, 255, 255, 255, 255, 255, 255, 0})
	// 1920 x 1080, 344 x 194 mm
	copy(b[54:], []byte{0x3A, 0x38, 0x80, 0x18, 0x71, 0x38, 0x2D, 0x40, 0x58, 0x2C, 0x45, 0x00, 0x58, 0xC2, 0x10, 0, 0, 0x18})
	if s, d := panelScreen(b); s != "15.6 inches" || d != "1920 x 1080" {
		t.Error(s, d)
	}
	if s, d := panelScreen(b[:40]); s+d != "" {
		t.Error(s, d)
	}
}
