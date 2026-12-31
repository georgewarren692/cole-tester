package main

// E-readers (George, 31 Dec 2026). A Kobo, or a Kindle from before 2024, shows up as a drive when it's plugged in, with
// a small file saying what it is. Newer Kindles don't show up as a drive, so they're done by hand.
// SAFETY: only those two files are read. Nothing is written, and nobody's books or account are looked at.

import (
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
)

// koboNames is what each model number in a Kobo's version file is sold as. They match ui/src/checklists.js.
var koboNames = map[string]string{
	"310": "Kobo Touch", "320": "Kobo Touch", "330": "Kobo Glo", "340": "Kobo Mini", "350": "Kobo Aura HD", "360": "Kobo Aura", "370": "Kobo Aura H2O",
	"371": "Kobo Glo HD", "372": "Kobo Touch 2.0", "373": "Kobo Aura ONE", "381": "Kobo Aura ONE", "374": "Kobo Aura H2O Edition 2", "378": "Kobo Aura H2O Edition 2",
	"375": "Kobo Aura Edition 2", "379": "Kobo Aura Edition 2", "376": "Kobo Clara HD", "377": "Kobo Forma", "380": "Kobo Forma", "382": "Kobo Nia", "383": "Kobo Sage",
	"384": "Kobo Libra H2O", "386": "Kobo Clara 2E", "387": "Kobo Elipsa", "388": "Kobo Libra 2", "389": "Kobo Elipsa 2E", "390": "Kobo Libra Colour",
	"391": "Kobo Clara BW", "395": "Kobo Clara BW", "393": "Kobo Clara Colour",
}

// readEreader finds the e-reader that's plugged in.
func readEreader() (Device, error) {
	list, err := listDrives()
	if err != nil {
		return Device{}, fmt.Errorf("Couldn't list the drives: %w", err)
	}
	for _, d := range list {
		if dev, ok := ereaderAt(driveFolder(d.Letter), d.Size); ok {
			return dev, nil
		}
	}
	return Device{}, errors.New("No e-reader found. Unlock it, plug it in, and tap Connect if it asks. Kindles from 2024 on, and most other makes, have to be done by hand.")
}

// driveFolder is where a drive's files are. Tests point it at a folder of their own.
var driveFolder = func(letter string) string { return letter + `:\` }

// ereaderAt reads one drive. False if it isn't an e-reader.
func ereaderAt(root string, size float64) (Device, bool) {
	d := Device{ID: "ereader", Kind: "kindle", State: "ready"}
	// Kobo: serial, kernel, software, kernel, kernel, model number.
	if f := strings.Split(firstLine(filepath.Join(root, ".kobo", "version")), ","); len(f) >= 6 {
		id := strings.TrimSpace(f[len(f)-1])
		id = id[max(0, len(id)-3):]
		if d.Name = koboNames[id]; d.Name == "" {
			d.Name = "Kobo"
		}
		d.add("Model", d.Name, "")
		d.add("Storage", ereaderStorage(size), "")
		d.add("Software", "Kobo software "+strings.TrimSpace(f[2]), "")
		d.add("Serial number", strings.TrimSpace(f[0]), "")
		return d, true
	}
	// Kindle: "Kindle 5.16.2.1.1 (4095470016)". It doesn't say which Kindle.
	if f := strings.Fields(firstLine(filepath.Join(root, "system", "version.txt"))); len(f) >= 2 && f[0] == "Kindle" {
		d.Name = "Kindle"
		d.add("Storage", ereaderStorage(size), "")
		d.add("Software", "Kindle software "+f[1], "")
		return d, true
	}
	return d, false
}

// firstLine is the first line of a small text file, or "".
func firstLine(path string) string {
	f, err := os.Open(path)
	if err != nil {
		return ""
	}
	defer f.Close()
	b, _ := io.ReadAll(io.LimitReader(f, 4096))
	line, _, _ := strings.Cut(string(b), "\n")
	return strings.TrimSpace(line)
}

// ereaderStorage is the size on the box: the drive is always a little smaller, so it rounds up.
func ereaderStorage(b float64) string {
	for _, gb := range []float64{2, 4, 8, 16, 32, 64} {
		if b > 0 && b/1e9 <= gb {
			return fmt.Sprintf("%.0f GB", gb)
		}
	}
	return ""
}
