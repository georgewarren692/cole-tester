package main

// The parts that need Windows itself: hidden helpers, USB, drives, starting with the computer, the icon by the clock.

import (
	"context"
	"os/exec"
	"runtime"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

var (
	kernel32 = syscall.NewLazyDLL("kernel32.dll")
	user32   = syscall.NewLazyDLL("user32.dll")
	shell32  = syscall.NewLazyDLL("shell32.dll")
	advapi32 = syscall.NewLazyDLL("advapi32.dll")
	cfgmgr32 = syscall.NewLazyDLL("cfgmgr32.dll")
)

func utf16(s string) *uint16 { p, _ := syscall.UTF16PtrFromString(s); return p }

// hidden makes a command that runs without a black window flashing up.
func hidden(ctx context.Context, name string, args ...string) *exec.Cmd {
	c := exec.CommandContext(ctx, name, args...)
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000}
	return c
}

// powershell runs one of COLE Tester's own scripts and gives back what it printed.
func powershell(limit time.Duration, script string, env ...string) (string, error) {
	ctx, stop := context.WithTimeout(context.Background(), limit)
	defer stop()
	c := hidden(ctx, "powershell.exe", "-NoProfile", "-NonInteractive", "-STA", "-Command", "& ([scriptblock]::Create([Console]::In.ReadToEnd()))")
	c.Env = append(c.Environ(), env...)
	c.Stdin = strings.NewReader(script)
	out, err := c.Output()
	return string(out), err
}

func openBrowser(url string) {
	shell32.NewProc("ShellExecuteW").Call(0, uintptr(unsafe.Pointer(utf16("open"))), uintptr(unsafe.Pointer(utf16(url))), 0, 0, 1)
}

// removableDrives lists USB sticks, card readers and cameras that have a drive letter.
func removableDrives() []string {
	mask, _, _ := kernel32.NewProc("GetLogicalDrives").Call()
	var out []string
	for i := 0; i < 26; i++ {
		if mask&(1<<i) == 0 {
			continue
		}
		root := string(rune('A'+i)) + `:\`
		if t, _, _ := kernel32.NewProc("GetDriveTypeW").Call(uintptr(unsafe.Pointer(utf16(root)))); t == 2 {
			out = append(out, root)
		}
	}
	return out
}

// usbDevices lists what is plugged into USB right now, such as USB\VID_04B0&PID_0439\123.
func usbDevices() []string {
	const usbPresent = 0x1 | 0x100
	filter := uintptr(unsafe.Pointer(utf16("USB")))
	var n uint32
	if r, _, _ := cfgmgr32.NewProc("CM_Get_Device_ID_List_SizeW").Call(uintptr(unsafe.Pointer(&n)), filter, usbPresent); r != 0 || n < 2 {
		return nil
	}
	buf := make([]uint16, n)
	if r, _, _ := cfgmgr32.NewProc("CM_Get_Device_ID_ListW").Call(filter, uintptr(unsafe.Pointer(&buf[0])), uintptr(n), usbPresent); r != 0 {
		return nil
	}
	var out []string
	start := 0
	for i, c := range buf {
		if c == 0 {
			if i > start {
				out = append(out, syscall.UTF16ToString(buf[start:i]))
			}
			start = i + 1
		}
	}
	return out
}

// startWithWindows makes this user's Windows run the command at sign-in ("" stops it).
func startWithWindows(command string) error {
	var key syscall.Handle
	const write = 0x20006
	r, _, _ := advapi32.NewProc("RegCreateKeyExW").Call(uintptr(syscall.HKEY_CURRENT_USER), uintptr(unsafe.Pointer(utf16(`Software\Microsoft\Windows\CurrentVersion\Run`))), 0, 0, 0, write, 0, uintptr(unsafe.Pointer(&key)), 0)
	if r != 0 {
		return syscall.Errno(r)
	}
	defer syscall.RegCloseKey(key)
	name := uintptr(unsafe.Pointer(utf16("COLE Tester")))
	if command == "" {
		advapi32.NewProc("RegDeleteValueW").Call(uintptr(key), name)
		return nil
	}
	v, _ := syscall.UTF16FromString(command)
	if r, _, _ = advapi32.NewProc("RegSetValueExW").Call(uintptr(key), name, 0, 1, uintptr(unsafe.Pointer(&v[0])), uintptr(len(v)*2)); r != 0 {
		return syscall.Errno(r)
	}
	return nil
}

// ── The icon by the clock ── click it to open COLE Tester ──

type wndClass struct {
	size, style                        uint32
	proc                               uintptr
	clsExtra, wndExtra                 int32
	instance, icon, cursor, background uintptr
	menu, class                        *uint16
	smallIcon                          uintptr
}
type iconData struct {
	size            uint32
	wnd             uintptr
	id, flags, call uint32
	icon            uintptr
	tip             [128]uint16
	state, mask     uint32
	info            [256]uint16
	version         uint32
	title           [64]uint16
	infoFlags       uint32
	guid            [16]byte
	balloon         uintptr
}
type message struct {
	wnd            uintptr
	msg            uint32
	wparam, lparam uintptr
	time           uint32
	x, y           int32
}

// trayIcon shows the icon until the program ends. It needs a thread of its own.
func trayIcon(open func()) {
	runtime.LockOSThread()
	instance, _, _ := kernel32.NewProc("GetModuleHandleW").Call(0)
	icon, _, _ := user32.NewProc("LoadIconW").Call(instance, 1)
	if icon == 0 {
		icon, _, _ = user32.NewProc("LoadIconW").Call(0, 32512)
	}
	notify := shell32.NewProc("Shell_NotifyIconW")
	restarted, _, _ := user32.NewProc("RegisterWindowMessageW").Call(uintptr(unsafe.Pointer(utf16("TaskbarCreated"))))
	data := iconData{id: 1, flags: 1 | 2 | 4, call: 0x8001, icon: icon}
	data.size = uint32(unsafe.Sizeof(data))
	copy(data.tip[:], syscall.StringToUTF16("COLE Tester: click to open"))
	proc := syscall.NewCallback(func(wnd, msg, w, l uintptr) uintptr {
		if msg == 0x8001 && (l&0xffff == 0x0202 || l&0xffff == 0x0205) { // left or right click
			go open()
			return 0
		}
		if msg == restarted { // Windows restarted its taskbar: put the icon back
			notify.Call(0, uintptr(unsafe.Pointer(&data)))
			return 0
		}
		r, _, _ := user32.NewProc("DefWindowProcW").Call(wnd, msg, w, l)
		return r
	})
	class := wndClass{proc: proc, instance: instance, icon: icon, class: utf16("COLETester")}
	class.size = uint32(unsafe.Sizeof(class))
	user32.NewProc("RegisterClassExW").Call(uintptr(unsafe.Pointer(&class)))
	wnd, _, _ := user32.NewProc("CreateWindowExW").Call(0, uintptr(unsafe.Pointer(class.class)), uintptr(unsafe.Pointer(class.class)), 0, 0, 0, 0, 0, 0, 0, instance, 0)
	data.wnd = wnd
	notify.Call(0, uintptr(unsafe.Pointer(&data)))
	removeTray = func() { notify.Call(2, uintptr(unsafe.Pointer(&data))) }
	var m message
	for {
		if r, _, _ := user32.NewProc("GetMessageW").Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0); int32(r) <= 0 {
			return
		}
		user32.NewProc("DispatchMessageW").Call(uintptr(unsafe.Pointer(&m)))
	}
}

// startCopy starts another program that carries on after this one ends.
func startCopy(exe string, args ...string) error {
	c := exec.Command(exe, args...)
	c.SysProcAttr = &syscall.SysProcAttr{CreationFlags: 0x00000008 | 0x00000200}
	return c.Start()
}

// freeSpace is how many bytes can still be written to the drive holding path.
func freeSpace(path string) (uint64, error) {
	var free uint64
	r, _, err := kernel32.NewProc("GetDiskFreeSpaceExW").Call(uintptr(unsafe.Pointer(utf16(path))), uintptr(unsafe.Pointer(&free)), 0, 0)
	if r == 0 {
		return 0, err
	}
	return free, nil
}
