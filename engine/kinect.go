package main

// Kinect: which of its parts Windows can see, and whether each is working. A Kinect plugs into a PC through
// Microsoft's Kinect adapter for Windows (power and USB). The camera and microphones are then tested on screen.

import (
	_ "embed"
	"encoding/json"
	"strings"
	"sync"
	"time"
)

//go:embed kinect.ps1
var kinectScript string

type kinectPart struct {
	Name    string `json:"name"`
	Status  string `json:"status"`
	Problem string `json:"problem"`
	Class   string `json:"cls"`
	ID      string `json:"id"`
}

var listKinect = func() ([]kinectPart, error) {
	out, err := powershell(30*time.Second, kinectScript)
	if err != nil {
		return nil, err
	}
	var p []kinectPart
	if err := json.Unmarshal([]byte(strings.TrimSpace(out)), &p); err != nil {
		return nil, err
	}
	return p, nil
}

// kinectModel works out which Kinect it is from its parts: the Xbox One one (v2) or the Xbox 360 one (v1).
func kinectModel(parts []kinectPart) string {
	for _, p := range parts {
		if strings.Contains(p.Name, "V2") || strings.Contains(p.Name, "WDF KinectSensor") || strings.Contains(p.ID, "PID_02C4") || strings.Contains(p.ID, "PID_02D8") {
			return "Kinect for Xbox One"
		}
	}
	if len(parts) > 0 {
		return "Kinect for Xbox 360"
	}
	return ""
}

var kinectCache struct {
	sync.Mutex
	parts   []kinectPart
	err     string
	at      time.Time
	working bool
}

func kinect() map[string]any {
	kinectCache.Lock()
	defer kinectCache.Unlock()
	if !kinectCache.working && time.Since(kinectCache.at) > 3*time.Second {
		kinectCache.working = true
		go func() {
			p, err := listKinect()
			kinectCache.Lock()
			kinectCache.parts, kinectCache.err, kinectCache.at, kinectCache.working = p, "", time.Now(), false
			if err != nil {
				kinectCache.err = "Couldn't ask Windows: " + err.Error()
			}
			kinectCache.Unlock()
		}()
	}
	parts := kinectCache.parts
	if parts == nil {
		parts = []kinectPart{}
	}
	return map[string]any{"parts": parts, "model": kinectModel(parts), "error": kinectCache.err, "checked": !kinectCache.at.IsZero()}
}
