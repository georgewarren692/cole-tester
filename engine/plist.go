package main

// Property lists: the format iPhones talk in. Just enough of the XML kind to ask and to read answers.

import (
	"bytes"
	"encoding/base64"
	"encoding/xml"
	"fmt"
	"sort"
	"strconv"
	"strings"
)

type dict = map[string]any

// writePlist turns a dict into an XML property list.
func writePlist(v any) []byte {
	var b bytes.Buffer
	b.WriteString(`<?xml version="1.0" encoding="UTF-8"?>` + "\n" +
		`<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">` + "\n" + `<plist version="1.0">`)
	writeValue(&b, v)
	b.WriteString("</plist>\n")
	return b.Bytes()
}

func writeValue(b *bytes.Buffer, v any) {
	switch x := v.(type) {
	case dict:
		keys := make([]string, 0, len(x))
		for k := range x {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		b.WriteString("<dict>")
		for _, k := range keys {
			b.WriteString("<key>")
			xml.EscapeText(b, []byte(k))
			b.WriteString("</key>")
			writeValue(b, x[k])
		}
		b.WriteString("</dict>")
	case string:
		b.WriteString("<string>")
		xml.EscapeText(b, []byte(x))
		b.WriteString("</string>")
	case []byte:
		b.WriteString("<data>" + base64.StdEncoding.EncodeToString(x) + "</data>")
	case bool:
		fmt.Fprintf(b, "<%t/>", x)
	case int:
		fmt.Fprintf(b, "<integer>%d</integer>", x)
	case int64:
		fmt.Fprintf(b, "<integer>%d</integer>", x)
	}
}

// readPlist reads an XML property list into dicts, slices, strings, int64s, float64s, bools and bytes.
func readPlist(data []byte) (any, error) {
	d := xml.NewDecoder(bytes.NewReader(data))
	d.Strict = false
	for {
		t, err := d.Token()
		if err != nil {
			return nil, err
		}
		if s, ok := t.(xml.StartElement); ok && s.Name.Local != "plist" {
			return readValue(d, s)
		}
	}
}

func readText(d *xml.Decoder) (string, error) {
	var b strings.Builder
	for {
		t, err := d.Token()
		if err != nil {
			return "", err
		}
		switch x := t.(type) {
		case xml.CharData:
			b.Write(x)
		case xml.EndElement:
			return b.String(), nil
		}
	}
}

func readValue(d *xml.Decoder, s xml.StartElement) (any, error) {
	switch s.Name.Local {
	case "dict", "array":
		out, list, key := dict{}, []any{}, ""
		for {
			t, err := d.Token()
			if err != nil {
				return nil, err
			}
			switch x := t.(type) {
			case xml.EndElement:
				if s.Name.Local == "array" {
					return list, nil
				}
				return out, nil
			case xml.StartElement:
				if s.Name.Local == "dict" && x.Name.Local == "key" {
					if key, err = readText(d); err != nil {
						return nil, err
					}
					continue
				}
				v, err := readValue(d, x)
				if err != nil {
					return nil, err
				}
				if s.Name.Local == "array" {
					list = append(list, v)
				} else {
					out[key] = v
				}
			}
		}
	}
	text, err := readText(d)
	if err != nil {
		return nil, err
	}
	switch s.Name.Local {
	case "true", "false":
		return s.Name.Local == "true", nil
	case "integer":
		n, err := strconv.ParseInt(strings.TrimSpace(text), 0, 64)
		if err != nil { // a huge unsigned number: nothing COLE Tester reads is that big
			return int64(0), nil
		}
		return n, nil
	case "real":
		f, _ := strconv.ParseFloat(strings.TrimSpace(text), 64)
		return f, nil
	case "data":
		return base64.StdEncoding.DecodeString(strings.Join(strings.Fields(text), ""))
	}
	return text, nil
}

func str(d dict, k string) string { s, _ := d[k].(string); return s }
func num(d dict, k string) int64 {
	switch n := d[k].(type) {
	case int64:
		return n
	case float64:
		return int64(n)
	}
	return 0
}
