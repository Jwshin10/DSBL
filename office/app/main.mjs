// The desktop app: one window around the office. Nothing listens on the network.

import { app, BrowserWindow, dialog, ipcMain, Menu, net, Notification, powerSaveBlocker, protocol, shell } from 'electron'
import { existsSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { openOffice } from '../lib/host.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const pages = path.join(here, '..', 'public')
const icon = path.join(here, process.platform === 'win32' ? 'icon.ico' : 'icon.png')
const PAGE = 'office://app/index.html'

let window = null
let host = null
let latest = null
let awake = null
let closing = false

app.setAppUserModelId('linger.agent-office')
protocol.registerSchemesAsPrivileged([{ scheme: 'office', privileges: { standard: true, secure: true } }])

/** Tells the owner when someone speaks to them while the window is not in front. */
let lastLine = null
function announce(state) {
  const line = state.chat.findLast((c) => c.to === 'owner')
  const fresh = lastLine !== null && line && line.id !== lastLine
  lastLine = line?.id ?? ''
  if (!fresh || line.from === 'mina' || window?.isFocused() || !Notification.isSupported()) return
  const note = new Notification({ title: state.staff.find((s) => s.id === line.from)?.name ?? state.name, body: line.text, icon })
  note.on('click', show)
  note.show()
}

/** Keeps the computer from falling asleep while someone is working. The screen may still turn off. */
function stayAwake(state) {
  const busy = state.jobs.some((j) => ['working', 'checking', 'shipping'].includes(j.status))
  if (busy && awake === null) awake = powerSaveBlocker.start('prevent-app-suspension')
  if (!busy && awake !== null) {
    powerSaveBlocker.stop(awake)
    awake = null
  }
}

function onState(state) {
  latest = state
  window?.webContents.send('state', state)
  announce(state)
  stayAwake(state)
}

function show() {
  if (!window) return
  if (window.isMinimized()) window.restore()
  window.focus()
}

/** A desktop icon, made once. If the owner deletes it, it stays deleted. */
function makeShortcut() {
  if (process.platform !== 'win32') return
  const made = path.join(app.getPath('userData'), 'shortcut-made')
  if (existsSync(made)) return
  const target = { target: process.execPath, args: `"${app.getAppPath()}"`, cwd: app.getAppPath(), icon, iconIndex: 0, appUserModelId: 'linger.agent-office', description: 'Linger HQ' }
  if (shell.writeShortcutLink(path.join(app.getPath('desktop'), 'Linger HQ.lnk'), target)) writeFileSync(made, '')
}

function openWindow() {
  window = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600, icon, title: 'Linger HQ', backgroundColor: '#232a3d',
    webPreferences: { preload: path.join(here, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  })
  // Links open in the owner's browser. The window itself never leaves the office.
  const outside = (url) => /^https:\/\//.test(url) && shell.openExternal(url)
  window.webContents.setWindowOpenHandler(({ url }) => {
    outside(url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (event, url) => {
    event.preventDefault()
    outside(url)
  })
  window.on('close', (event) => {
    if (closing) return
    event.preventDefault()
    close()
  })
  window.loadURL(PAGE)
}

async function close() {
  const busy = latest?.jobs.filter((j) => ['working', 'checking', 'shipping'].includes(j.status)).length ?? 0
  if (busy) {
    const { response } = await dialog.showMessageBox(window, {
      type: 'question', buttons: ['Keep working', 'Close the office'], defaultId: 0, cancelId: 0,
      message: busy === 1 ? 'Someone is still working.' : `${busy} people are still working.`,
      detail: 'If you close now, they carry on next time you open the office. Minimise the window to let them work.',
    })
    if (response === 0) return
  }
  closing = true
  await host?.close()
  // A moment for the agents to stop.
  setTimeout(() => app.quit(), 500)
}

const fromOffice = (event) => event.senderFrame?.url.startsWith('office://app/')
ipcMain.handle('act', async (event, body) => {
  if (!fromOffice(event)) return { error: 'Not from the office.' }
  try {
    await host.office.act(body)
    return {}
  } catch (error) {
    return { error: error.message }
  }
})
ipcMain.handle('state', (event) => (fromOffice(event) ? latest ?? host?.office.state : null))

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', show)
  app.on('window-all-closed', () => app.quit())
  app.whenReady().then(async () => {
    protocol.handle('office', (request) => {
      const { host: name, pathname } = new URL(request.url)
      const file = path.join(pages, decodeURIComponent(pathname))
      if (name !== 'app' || !file.startsWith(pages + path.sep)) return new Response('Not found', { status: 404 })
      return net.fetch(pathToFileURL(file).toString())
    })
    if (process.platform !== 'darwin') Menu.setApplicationMenu(null)
    try {
      host = await openOffice({ onState })
    } catch (error) {
      dialog.showErrorBox('The office could not open', error.message)
      app.exit(1)
      return
    }
    openWindow()
    makeShortcut()
  })
}
