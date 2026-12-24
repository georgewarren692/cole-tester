package main

import (
	"os"
	"strings"
	"syscall"
	"testing"
	"unsafe"
)

// The sizes Windows checks for.
func TestSetupSizes(t *testing.T) {
	for name, s := range map[string][2]uintptr{"devInfo": {unsafe.Sizeof(devInfo{}), 32}, "installParams": {unsafe.Sizeof(installParams{}), 584},
		"driverInfo": {unsafe.Sizeof(driverInfo{}), 1568}, "shellExecute": {unsafe.Sizeof(shellExecute{}), 112}} {
		if s[0] != s[1] {
			t.Errorf("%s is %d, not %d", name, s[0], s[1])
		}
	}
}

// The real thing on a made-up device. Only when asked for, on a throwaway Windows computer with an administrator.
func TestUseWinUSB(t *testing.T) {
	if os.Getenv("COLE_TESTER_DRIVER_TEST") == "" {
		t.Skip("changes this computer's devices")
	}
	hid := syscall.GUID{Data1: 0x745a17a0, Data2: 0x74d3, Data3: 0x11d0, Data4: [8]byte{0xb6, 0xfe, 0, 0xa0, 0xc9, 0x0f, 0x57, 0xda}}
	set, _, _ := setupapi.NewProc("SetupDiCreateDeviceInfoList").Call(uintptr(unsafe.Pointer(&hid)), 0)
	var d devInfo
	d.size = uint32(unsafe.Sizeof(d))
	dev := uintptr(unsafe.Pointer(&d))
	must := func(what string, r uintptr, err error) {
		if r == 0 {
			t.Fatalf("%s: %v", what, err)
		}
	}
	r, _, err := setupapi.NewProc("SetupDiCreateDeviceInfoW").Call(set, uintptr(unsafe.Pointer(utf16("COLETEST"))), uintptr(unsafe.Pointer(&hid)), 0, 0, 1, dev)
	must("create", r, err)
	hw := append(syscall.StringToUTF16(`ROOT\COLETEST`), 0)
	r, _, err = setupapi.NewProc("SetupDiSetDeviceRegistryPropertyW").Call(set, dev, 1, uintptr(unsafe.Pointer(&hw[0])), uintptr(len(hw)*2))
	must("hardware ID", r, err)
	r, _, err = setupapi.NewProc("SetupDiCallClassInstaller").Call(0x19, set, dev)
	must("register", r, err)
	buf := make([]uint16, 200)
	r, _, err = setupapi.NewProc("SetupDiGetDeviceInstanceIdW").Call(set, dev, uintptr(unsafe.Pointer(&buf[0])), 200, 0)
	must("name", r, err)
	id := syscall.UTF16ToString(buf)
	defer forgetDevice(id)
	if err := useWinUSB(id); err != nil {
		t.Fatal(id, " ", err)
	}
	if s := deviceService(id); !strings.EqualFold(s, "WinUSB") {
		t.Fatalf("%s runs %q", id, s)
	}
	t.Log(id, "now runs", deviceService(id))
}
