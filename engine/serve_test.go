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
	go main()
	time.Sleep(110 * time.Second)
}
