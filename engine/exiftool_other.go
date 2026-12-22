//go:build !windows

package main

import (
	_ "embed"
	"path/filepath"
)

// Macs come with Perl, which is all ExifTool needs.
//
//go:embed exiftool-mac.zip
var exiftoolZip []byte

func exiftoolCommand(dir string) []string {
	return []string{"/usr/bin/perl", filepath.Join(dir, "exiftool")}
}
