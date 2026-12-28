// Opens the office at http://localhost:4317. Only this computer can reach it.

import { spawn } from 'node:child_process'
import { createReadStream } from 'node:fs'
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRunner, readPlan } from './lib/agents.mjs'
import { Office } from './lib/office.mjs'
import { createWorkspace } from './lib/workspace.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const config = JSON.parse(await readFile(path.join(here, 'office.config.json'), 'utf8'))
const root = path.resolve(here, config.repo)
const dataDir = path.resolve(process.env.OFFICE_DATA ?? path.join(here, '.data'))
const saveFile = path.join(dataDir, 'office.json')
const port = Number(process.env.PORT ?? config.port)
await mkdir(dataDir, { recursive: true })

const saved = await readFile(saveFile, 'utf8').then(JSON.parse, (error) => {
  if (error.code === 'ENOENT') return null
  // Starting empty would overwrite the owner's history, so stop and say so.
  console.error(`The saved office could not be read (${saveFile}): ${error.message}\nMove that file away to start fresh.`)
  process.exit(1)
})

// ---- Saving and telling the page ---------------------------------------------

const pages = new Set()
let pageTimer = null
let saveTimer = null
let saving = Promise.resolve()

function onChange() {
  pageTimer ??= setTimeout(() => {
    pageTimer = null
    const data = `data: ${JSON.stringify(office.state)}\n\n`
    for (const page of pages) page.write(data)
  }, 120)
  saveTimer ??= setTimeout(save, 1000)
}

function save() {
  clearTimeout(saveTimer)
  saveTimer = null
  const text = JSON.stringify(office.toSave())
  // Write beside, then swap, so a crash can't leave half a file.
  saving = saving
    .then(() => writeFile(`${saveFile}.new`, text))
    .then(() => rename(`${saveFile}.new`, saveFile))
    .catch((error) => console.error('Could not save the office:', error.message))
  return saving
}

let planRead = null
let planAt = 0
function readPlanSometimes() {
  // Finished work asks for this often; once every 20 seconds is plenty.
  if (!planRead || Date.now() - planAt > 20_000) {
    planAt = Date.now()
    planRead = readPlan({ root })
  }
  return planRead
}

const office = new Office({
  config,
  saved,
  onChange,
  run: createRunner({ root }),
  workspace: createWorkspace({ root, dataDir, base: config.base }),
  readPlan: readPlanSometimes,
})

// ---- The web page ------------------------------------------------------------

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.woff2': 'font/woff2', '.txt': 'text/plain' }
const hosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`])

async function sendFile(res, folder, name) {
  const file = path.join(folder, name)
  if (!file.startsWith(folder + path.sep) || !(await stat(file).then((s) => s.isFile(), () => false))) {
    res.writeHead(404).end('Not found')
    return
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' })
  createReadStream(file).pipe(res)
}

async function readBody(req) {
  let text = ''
  for await (const chunk of req) {
    text += chunk
    if (text.length > 100_000) throw new Error('That is too long.')
  }
  return JSON.parse(text)
}

const server = http.createServer(async (req, res) => {
  // Other websites open in the same browser must not be able to give the agents orders.
  const { origin, host } = req.headers
  if (!hosts.has(host) || (origin && !hosts.has(origin.replace('http://', '')))) {
    res.writeHead(403).end('This office only opens from its own page.')
    return
  }
  const { pathname } = new URL(req.url, `http://${host}`)
  try {
    if (req.method === 'GET' && pathname === '/api/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' })
      res.write(`data: ${JSON.stringify(office.state)}\n\n`)
      pages.add(res)
      req.on('close', () => pages.delete(res))
    } else if (req.method === 'POST' && pathname === '/api/act') {
      if (!req.headers['content-type']?.startsWith('application/json')) throw new Error('Expected JSON.')
      await office.act(await readBody(req))
      res.writeHead(200, { 'content-type': 'application/json' }).end('{}')
    } else if (req.method === 'GET' && pathname.startsWith('/lib/')) {
      await sendFile(res, path.join(here, 'lib'), path.basename(pathname))
    } else if (req.method === 'GET') {
      await sendFile(res, path.join(here, 'public'), pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1)))
    } else {
      res.writeHead(405).end()
    }
  } catch (error) {
    if (!res.headersSent) res.writeHead(400, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: error.message }))
  }
})

server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? `The office is already open at http://localhost:${port}, or something else uses that port.` : error.message)
  process.exit(1)
})

server.listen(port, '127.0.0.1', () => {
  const url = `http://localhost:${port}`
  console.log(`${config.name} is open at ${url}\nKeep this window open while the agents work. Press Ctrl+C to close the office.`)
  if (process.argv.includes('--open') && process.platform === 'win32') spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore' })
  office.refreshPlan()
})

const ticking = setInterval(() => office.tick(), 20_000)
const planning = setInterval(() => pages.size && office.refreshPlan(), 5 * 60_000)

let closing = false
async function close() {
  if (closing) process.exit(1)
  closing = true
  clearInterval(ticking)
  clearInterval(planning)
  await save()
  for (const stop of office.stops.values()) stop.abort()
  setTimeout(() => process.exit(0), 500)
}
process.on('SIGINT', close)
process.on('SIGTERM', close)
