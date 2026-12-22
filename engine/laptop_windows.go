package main

import (
	_ "embed"
	"encoding/json"
	"strings"
	"time"
)

//go:embed laptop.ps1
var laptopScript string

func readLaptop() Device {
	d := Device{ID: "this", Kind: "laptop", Name: "This computer", State: "error"}
	out, err := powershell(2*time.Minute, laptopScript)
	var f laptopFacts
	if err == nil {
		err = json.Unmarshal([]byte(strings.TrimSpace(out)), &f)
	}
	if err != nil {
		logf("laptop script: %v %s", err, out)
		d.Note = "Windows wouldn't give its details. Press Check again."
		return d
	}
	for _, p := range f.Problems {
		logf("laptop: %s", p)
	}
	return laptopDevice(d, f)
}
