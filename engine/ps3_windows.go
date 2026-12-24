package main

// Putting Windows' own WinUSB driver on a PS3 controller, and talking to it. No driver of ours is installed: winusb.inf
// and winusb.sys come with Windows and are signed by Microsoft. This does what Device Manager's "Let me pick" does.
// Windows remembers it per USB socket, as the controller has no serial number to know it by.

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

const ps3Supported = true
const ps3ID = `USB\VID_054C&PID_0268\`

var (
	setupapi = syscall.NewLazyDLL("setupapi.dll")
	newdev   = syscall.NewLazyDLL("newdev.dll")
	winusb   = syscall.NewLazyDLL("winusb.dll")
)

func ps3Controllers() []string {
	var out []string
	for _, id := range usbDevices() {
		if strings.HasPrefix(strings.ToUpper(id), ps3ID) {
			out = append(out, id)
		}
	}
	return out
}

// deviceService is the name of the driver running a device, such as HidUsb or WINUSB.
func deviceService(id string) string {
	var node uint32
	if r, _, _ := cfgmgr32.NewProc("CM_Locate_DevNodeW").Call(uintptr(unsafe.Pointer(&node)), uintptr(unsafe.Pointer(utf16(id))), 0); r != 0 {
		return ""
	}
	buf := make([]uint16, 256)
	n := uint32(len(buf) * 2)
	if r, _, _ := cfgmgr32.NewProc("CM_Get_DevNode_Registry_PropertyW").Call(uintptr(node), 5, 0, uintptr(unsafe.Pointer(&buf[0])), uintptr(unsafe.Pointer(&n)), 0); r != 0 {
		return ""
	}
	return syscall.UTF16ToString(buf)
}

func ps3Find() (here, ready bool) {
	for _, id := range ps3Controllers() {
		here = true
		ready = ready || strings.EqualFold(deviceService(id), "WinUSB")
	}
	return
}

// ── Talking to it ──

type ps3USB struct {
	file syscall.Handle
	usb  uintptr
}

func ps3Open() (ps3Line, error) {
	err := errors.New("not set up")
	for _, id := range ps3Controllers() {
		if !strings.EqualFold(deviceService(id), "WinUSB") {
			continue
		}
		path := `\\?\` + strings.ReplaceAll(id, `\`, "#") + "#{a5dcbf10-6530-11d2-901f-00c04fb951ed}"
		var f syscall.Handle
		if f, err = syscall.CreateFile(utf16(path), syscall.GENERIC_READ|syscall.GENERIC_WRITE, syscall.FILE_SHARE_READ|syscall.FILE_SHARE_WRITE, nil, syscall.OPEN_EXISTING, syscall.FILE_FLAG_OVERLAPPED, 0); err != nil {
			continue
		}
		p := &ps3USB{file: f}
		if r, _, e := winusb.NewProc("WinUsb_Initialize").Call(uintptr(f), uintptr(unsafe.Pointer(&p.usb))); r == 0 {
			syscall.CloseHandle(f)
			err = e
			continue
		}
		wait := uint32(1000) // PIPE_TRANSFER_TIMEOUT, so an unplugged controller can't hold everything up
		for _, pipe := range []uintptr{0, 0x81} {
			winusb.NewProc("WinUsb_SetPipePolicy").Call(p.usb, pipe, 3, 4, uintptr(unsafe.Pointer(&wait)))
		}
		return p, nil
	}
	return nil, err
}

func (p *ps3USB) Read(b []byte) (int, error) {
	var n uint32
	r, _, err := winusb.NewProc("WinUsb_ReadPipe").Call(p.usb, 0x81, uintptr(unsafe.Pointer(&b[0])), uintptr(len(b)), uintptr(unsafe.Pointer(&n)), 0)
	if r == 0 {
		return 0, err
	}
	return int(n), nil
}

func (p *ps3USB) Control(kind, request byte, value uint16, data []byte) (int, error) {
	// WINUSB_SETUP_PACKET is 8 bytes and is passed by value: type, request, value, index, length.
	packet := uint64(kind) | uint64(request)<<8 | uint64(value)<<16 | uint64(len(data))<<48
	var n uint32
	r, _, err := winusb.NewProc("WinUsb_ControlTransfer").Call(p.usb, uintptr(packet), uintptr(unsafe.Pointer(&data[0])), uintptr(len(data)), uintptr(unsafe.Pointer(&n)), 0)
	if r == 0 {
		return 0, err
	}
	return int(n), nil
}

func (p *ps3USB) Close() error {
	winusb.NewProc("WinUsb_Free").Call(p.usb)
	return syscall.CloseHandle(p.file)
}

// ── Setting it up ── needs an administrator, so the engine starts itself again with Windows' permission question ──

type shellExecute struct {
	size, mask                    uint32
	wnd                           uintptr
	verb, file, params, dir       *uint16
	show                          int32
	instance, idList, class, hkey uintptr
	hotkey                        uint32
	icon, process                 uintptr
}

func ps3AskSetup(undo bool) error {
	here, ready := ps3Find()
	if !here {
		return errors.New("Plug the PS3 controller in first, with a mini-USB cable that carries data.")
	}
	if ready != undo {
		return nil
	}
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	what := "-ps3=install"
	if undo {
		what = "-ps3=undo"
	}
	x := shellExecute{mask: 0x40 | 0x100, verb: utf16("runas"), file: utf16(exe), params: utf16(what)}
	x.size = uint32(unsafe.Sizeof(x))
	if r, _, e := shell32.NewProc("ShellExecuteExW").Call(uintptr(unsafe.Pointer(&x))); r == 0 {
		if e == syscall.Errno(1223) {
			return errors.New("Windows asked for permission and it was turned down. Try again and choose Yes.")
		}
		return e
	}
	p := syscall.Handle(x.process)
	defer syscall.CloseHandle(p)
	if s, _ := syscall.WaitForSingleObject(p, 120000); s != 0 {
		return errors.New("Windows is taking a long time. Unplug the controller, plug it back in and look again.")
	}
	var code uint32
	syscall.GetExitCodeProcess(p, &code)
	if code != 0 {
		return fmt.Errorf("Windows wouldn't set it up (%d). Try another USB socket.", code)
	}
	for i := 0; i < 20; i++ {
		if _, now := ps3Find(); now != undo {
			return nil
		}
		time.Sleep(250 * time.Millisecond)
	}
	return errors.New("Done, but the controller hasn't come back yet. Unplug it and plug it back in.")
}

// ps3Setup is the administrator's half. It only ever touches PS3 controllers.
func ps3Setup(what string) int {
	list := ps3Controllers()
	if len(list) == 0 {
		return 2
	}
	for _, id := range list {
		var err error
		switch what {
		case "install":
			err = useWinUSB(id)
		case "undo":
			err = forgetDevice(id)
		default:
			return 3
		}
		if err != nil {
			logf("PS3 %s: %v", what, err)
			return 1
		}
	}
	return 0
}

type devInfo struct { // SP_DEVINFO_DATA
	size     uint32
	class    syscall.GUID
	node     uint32
	reserved uintptr
}
type installParams struct { // SP_DEVINSTALL_PARAMS_W
	size, flags, flagsEx                               uint32
	wnd, handler, context, queue, classInstallReserved uintptr
	reserved                                           uint32
	path                                               [260]uint16
}
type driverInfo struct { // SP_DRVINFO_DATA_V2_W
	size, kind                    uint32
	reserved                      uintptr
	description, maker, providers [256]uint16
	date                          syscall.Filetime
	version                       uint64
}

// useWinUSB puts winusb.inf's one general driver on a device, whatever it had before.
func useWinUSB(id string) error {
	call := func(name string, a ...uintptr) error {
		if r, _, err := setupapi.NewProc(name).Call(a...); r == 0 {
			return fmt.Errorf("%s: %w (%#x)", name, err, uint32(err.(syscall.Errno)))
		}
		return nil
	}
	set, _, err := setupapi.NewProc("SetupDiCreateDeviceInfoList").Call(0, 0)
	if set == ^uintptr(0) {
		return err
	}
	defer setupapi.NewProc("SetupDiDestroyDeviceInfoList").Call(set)
	var d devInfo
	d.size = uint32(unsafe.Sizeof(d))
	dev := uintptr(unsafe.Pointer(&d))
	if err := call("SetupDiOpenDeviceInfoW", set, uintptr(unsafe.Pointer(utf16(id))), 0, 0, dev); err != nil {
		return err
	}
	// Its class has to be the one winusb.inf is for (USBDevice), or Windows won't offer it.
	class, _ := syscall.UTF16FromString("{88bae032-5a81-49f0-bc3d-a4ff138216d6}")
	if err := call("SetupDiSetDeviceRegistryPropertyW", set, dev, 8, uintptr(unsafe.Pointer(&class[0])), uintptr(len(class)*2)); err != nil {
		return err
	}
	var p installParams
	p.size = uint32(unsafe.Sizeof(p))
	if err := call("SetupDiGetDeviceInstallParamsW", set, dev, uintptr(unsafe.Pointer(&p))); err != nil {
		return err
	}
	p.flags |= 0x00010000 // DI_ENUMSINGLEINF: only look in the file named here
	p.flagsEx |= 0x800    // DI_FLAGSEX_ALLOWEXCLUDEDDRVS
	inf, _ := syscall.UTF16FromString(filepath.Join(os.Getenv("SystemRoot"), "INF", "winusb.inf"))
	copy(p.path[:], inf)
	if err := call("SetupDiSetDeviceInstallParamsW", set, dev, uintptr(unsafe.Pointer(&p))); err != nil {
		return err
	}
	if err := call("SetupDiBuildDriverInfoList", set, dev, 1); err != nil {
		return err
	}
	var v driverInfo
	v.size = uint32(unsafe.Sizeof(v))
	drv := uintptr(unsafe.Pointer(&v))
	if err := call("SetupDiEnumDriverInfoW", set, dev, 1, 0, drv); err != nil {
		return err
	}
	var reboot uint32
	if r, _, err := newdev.NewProc("DiInstallDevice").Call(0, set, dev, drv, 0, uintptr(unsafe.Pointer(&reboot))); r == 0 {
		return fmt.Errorf("DiInstallDevice: %w (%#x)", err, uint32(err.(syscall.Errno)))
	}
	return nil
}

// forgetDevice takes a device off Windows' list and looks again, so Windows sets it up its own usual way.
func forgetDevice(id string) error {
	ctx, stop := context.WithTimeout(context.Background(), time.Minute)
	defer stop()
	tool := filepath.Join(os.Getenv("SystemRoot"), "System32", "pnputil.exe")
	if out, err := hidden(ctx, tool, "/remove-device", id).CombinedOutput(); err != nil {
		return fmt.Errorf("%w: %s", err, out)
	}
	return hidden(ctx, tool, "/scan-devices").Run()
}
