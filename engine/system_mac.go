//go:build !windows

package main

// The parts that need a Mac. They also build on Linux, so the tests can run there.

import (
	"context"
	"errors"
	"os/exec"
	"path/filepath"
	"syscall"
	"time"
)

func hidden(ctx context.Context, name string, args ...string) *exec.Cmd {
	return exec.CommandContext(ctx, name, args...)
}
func powershell(time.Duration, string, ...string) (string, error) { return "", exec.ErrNotFound }
func openBrowser(url string)                                      { exec.Command("open", url).Run() }

var volumes = "/Volumes" // where a Mac puts cards and drives

// removableDrives lists memory cards and cameras that show up as a drive. The Mac's own disk has no DCIM folder.
func removableDrives() []string {
	cards, _ := filepath.Glob(filepath.Join(volumes, "*", "DCIM"))
	for i, c := range cards {
		cards[i] = filepath.Dir(c)
	}
	return cards
}
func usbDevices() []string { return nil } // cameras by cable: Windows only

// Setting up on a shop computer is Windows only.
func startWithWindows(string) error     { return errors.New("only on Windows") }
func startCopy(string, ...string) error { return errors.New("only on Windows") }
func trayIcon(func())                   {}

// freeSpace is how many bytes can still be written to the drive holding path.
func freeSpace(path string) (uint64, error) {
	var s syscall.Statfs_t
	if err := syscall.Statfs(path, &s); err != nil {
		return 0, err
	}
	return s.Bavail * uint64(s.Bsize), nil
}
