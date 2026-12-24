//go:build !windows

package main

import "errors"

// Reading PS3 controllers directly is Windows only. Variables, so the tests can pretend to have one.
var ps3Supported = false
var ps3Find = func() (here, ready bool) { return false, false }
var ps3Open = func() (ps3Line, error) { return nil, errors.New("only on Windows") }

func ps3AskSetup(bool) error { return errors.New("only on Windows") }
func ps3Setup(string) int    { return 1 }
