//go:build !windows

package main

import (
	"context"
	_ "embed"
	"strings"
	"time"
)

//go:embed mac.sh
var macScript string

// readLaptop asks mac.sh, which also works by itself on Macs too old for this program.
func readLaptop() Device {
	ctx, stop := context.WithTimeout(context.Background(), 2*time.Minute)
	defer stop()
	out, err := hidden(ctx, "/bin/bash", "-c", macScript, "mac.sh", "lines").Output()
	d := Device{ID: "this", Kind: "laptop", Name: "This Mac", State: "error", Note: "This Mac wouldn't give its details. Press Check again."}
	if err != nil {
		return d
	}
	return macDevice(d, string(out))
}

// macDevice reads the script's lines: label, value and mark with tabs between. NAME and SPECS are special.
func macDevice(d Device, out string) Device {
	for _, line := range strings.Split(out, "\n") {
		f := strings.Split(line, "\t")
		switch {
		case len(f) < 2:
		case f[0] == "NAME":
			d.Name, d.State, d.Note = f[1], "ready", ""
		case f[0] == "SPECS":
			d.Specs = f[1]
		case len(f) == 3:
			d.add(f[0], f[1], f[2])
		}
	}
	return d
}
