package main

// Screen size and resolution (George, 24 Dec 2026). iPhones and iPads don't give their size, so it's Apple's
// published figure for the model. Android gives its pixels and how close together they are. A laptop's own panel
// carries both in its EDID (the panel's built-in data sheet).

import (
	"fmt"
	"math"
	"regexp"
	"strconv"
	"strings"
)

// Apple's figures, by the name in apple_models.json. The first line that matches is used.
var appleScreens = []struct {
	name       *regexp.Regexp
	size, dots string
}{}

func init() {
	for _, l := range strings.Split(strings.TrimSpace(`
^iPhone (2G|3G|3Gs)$|^iPod Touch \([123]|3.5|320 x 480
^iPhone 4|^iPod Touch \(4|3.5|640 x 960
^iPhone 5|^iPhone SE \(1st|^iPod Touch|4|640 x 1136
^iPhone (6|6s|7|8)$|^iPhone SE|4.7|750 x 1334
^iPhone (6|6s|7|8) Plus|5.5|1080 x 1920
^iPhone (X|XS|11 Pro)( \(|$)|5.8|1125 x 2436
^iPhone (XS|11 Pro) Max|6.5|1242 x 2688
^iPhone (XR|11)$|6.1|828 x 1792
^iPhone 1[23] mini|5.4|1080 x 2340
^iPhone (12|13|14|12 Pro|13 Pro|16e|17e)$|6.1|1170 x 2532
^iPhone (12|13) Pro Max|^iPhone 14 Plus|6.7|1284 x 2778
^iPhone (14 Pro|15|15 Pro|16)$|6.1|1179 x 2556
^iPhone (14|15) Pro Max|^iPhone 1[56] Plus|6.7|1290 x 2796
^iPhone (16 Pro|17|17 Pro|18 Pro)$|6.3|1206 x 2622
^iPhone 1[678] Pro Max|6.9|1320 x 2868
^iPhone Air|6.5|1260 x 2736
^iPhone Duo|7.6 inches open, 5.4 inches closed|1878 x 2670 open, 1398 x 2034 closed
^iPad( 2.*)?$|9.7|768 x 1024
^iPad mini$|7.9|768 x 1024
^iPad mini [234]|^iPad mini \(5|7.9|1536 x 2048
^iPad mini|8.3|1488 x 2266
^iPad \([3456]|^iPad Air( 2| \(China\))?$|^iPad Pro 9.7|9.7|1536 x 2048
^iPad \([789]|10.2|1620 x 2160
^iPad \((10|A16)|^iPad Air \([45]|10.9|1640 x 2360
^iPad Air \(3|^iPad Pro 10.5|10.5|1668 x 2224
^iPad Air 11|11|1640 x 2360
^iPad Air 13|13|2048 x 2732
^iPad Pro 12.9|12.9|2048 x 2732
^iPad Pro 11-inch \(M|11|1668 x 2420
^iPad Pro 11|11|1668 x 2388
^iPad Pro 13|13|2064 x 2752`), "\n") {
		f := strings.Split(l, "|")
		n := len(f)
		size := f[n-2]
		if !strings.Contains(size, "inches") {
			size += " inches"
		}
		appleScreens = append(appleScreens, struct {
			name       *regexp.Regexp
			size, dots string
		}{regexp.MustCompile(strings.Join(f[:n-2], "|")), size, f[n-1]})
	}
}

func appleScreen(name string) (size, dots string) {
	for _, s := range appleScreens {
		if s.name.MatchString(name) {
			return s.size, s.dots
		}
	}
	return "", ""
}

var (
	wmSize  = regexp.MustCompile(`Physical size: (\d+)x(\d+)`)
	display = regexp.MustCompile(`DisplayDeviceInfo\{.*?(\d{3,4}) x (\d{3,4}).*?density (\d+), ([\d.]+) x ([\d.]+) dpi.*`)
)

// androidScreen reads "wm size" and "dumpsys display". A folding phone has two screens of its own: the biggest counts.
// Some phones only repeat their density instead of the real dots per inch, and then the size is left out.
func androidScreen(wm, dump string) (size, dots string) {
	num := func(s string) float64 { f, _ := strconv.ParseFloat(s, 64); return f }
	var best, inches float64
	for _, m := range display.FindAllStringSubmatch(dump, -1) {
		if strings.Contains(m[0], "type ") && !strings.Contains(m[0], "type INTERNAL") && !strings.Contains(m[0], "type BUILT_IN") {
			continue
		}
		w, h, x, y := num(m[1]), num(m[2]), num(m[4]), num(m[5])
		if x <= 0 || y <= 0 || w*h <= best {
			continue
		}
		best, inches, dots = w*h, math.Hypot(w/x, h/y), m[1]+" x "+m[2]
		if x == num(m[3]) && y == x {
			inches = 0
		}
	}
	// The full resolution, even when the phone is set to use fewer dots to save battery.
	if m := wmSize.FindStringSubmatch(wm); m != nil && num(m[1])*num(m[2]) >= best {
		dots = m[1] + " x " + m[2]
	}
	if inches >= 2 && inches <= 20 {
		size = fmt.Sprintf("About %.1f inches", inches)
	}
	return size, dots
}

// Sizes laptops and all-in-ones are sold as.
var panelSizes = []float64{10.1, 11.6, 12, 12.3, 12.5, 13, 13.3, 13.4, 13.5, 13.8, 14, 14.4, 14.5, 15, 15.4, 15.6, 16, 16.1, 17, 17.3, 18, 18.4, 21.5, 23, 23.8, 24, 27, 31.5}

// panelScreen reads a panel's EDID: its own resolution, whatever Windows is set to, and its width and height in mm.
func panelScreen(b []byte) (size, dots string) {
	if len(b) < 128 || b[0] != 0 || b[1] != 0xFF || b[54] == 0 && b[55] == 0 {
		return "", ""
	}
	t := b[54:72]
	w, h := int(t[2])|int(t[4]&0xF0)<<4, int(t[5])|int(t[7]&0xF0)<<4
	mmW, mmH := float64(int(t[12])|int(t[14]&0xF0)<<4), float64(int(t[13])|int(t[14]&0x0F)<<8)
	if mmW == 0 || mmH == 0 { // only the rounded size in cm
		mmW, mmH = float64(b[21])*10, float64(b[22])*10
	}
	if w > 0 && h > 0 {
		dots = fmt.Sprintf("%d x %d", w, h)
	}
	inches := math.Hypot(mmW, mmH) / 25.4
	if inches < 7 || inches > 50 {
		return "", dots
	}
	near := inches
	for _, s := range panelSizes {
		if d := math.Abs(s - inches); d < 0.13 && (near == inches || d < math.Abs(near-inches)) {
			near = s
		}
	}
	return strings.TrimSuffix(fmt.Sprintf("%.1f", near), ".0") + " inches", dots
}

func (d *Device) addScreen(size, dots string) {
	d.add("Screen size", size, "")
	d.add("Resolution", dots, "")
}
