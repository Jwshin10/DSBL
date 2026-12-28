// Gathers the demo into a folder that can be put on any web host: node demo/build.mjs <folder>
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.resolve(process.argv[2] ?? path.join(here, '..', '.data', 'demo'))
await mkdir(path.join(out, 'lib'), { recursive: true })
await cp(path.join(here, '..', 'public'), out, { recursive: true })
for (const name of ['office.mjs', 'staff.mjs', 'prompts.mjs']) await cp(path.join(here, '..', 'lib', name), path.join(out, 'lib', name))
await cp(path.join(here, 'link.js'), path.join(out, 'link.js'))

const about = 'A playable demo of a pixel-art office where pretend AI agents look for ideas, hold board meetings, bring in helpers and build what you approve, with a token usage meter. Approve ideas, answer alerts and sign off finished work.'
const page = await readFile(path.join(out, 'index.html'), 'utf8')
await writeFile(path.join(out, 'index.html'), page.replace('<title>Agent office</title>', `<title>Agent office demo</title>\n<meta name="claude:search" content="${about}">`))
console.log(out)
