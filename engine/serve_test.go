//go:build !windows

package main

import (
	"crypto/rand"
	"crypto/rsa"
	"os"
	"testing"
	"time"
)

// TestServe runs the engine for a while with a pretend iPhone, to try the screens by hand:
// SERVE=<folder of pretend cards> go test -run TestServe   (port 5077, token "dev")
func TestServe(t *testing.T) {
	if volumes = os.Getenv("SERVE"); volumes == "" {
		t.Skip()
	}
	key, _ := rsa.GenerateKey(rand.Reader, 2048)
	(&fakePhone{key: key}).listen(t)
	r, _, _ := os.Pipe() // never closed, as the app keeps it open
	os.Stdin = r
	os.Args = []string{"engine", "-port", "5077"}
	token, version = "dev", "1.0.0-test"
	// A pretend USB stick, kept in a temporary folder, and the phone page on this computer when there's no network.
	stick := t.TempDir()
	listDrives = func() ([]driveInfo, error) {
		wear, hrs, zero := 12.0, 340.0, 0.0
		return []driveInfo{{Letter: "E", Disk: "SanDisk Ultra Fit", Bus: "USB", Media: "SSD", Health: "Healthy", Size: 64e9, Free: 60e9, DiskSize: 64e9, Wear: &wear, Hours: &hrs, ReadErrors: &zero, WriteErrors: &zero}}, nil
	}
	listKinect = func() ([]kinectPart, error) {
		return []kinectPart{{Name: "Kinect V2 Video Sensor", Status: "OK", Class: "Camera"}, {Name: "WDF KinectSensor Interface 0", Status: "OK", Class: "KinectSensor"},
			{Name: "Xbox NUI Sensor", Status: "Error", Problem: "CM_PROB_FAILED_START", Class: "USB"}, {Name: "Microphone Array (Xbox NUI Sensor)", Status: "OK", Class: "AudioEndpoint"}}, nil
	}
	driveRoot = func(string) (string, error) { return stick, nil }
	if lanIP() == "" {
		findLAN = func() string { return "127.0.0.1" }
	}
	os.Setenv("LOCALAPPDATA", t.TempDir())
	go main()
	time.Sleep(160 * time.Second)
}
