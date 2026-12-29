// Keeps agents from paying for text they don't need: long files read whole, the same file twice, and far more files than the work asks for.
// Nothing is out of reach. Whoever asks for exactly the same thing again gets it.

import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'

/** Files longer than this are read in parts, after a look at what is where. */
export const LONG = 300
/** How many helpers one stretch of work may start. Each pays for its own start and reads for itself. */
export const HELPERS = 2
const CODE = /\.(ts|tsx|js|jsx|mjs|cjs|sql|md|css)$/i
const PART = [
  /^(export\b|(async )?function\b|class\b|interface\b|type \w|const \w+ = )/, // the top level of a script
  /^ {2}((async )?function \w|const \w+ = (use\w+\(|(async )?\())/, // inside a component
  /^ {2}((async )?\w+\(.*\) \{$|\w+: [{[]$)/, // methods, and the parts of a list of words
  /^(describe|test|it)\(/,
  /^#{1,3} /,
  /^(create|alter|drop)\b/i,
]

/** What is where in a file, one line for each part. */
export function outline(text) {
  const parts = []
  text.split('\n').forEach((line, i) => {
    if (PART.some((p) => p.test(line))) parts.push(`${i + 1}: ${line.trim().slice(0, 70)}`)
  })
  const step = Math.ceil(parts.length / 70)
  return parts.filter((_, i) => i % step === 0)
}

/** The files a command prints whole with cat. Anything cut down, written or worked out on the way is left alone. */
export function printed(command) {
  const files = []
  let dir = ''
  for (const line of String(command).split(/&&|\|\||;|\n/)) {
    if (/<<|[<>|$`]/.test(line.replace(/2>(\/dev\/null|&1)/g, ''))) {
      if (/<</.test(line)) break // what follows is text, not commands
      continue
    }
    const [verb, ...rest] = (line.match(/"[^"]*"|'[^']*'|[^\s]+/g) ?? []).map((w) => w.replace(/^(["'])(.*)\1$/, '$2'))
    if (verb === 'cd' && rest[0]) dir = path.posix.isAbsolute(rest[0]) ? rest[0] : path.posix.join(dir, rest[0])
    if (verb === 'cat') files.push(...rest.filter((w) => !w.startsWith('-') && !/^\d?>/.test(w)).map((w) => (path.posix.isAbsolute(w) || /^[a-z]:/i.test(w) ? w : path.posix.join(dir, w))))
  }
  return files
}

async function matching(file) {
  if (!path.basename(file).includes('*')) return [file]
  const wanted = new RegExp(`^${path.basename(file).split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`)
  return (await readdir(path.dirname(file)).catch(() => [])).filter((f) => wanted.test(f)).map((f) => path.join(path.dirname(file), f))
}

/** `most` is how many files one agent opens before the office asks whether it needs more. */
export function readGuard({ most = Infinity, helperMost = 20 } = {}) {
  const seen = new Map() // who and file -> how the file was when they read it whole
  const opened = new Map() // who -> the files they opened
  const refused = new Set()
  let helpers = 0

  const place = (cwd, file) => path.resolve(cwd, process.platform === 'win32' ? file.replace(/^\/([a-z])\//i, '$1:/') : file)
  const no = (why) => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: why } })

  async function lookAt(files) {
    const looks = []
    for (const file of files) {
      const info = CODE.test(file) && (await stat(file).catch(() => null))
      if (info) looks.push({ file, name: path.basename(file), now: `${info.mtimeMs} ${info.size}` })
    }
    return looks
  }

  /** Why not, or null when it's fine. */
  async function objection(who, looks, whole) {
    const mine = opened.get(who) ?? new Set()
    const say = []
    if (whole) {
      const again = looks.filter((l) => seen.get(`${who} ${l.file}`) === l.now)
      if (again.length) say.push(`You already read ${again.map((l) => l.name).join(', ')} in this work, unchanged since. Use what you have.`)
      for (const l of looks.filter((x) => !again.includes(x))) {
        const text = await readFile(l.file, 'utf8').catch(() => '')
        const lines = text.split('\n').length
        const parts = lines > LONG ? outline(text) : []
        if (parts.length > 2) say.push(`${l.name} has ${lines} lines. Read only the parts you need, with offset and limit. What is where:\n${parts.join('\n')}`)
      }
    }
    const fresh = looks.filter((l) => !mine.has(l.file)).length
    const limit = who === 'main' ? most : helperMost
    if (!say.length && fresh && mine.size + fresh > limit) say.push(`This makes ${mine.size + fresh} files, and about ${limit} should do for this work. Go on with what you know, or use Grep for a single fact.`)
    if (say.length) return `${say.join('\n\n')}\n\nOnly if the work can't be done without it, ask for exactly the same thing again and you get it.`
    return null
  }

  function remember(who, looks, whole) {
    if (!opened.has(who)) opened.set(who, new Set())
    for (const l of looks) {
      opened.get(who).add(l.file)
      if (whole) seen.set(`${who} ${l.file}`, l.now)
    }
  }

  return async ({ tool_name: tool, tool_input: input = {}, agent_id: helper, cwd = '.' }) => {
    if (tool === 'Agent') {
      if (helper) return no('Helpers do their part themselves.')
      if (++helpers > HELPERS) return no(`${HELPERS} helpers are the most for one piece of work. Do the rest yourself.`)
      return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', updatedInput: { ...input, subagent_type: 'helper' } } }
    }
    const names = tool === 'Read' ? [input.file_path] : tool === 'Bash' ? printed(input.command) : []
    const files = (await Promise.all(names.filter(Boolean).map((f) => matching(place(cwd, String(f)))))).flat()
    if (!files.length) return {}
    const who = helper ?? 'main'
    const ask = `${who} ${tool} ${JSON.stringify(input)}`
    const whole = tool === 'Bash' || !(input.offset || input.limit) || input.limit > LONG
    const looks = await lookAt(files)
    const why = refused.has(ask) ? null : await objection(who, looks, whole)
    if (why) {
      refused.add(ask)
      return no(why)
    }
    remember(who, looks, whole)
    return {}
  }
}
