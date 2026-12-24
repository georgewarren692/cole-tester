package main

// The Windows laptop COLE Tester is running on: specs for the listing, and signs of wear. Macs are in laptop_mac.go.

import (
	"fmt"
	"regexp"
	"strings"
)

type laptopFacts struct {
	Computer *struct{ Maker, Model, Version, Serial string }
	CPU      string
	RAM      *struct {
		Bytes  float64
		Type   int
		Sticks int
	}
	Disks []struct {
		Name, Kind, Bus, Health string
		Bytes                   float64
	}
	Windows   *struct{ Name, Version, Build, Bits string }
	Activated *bool
	Graphics  []string
	Screens   [][]byte // the EDID of each screen that is part of the computer
	Battery   []struct{ Design, Full, Cycles float64 }
	Drivers   []string
	Crashes   *int
	PowerOffs *int
	Problems  []string
}

var cpuNoise = regexp.MustCompile(`\((R|TM|r|tm)\)|®|™|\bCPU\b|\s+with Radeon.*$|\s+w/ Radeon.*$|@.*$|\d+-Core Processor|\bProcessor\b|\d+th Gen `)
var ramTypes = map[int]string{20: "DDR", 21: "DDR2", 24: "DDR3", 26: "DDR4", 29: "LPDDR3", 30: "LPDDR4", 34: "DDR5", 35: "LPDDR5"}
var noName = regexp.MustCompile(`(?i)to be filled|default string|system (manufacturer|product|serial|version)|o\.e\.m|^none$|^n/a$|^0+$|^not `)

func tidyCPU(s string) string {
	return strings.Join(strings.Fields(cpuNoise.ReplaceAllString(s, " ")), " ")
}

func laptopDevice(d Device, f laptopFacts) Device {
	d.State, d.Note = "ready", ""
	real := func(s string) string {
		if s = strings.TrimSpace(s); noName.MatchString(s) {
			return ""
		}
		return s
	}
	var specs []string
	if c := f.Computer; c != nil {
		maker, model := real(c.Maker), real(c.Model)
		if strings.EqualFold(maker, "LENOVO") {
			maker = "Lenovo"
			if v := real(c.Version); v != "" { // Lenovo hides the name people know here
				model = v + " (" + model + ")"
			}
		}
		maker = regexp.MustCompile(`(?i)[ ,]+(inc|corp|corporation|computer inc|ltd|co)\b\.?.*$`).ReplaceAllString(maker, "")
		if strings.EqualFold(maker, "Hewlett-Packard") {
			maker = "HP"
		}
		if strings.HasPrefix(strings.ToLower(model), strings.ToLower(maker)) {
			maker = ""
		}
		if n := strings.TrimSpace(maker + " " + model); n != "" {
			d.Name = n
			specs = append(specs, n)
		}
	}
	d.add("Model", d.Name, "")
	cpu := tidyCPU(f.CPU)
	d.add("Processor", orUnknown(cpu), "")
	specs = append(specs, cpu)
	if r := f.RAM; r != nil && r.Bytes > 0 {
		gb := fmt.Sprintf("%.0f GB", r.Bytes/(1<<30))
		sticks := ""
		if r.Sticks > 1 {
			sticks = fmt.Sprintf(" (%d sticks)", r.Sticks)
		}
		d.add("RAM", strings.TrimSpace(gb+" "+ramTypes[r.Type])+sticks, "")
		specs = append(specs, gb+" RAM")
	} else {
		d.add("RAM", orUnknown(""), "")
	}
	for _, k := range f.Disks {
		kind := map[string]string{"SSD": "SSD", "HDD": "hard drive"}[k.Kind]
		if k.Bus == "NVMe" {
			kind = "NVMe SSD"
		}
		size := strings.TrimSpace(niceSize(int64(k.Bytes)) + " " + kind)
		d.add("Storage", size, "")
		specs = append(specs, size)
		switch k.Health {
		case "Healthy":
			d.add("Drive health", "Healthy ("+k.Name+")", "pass")
		case "Warning":
			d.add("Drive health", "Windows says this drive is starting to fail ("+k.Name+")", "fail")
		case "Unhealthy":
			d.add("Drive health", "Windows says this drive is failing ("+k.Name+")", "fail")
		default:
			d.add("Drive health", "Windows doesn't know ("+k.Name+")", "check")
		}
	}
	if len(f.Disks) == 0 {
		d.add("Storage", orUnknown(""), "")
	}
	if w := f.Windows; w != nil {
		name := strings.TrimSpace(strings.TrimPrefix(w.Name, "Microsoft "))
		d.add("Software", strings.Join(nonEmpty(name, w.Version, w.Bits), " ")+" (build "+w.Build+")", "")
		specs = append(specs, name)
	} else {
		d.add("Software", orUnknown(""), "")
	}
	if f.Activated != nil {
		if *f.Activated {
			d.add("Windows activated", "Yes", "pass")
		} else {
			d.add("Windows activated", "No", "check")
		}
	}
	if len(f.Graphics) > 0 {
		d.add("Graphics", tidyCPU(strings.Join(f.Graphics, ", ")), "")
	}
	for _, edid := range f.Screens {
		if size, dots := panelScreen(edid); size != "" || dots != "" {
			d.addScreen(size, dots)
			specs = append(specs, joinIf(size, " screen"))
			break
		}
	}
	for _, b := range f.Battery {
		if b.Design <= 0 || b.Full <= 0 {
			d.add("Battery", "The laptop doesn't say how worn it is", "check")
			continue
		}
		left := min(100, b.Full/b.Design*100)
		mark, words := "pass", ""
		if left < 80 {
			mark, words = "check", ". Worn"
		}
		if left < 50 {
			mark, words = "fail", ". Needs replacing"
		}
		d.add("Battery", fmt.Sprintf("Holds %.0f%% of what it did when new%s", left, words), mark)
		if b.Cycles > 0 {
			d.add("Charge cycles", fmt.Sprintf("%.0f", b.Cycles), "")
		}
	}
	if len(f.Battery) == 0 {
		d.add("Battery", "None found", "check")
	}
	if f.Drivers != nil {
		if len(f.Drivers) == 0 {
			d.add("Missing drivers", "None", "pass")
		} else {
			d.add("Missing drivers", fmt.Sprintf("%d: %s", len(f.Drivers), strings.Join(f.Drivers, ", ")), "check")
		}
	}
	if f.Crashes != nil {
		n := *f.Crashes
		mark := "pass"
		if n > 0 {
			mark = "check"
		}
		d.add("Blue screens, last 30 days", fmt.Sprint(n), mark)
	}
	if f.PowerOffs != nil {
		n := *f.PowerOffs
		mark := ""
		if n > 2 {
			mark = "check"
		}
		d.add("Lost power suddenly, last 30 days", fmt.Sprint(n), mark)
	}
	if f.Computer != nil {
		d.add("Serial number", real(f.Computer.Serial), "")
	}
	d.Specs = strings.Join(nonEmpty(specs...), ", ")
	return d
}

func orUnknown(s string) string {
	if s == "" {
		return "Couldn't be read"
	}
	return s
}
