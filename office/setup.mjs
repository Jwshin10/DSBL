// Puts the office app in the home folder, away from OneDrive, and opens it.
// Run it again after pulling changes to update the app. Work and settings are kept.

import { spawn, spawnSync } from 'node:child_process'
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const from = path.dirname(fileURLToPath(import.meta.url))
const config = JSON.parse(await readFile(path.join(from, 'office.config.json'), 'utf8'))
const home = path.resolve(process.env.OFFICE_HOME ?? path.join(homedir(), '.agent-office', config.project.toLowerCase()))
const to = path.join(home, 'app')

function step(text, command) {
  console.log(text)
  const { status } = spawnSync(command, { cwd: to, shell: true, stdio: 'inherit' })
  if (status === 0) return
  console.error('\nSetup did not finish. The message above says why. If the office is open, close it and try again.')
  process.exit(1)
}

await mkdir(to, { recursive: true })
for (const part of ['app', 'lib', 'public']) await rm(path.join(to, part), { recursive: true, force: true })
await cp(from, to, { recursive: true, filter: (file) => !['node_modules', 'test'].includes(path.relative(from, file).split(path.sep)[0]) })
await writeFile(path.join(to, 'place.json'), JSON.stringify({ repo: path.resolve(from, config.repo) }))

const [wanted, installed] = await Promise.all(['package-lock.json', 'node_modules/.installed'].map((f) => readFile(path.join(to, f), 'utf8').catch(() => '')))
if (wanted !== installed) {
  step('Setting up the office. This can take a few minutes the first time.', 'npm ci --no-audit --no-fund')
  step('Getting the window ready.', 'npx install-electron --no')
  await writeFile(path.join(to, 'node_modules', '.installed'), wanted)
}

if (!process.argv.includes('--no-open')) {
  spawn(createRequire(path.join(to, 'package.json'))('electron'), [to], { cwd: to, detached: true, stdio: 'ignore' }).unref()
  console.log('The office is opening.')
}
