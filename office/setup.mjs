// Puts the office app in the home folder, away from OneDrive, and opens it.
// Run it again after pulling changes to update the app. Work and settings are kept.

import { spawnSync } from 'node:child_process'
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ask } from './app/single.mjs'
import { officeHome } from './lib/home.mjs'

const from = path.dirname(fileURLToPath(import.meta.url))
const config = JSON.parse(await readFile(path.join(from, 'office.config.json'), 'utf8'))
const home = await officeHome(config)
const to = path.join(home, 'app')

function step(text, command) {
  console.log(text)
  const { status } = spawnSync(command, { cwd: to, shell: true, stdio: 'inherit' })
  if (status === 0) return
  console.error('\nSetup did not finish. The message above says why.')
  process.exit(1)
}

if (await ask(home, 'hello')) {
  console.error('Linger HQ is open. Close its window first, then run this again.')
  process.exit(1)
}

await mkdir(to, { recursive: true })
for (const part of ['app', 'lib', 'public']) await rm(path.join(to, part), { recursive: true, force: true })
await cp(from, to, { recursive: true, filter: (file) => !['node_modules', 'test'].includes(path.relative(from, file).split(path.sep)[0]) })
await writeFile(path.join(to, 'place.json'), JSON.stringify({ repo: path.resolve(from, config.repo) }))

const [wanted, installed] = await Promise.all(['package-lock.json', 'node_modules/.installed'].map((f) => readFile(path.join(to, f), 'utf8').catch(() => '')))
if (wanted !== installed) {
  step('Setting up the office. This can take a few minutes the first time.', 'npm ci --no-audit --no-fund')
  await writeFile(path.join(to, 'node_modules', '.installed'), wanted)
}

/**
 * The desktop icon. It is made in the temp folder and then moved, because Windows' own shortcut maker
 * can't write to a desktop whose name has letters outside the PC's old code page, such as Korean ones.
 */
function makeIcon() {
  const script = `
    $ErrorActionPreference = 'Stop'
    $made = Join-Path $env:TEMP 'linger-hq.lnk'
    $link = (New-Object -ComObject WScript.Shell).CreateShortcut($made)
    $link.TargetPath = $env:ICON_NODE
    $link.Arguments = '"' + $env:ICON_APP + '" --from-icon'
    $link.WorkingDirectory = $env:ICON_HOME
    $link.IconLocation = $env:ICON_FILE
    $link.WindowStyle = 7
    $link.Description = 'Linger HQ'
    $link.Save()
    Move-Item -LiteralPath $made -Destination (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Linger HQ.lnk') -Force`
  const { status } = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, ICON_NODE: process.execPath, ICON_APP: path.join(to, 'app', 'start.mjs'), ICON_HOME: home, ICON_FILE: path.join(to, 'app', 'icon.ico') },
  })
  console.log(status === 0 ? 'Linger HQ is on your desktop.' : 'The desktop icon could not be made. You can still open the office with setup-office.bat.')
}

if (process.platform === 'win32') makeIcon()
if (!process.argv.includes('--no-open')) {
  console.log('Opening the office.')
  process.exitCode = spawnSync(process.execPath, [path.join(to, 'app', 'start.mjs')], { stdio: 'inherit' }).status ?? 1
}
