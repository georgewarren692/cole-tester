package main

import (
	_ "embed"
	"path/filepath"
)

//go:embed exiftool-windows.zip
var exiftoolZip []byte

func exiftoolCommand(dir string) []string { return []string{filepath.Join(dir, "exiftool.exe")} }
