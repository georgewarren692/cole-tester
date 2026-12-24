// COLE Tester's desktop shell. It starts the engine (a Go program that reads what's plugged in), shows the screens
// the engine serves, and stops the engine when the window closes. Tests with a SKU go to COLE, without IMEIs or serials (engine/cole.go).
const { app, BrowserWindow, ipcMain, dialog, session, shell } = require('electron')

// No background calls to Google: Chromium's component updates and other phoning home are switched off.
app.commandLine.appendSwitch('disable-component-update')
app.commandLine.appendSwitch('disable-background-networking')
// On a laptop with two graphics chips, use the faster one, so the stress test works the real card.
app.commandLine.appendSwitch('force_high_performance_gpu')
const { spawn } = require('node:child_process')
const { autoUpdater } = require('electron-updater')
const crypto = require('node:crypto')
const path = require('node:path')
const fs = require('node:fs')

const TOKEN = crypto.randomBytes(16).toString('hex')
let engine = null, origin = null, win = null, quitting = false

// ── The engine ── started once, told the token, and asked which port it is on ──
function enginePath() {
  const name = process.platform === 'win32' ? 'cole-tester-engine.exe' : 'cole-tester-engine'
  return app.isPackaged ? path.join(process.resourcesPath, 'engine', name) : path.join(__dirname, '..', 'build', name)
}

function startEngine() {
  return new Promise((resolve, reject) => {
    const exe = enginePath()
    if (!fs.existsSync(exe)) return reject(new Error('The engine is missing: ' + exe))
    engine = spawn(exe, [], { env: { ...process.env, COLE_TESTER_TOKEN: TOKEN }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    let out = ''
    const timer = setTimeout(() => reject(new Error("The engine didn't start in time.")), 20000)
    engine.stdout.on('data', (b) => {
      out += b
      const m = out.match(/READY (\d+)/)
      if (m && !origin) { clearTimeout(timer); origin = 'http://127.0.0.1:' + m[1]; resolve(origin) }
      const e = out.match(/ERROR (.*)/)
      if (e) { clearTimeout(timer); reject(new Error(e[1])) }
    })
    engine.on('error', (e) => { clearTimeout(timer); reject(e) })
    engine.on('exit', (code) => {
      engine = null
      if (!quitting && origin) {
        dialog.showErrorBox('COLE Tester', `The testing engine stopped (code ${code}). COLE Tester will close. Open it again to carry on.`)
        app.quit()
      }
    })
  })
}

function stopEngine() {
  if (!engine) return
  const e = engine
  e.stdin.end()                         // the engine stops when its input closes
  setTimeout(() => { try { e.kill() } catch {} }, 3000)
}

// ── The window ──
function openWindow() {
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 960, minHeight: 640, show: false,
    title: 'COLE Tester', backgroundColor: '#F4F5F7', autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  })
  win.once('ready-to-show', () => win.show())
  // SAFETY: the window only ever shows the engine's own pages. Anything else opens in the normal browser, if it's
  // a web address at all.
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(origin + '/')) { e.preventDefault(); openOutside(url) } })
  win.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: 'deny' } })
  win.loadURL(origin + '/')
}

function openOutside(url) {
  if (/^https:\/\//.test(url)) shell.openExternal(url)
}

// Microphones and webcams (for headset and webcam tests) are allowed for the engine's pages only.
function permissions() {
  const allowed = new Set(['fullscreen', 'media', 'midi', 'hid', 'clipboard-sanitized-write', 'clipboard-read'])
  session.defaultSession.setPermissionRequestHandler((wc, perm, done, details) => done(allowed.has(perm) && (details.requestingUrl || '').startsWith(origin + '/')))
  session.defaultSession.setPermissionCheckHandler((wc, perm, requestingOrigin) => allowed.has(perm) && requestingOrigin === origin)
  // USB and Bluetooth game devices (Wii Remotes, portals, buzzers, Move). The screen only ever asks for the makers
  // it tests, so the first match is the one: there's no chooser to show staff.
  session.defaultSession.on('select-hid-device', (event, details, pick) => {
    event.preventDefault()
    pick(details.frame && !details.frame.url.startsWith(origin + '/') ? undefined : details.deviceList[0]?.deviceId)
  })
  session.defaultSession.setDevicePermissionHandler((d) => d.deviceType === 'hid' && d.origin === origin)
}

// ── Updates ── newest installer from the GitHub release (georgewarren692/cole-tester). It downloads quietly; the
// screens show "Update ready" and staff choose when to restart, so a test is never cut off. ──
let update = { state: 'idle' } // idle, checking, downloading, ready, none, error
function setUpdate(u) { update = u; win?.webContents.send('update:state', u) }
function updates() {
  if (!app.isPackaged) return
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true // if staff never press it, it installs next time the app closes
  autoUpdater.on('checking-for-update', () => setUpdate({ state: 'checking' }))
  autoUpdater.on('update-available', (i) => setUpdate({ state: 'downloading', version: i.version, pct: 0 }))
  autoUpdater.on('download-progress', (p) => setUpdate({ ...update, state: 'downloading', pct: Math.round(p.percent) }))
  autoUpdater.on('update-downloaded', (i) => setUpdate({ state: 'ready', version: i.version, notes: typeof i.releaseNotes === 'string' ? i.releaseNotes : '' }))
  autoUpdater.on('update-not-available', () => setUpdate({ state: 'none', checked: Date.now() }))
  autoUpdater.on('error', (e) => setUpdate({ state: 'error', message: String(e && e.message || e).split('\n')[0] }))
  const check = () => autoUpdater.checkForUpdates().catch(() => {})
  setTimeout(check, 8000)
  setInterval(check, 4 * 60 * 60 * 1000)
}
ipcMain.handle('update:check', () => { if (app.isPackaged) autoUpdater.checkForUpdates().catch(() => {}); return { ...update, current: app.getVersion() } })
ipcMain.handle('update:get', () => ({ ...update, current: app.getVersion() }))
ipcMain.handle('update:install', () => { if (update.state === 'ready') { quitting = true; autoUpdater.quitAndInstall(true, true) } })

// ── Reports ── a PDF of the report on the page, for a computer with no printer, saved wherever staff choose ──
let lastFolder = null
ipcMain.handle('report:pdf', async (e, name) => {
  try {
    win.setBackgroundColor('#FFFFFF') // the window's own grey fills a PDF's margins
    const data = await win.webContents.printToPDF({ printBackground: true, pageSize: 'A4', preferCSSPageSize: true })
      .finally(() => win.setBackgroundColor('#F4F5F7'))
    const file = String(name).replace(/[^\p{L}\p{N} ._-]/gu, ' ').replace(/ +/g, ' ').trim().slice(0, 120) + '.pdf'
    const pick = await dialog.showSaveDialog(win, { title: 'Save the report', defaultPath: path.join(lastFolder || app.getPath('documents'), file), filters: [{ name: 'PDF', extensions: ['pdf'] }] })
    if (pick.canceled || !pick.filePath) return {}
    await fs.promises.writeFile(pick.filePath, data)
    lastFolder = path.dirname(pick.filePath)
    return { path: pick.filePath }
  } catch (err) { return { error: "Couldn't save the PDF: " + err.message } }
})
// Real printers only, not "Microsoft Print to PDF" and the like.
ipcMain.handle('report:printers', async () => (await win.webContents.getPrintersAsync()).map((p) => p.displayName || p.name).filter((n) => !/pdf|xps|onenote|fax/i.test(n)))

// ── Starting with Windows ── asked for from Settings ──
ipcMain.handle('startup:get', () => app.getLoginItemSettings().openAtLogin)
ipcMain.handle('startup:set', (e, on) => { app.setLoginItemSettings({ openAtLogin: !!on }); return app.getLoginItemSettings().openAtLogin })

if (!app.requestSingleInstanceLock()) {
  app.quit()                            // already open: the copy that's running brings itself to the front
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })
  app.whenReady().then(async () => {
    try {
      await startEngine()
    } catch (e) {
      dialog.showErrorBox('COLE Tester', "COLE Tester couldn't start its testing engine.\n\n" + e.message)
      return app.quit()
    }
    permissions()
    openWindow()
    updates()
  })
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', () => { quitting = true; stopEngine() })
}
