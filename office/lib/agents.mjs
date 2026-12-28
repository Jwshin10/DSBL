// Runs one agent with the Claude Agent SDK and translates what happens into office events.
// It signs in the same way Claude Code does on this computer, so work counts toward your Claude plan.

import path from 'node:path'
import { createSdkMcpServer, query, tool } from '@anthropic-ai/claude-agent-sdk'
import { z } from 'zod'
import { emptyTokens } from './office.mjs'

const READ = ['Read', 'Grep', 'Glob', 'Bash']
const WEB = ['WebSearch', 'WebFetch']
// Commands that only look. Claude Code already lets plain reading commands through by itself.
const LOOK = ['Bash(git log *)', 'Bash(git diff *)', 'Bash(git show *)', 'Bash(git status *)']
const CHECKS = ['Bash(npm test *)', 'Bash(npm run test *)', 'Bash(npm run lint *)', 'Bash(npm run typecheck *)', 'Bash(npm run check *)', 'Bash(git add *)', 'Bash(git commit *)']

/** What each kind of work may use. `allowed` runs without asking; anything else in `tools` comes to you. */
const KINDS = {
  talk: { tools: [], allowed: [], asks: false },
  read: { tools: READ, allowed: ['Read', 'Grep', 'Glob', ...LOOK], asks: false },
  study: { tools: [...READ, ...WEB, 'Agent'], allowed: ['Read', 'Grep', 'Glob', 'Agent', ...WEB, ...LOOK], asks: true },
  build: { tools: [...READ, 'Edit', 'Write', ...WEB, 'Agent', 'TodoWrite', 'AskUserQuestion'], allowed: ['Read', 'Grep', 'Glob', 'Agent', 'TodoWrite', ...WEB, ...LOOK, ...CHECKS], asks: true, mode: 'acceptEdits' },
}
// Leaving the building is the owner's decision, so these are refused even if someone would allow them.
const NEVER = ['Bash(git push *)', 'Bash(gh *)', 'PowerShell(git push *)', 'PowerShell(gh *)']

export function schemaFor(fields) {
  return Object.fromEntries(
    Object.entries(fields).map(([name, f]) => {
      const type = f.type === 'choice' ? z.enum(f.values) : z.string()
      return [name, f.about || f.max ? type.describe([f.about, f.max && `Up to ${f.max} characters`].filter(Boolean).join('. ')) : type]
    }),
  )
}

function officeServer(officeTools) {
  return createSdkMcpServer({
    name: 'office',
    tools: Object.entries(officeTools).map(([name, t]) =>
      tool(name, t.about, schemaFor(t.fields), async (input) => ({ content: [{ type: 'text', text: String(await t.run(input)) }] })),
    ),
  })
}

/** A short line for the speech bubble: which file, which command, which page. */
export function describeTool(name, input = {}) {
  const file = input.file_path ?? input.notebook_path
  if (file) return path.basename(String(file).replaceAll('\\', '/'))
  if (name === 'WebFetch') {
    try {
      return new URL(input.url).hostname
    } catch {
      return String(input.url ?? '')
    }
  }
  return String(input.command ?? input.pattern ?? input.query ?? input.description ?? input.title ?? input.question ?? '').split('\n')[0]
}

export function tokensFrom(modelUsage = {}) {
  const total = emptyTokens()
  for (const m of Object.values(modelUsage)) {
    total.input += m.inputTokens ?? 0
    total.output += m.outputTokens ?? 0
    total.cacheWrite += m.cacheCreationInputTokens ?? 0
    total.cacheRead += m.cacheReadInputTokens ?? 0
  }
  return total
}

function minus(a, b) {
  return Object.fromEntries(Object.keys(a).map((k) => [k, Math.max(0, a[k] - (b[k] ?? 0))]))
}

/** Turns the stream of SDK messages into office events. Kept apart from the SDK so it can be tested. */
export function translator(onEvent) {
  const live = emptyTokens()
  const seen = new Map() // message id -> usage already counted
  return (message) => {
    const helper = message.parent_tool_use_id ?? null
    if (message.type === 'assistant') {
      const { id, usage } = message.message
      if (usage) {
        // One answer arrives in several pieces that repeat its usage, so count only what is new.
        const now = { input: usage.input_tokens ?? 0, output: usage.output_tokens ?? 0, cacheWrite: usage.cache_creation_input_tokens ?? 0, cacheRead: usage.cache_read_input_tokens ?? 0 }
        const before = seen.get(id) ?? emptyTokens()
        for (const key of Object.keys(live)) {
          live[key] += Math.max(0, now[key] - before[key])
          now[key] = Math.max(now[key], before[key])
        }
        seen.set(id, now)
        onEvent({ type: 'tokens', tokens: { ...live } })
      }
      for (const block of message.message.content ?? []) {
        if (block.type === 'thinking') onEvent({ type: 'thinking', helper })
        if (block.type !== 'tool_use') continue
        if (block.name === 'TodoWrite') {
          const todos = block.input?.todos ?? []
          const at = todos.findIndex((t) => t.status === 'in_progress')
          if (at >= 0) onEvent({ type: 'step', helper, step: { at: at + 1, of: todos.length, text: todos[at].activeForm ?? todos[at].content } })
          continue
        }
        if (block.name === 'Agent' || block.name === 'Task') {
          onEvent({ type: 'helper-start', id: block.id, parent: helper, role: block.input?.subagent_type, title: block.input?.description })
        }
        const name = block.name.replace(/^mcp__office__/, '').replaceAll('_', ' ')
        onEvent({ type: 'tool', helper, name, detail: describeTool(block.name, block.input) })
      }
    }
    // A helper that works in the background reports its end here, long after its tool call returned.
    if (message.type === 'system' && message.subtype === 'task_notification' && message.tool_use_id) {
      onEvent({ type: 'helper-end', helper: message.tool_use_id })
    }
  }
}

function childEnv() {
  const env = { ...process.env, CLAUDE_AGENT_SDK_CLIENT_APP: 'agent-office' }
  // A stray API key would quietly bill per token instead of using the plan you are signed in with.
  if (env.OFFICE_USE_API_KEY !== '1') delete env.ANTHROPIC_API_KEY
  return env
}

export function createRunner({ root }) {
  const totals = new Map() // session id -> tokens already counted, for work that is picked up again

  return async function run({ kind, model, system, prompt, cwd = root, resume, maxTurns, officeTools = {}, signal, onEvent, onAsk }) {
    const rules = KINDS[kind]
    const abortController = new AbortController()
    const stop = () => abortController.abort()
    signal.addEventListener('abort', stop, { once: true })
    if (signal.aborted) stop()

    let live = emptyTokens()
    const translate = translator((event) => {
      if (event.type === 'tokens') live = event.tokens
      onEvent(event)
    })
    const names = Object.keys(officeTools)
    const stream = query({
      prompt,
      options: {
        cwd,
        model,
        resume,
        maxTurns,
        abortController,
        env: childEnv(),
        systemPrompt: kind === 'talk' ? system : { type: 'preset', preset: 'claude_code', append: system },
        // The repository's own instructions apply; personal plugins, hooks and servers stay out.
        settingSources: kind === 'talk' ? [] : ['project'],
        strictMcpConfig: true,
        mcpServers: names.length ? { office: officeServer(officeTools) } : {},
        tools: rules.tools,
        allowedTools: [...rules.allowed, ...names.map((n) => `mcp__office__${n}`)],
        disallowedTools: NEVER,
        permissionMode: rules.mode ?? 'default',
        canUseTool: async (name, input, context) => {
          if (!rules.asks) return { behavior: 'deny', message: 'Not available for this task. Work with what you can read.' }
          const question = name === 'AskUserQuestion'
          const answer = await onAsk({
            kind: question ? 'question' : 'permission',
            title: question ? 'has a question' : context.title ?? `wants to use ${name}`,
            detail: question ? '' : input.command ?? input.file_path ?? input.url ?? JSON.stringify(input, null, 2),
            questions: question ? input.questions : undefined,
            canRemember: !question && Boolean(context.suggestions?.length),
          })
          if (!answer.allow) return { behavior: 'deny', message: answer.note || 'The owner said no. Find another way, or finish without it and say so.' }
          if (question) return { behavior: 'allow', updatedInput: { ...input, answers: answer.answers ?? {} } }
          return {
            behavior: 'allow',
            updatedInput: input,
            // "For this job" must not outlive the job, so nothing is written to a settings file.
            updatedPermissions: answer.remember ? context.suggestions.map((s) => ({ ...s, destination: 'session' })) : undefined,
          }
        },
      },
    })

    let last = null
    let sessionId = resume
    let text = ''
    try {
      for await (const message of stream) {
        sessionId = message.session_id ?? sessionId
        translate(message)
        if (message.type === 'result') {
          last = message
          if (message.subtype === 'success' && message.result) text = message.result
        }
      }
    } catch (error) {
      if (!last) return { ok: false, text, sessionId, tokens: live, error: plainError(error?.message ?? String(error)) }
    } finally {
      signal.removeEventListener('abort', stop)
    }

    if (!last) return { ok: false, text, sessionId, tokens: live, error: 'The work ended early.' }
    const total = tokensFrom(last.modelUsage)
    const tokens = resume ? minus(total, totals.get(resume) ?? minus(total, live)) : total
    totals.set(sessionId, total)
    const ok = last.subtype === 'success' && !last.is_error
    return { ok, text, sessionId, tokens, error: ok ? null : plainError(last.result ?? last.errors?.join(' ') ?? last.subtype) }
  }
}

export function plainError(raw) {
  if (/error_max_turns|maximum number of turns/i.test(raw)) return 'This took more steps than allowed. You can let it carry on.'
  if (/log ?in|authenticat|signed in|oauth|401/i.test(raw)) return 'Claude is not signed in on this computer. Open a terminal, run "claude", sign in, then try again.'
  if (/limit/i.test(raw)) return `Your Claude plan's limit was reached. ${raw}`
  return raw
}

const WINDOWS = { five_hour: '5-hour limit', seven_day: 'Weekly limit', seven_day_opus: 'Weekly Opus limit', seven_day_sonnet: 'Weekly Sonnet limit' }

export function planFrom(usage, at) {
  const limits = usage?.rate_limits
  if (!usage?.rate_limits_available || !limits) {
    return { available: false, windows: [], note: 'Claude did not report plan limits for this sign-in.', at }
  }
  const row = (name, w) => ({ name, percent: w.utilization_precise ?? w.utilization, resetsAt: w.resets_at ? Date.parse(w.resets_at) : null })
  const windows = Object.entries(WINDOWS).filter(([key]) => limits[key]?.utilization != null).map(([key, name]) => row(name, limits[key]))
  for (const w of limits.model_scoped ?? []) if (w.utilization != null) windows.push(row(`Weekly ${w.display_name} limit`, w))
  return { available: windows.length > 0, plan: usage.subscription_type, windows, at }
}

/** Reads how full the plan's limits are. It opens a session but sends no message, so it uses no tokens. */
export async function readPlan({ root }) {
  let finish
  const quiet = new Promise((resolve) => (finish = resolve))
  const abortController = new AbortController()
  const stream = query({
    prompt: (async function* () {
      await quiet
    })(),
    options: { cwd: root, tools: [], settingSources: [], strictMcpConfig: true, persistSession: false, env: childEnv(), abortController },
  })
  const timer = setTimeout(() => abortController.abort(), 45_000)
  try {
    // The SDK marks this call as experimental. If it goes away, the meter says so and the token budget still works.
    const ask = stream.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET
    if (!ask) return { available: false, windows: [], note: 'This version of Claude does not report plan limits.', at: Date.now() }
    return planFrom(await ask.call(stream, { skipBehaviors: true }), Date.now())
  } finally {
    clearTimeout(timer)
    finish()
    stream.close()
  }
}
