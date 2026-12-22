//go:build !windows

package main

import "testing"

func TestMac(t *testing.T) {
	d := macDevice(Device{}, "NAME\tMacBook Air (M1, 2020)\nSPECS\tMacBook Air, 8 GB RAM\nRAM\t8 GB\t\nBattery\tNormal\tpass\n")
	want(t, d, "RAM", "|8 GB", "Battery", "pass|Normal")
	if d.Name != "MacBook Air (M1, 2020)" || d.Specs != "MacBook Air, 8 GB RAM" || d.State != "ready" {
		t.Errorf("%+v", d)
	}
	if macDevice(Device{State: "error"}, "").State != "error" {
		t.Error("no answer should stay an error")
	}
}
