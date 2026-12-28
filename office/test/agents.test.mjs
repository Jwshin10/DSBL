import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { describeTool, planFrom, plainError, translator } from '../lib/agents.mjs'
import { createWorkspace, githubUrl, slug } from '../lib/workspace.mjs'

test('an answer that arrives in pieces is counted once', () => {
  const events = []
  const read = translator((e) => events.push(e))
  const usage = { input_tokens: 10, output_tokens: 1, cache_creation_input_tokens: 5, cache_read_input_tokens: 100 }
  const piece = (content, u) => read({ type: 'assistant', parent_tool_use_id: null, message: { id: 'm1', usage: u, content } })
  piece([{ type: 'thinking' }], usage)
  piece([{ type: 'tool_use', id: 't1', name: 'Read', input: { file_path: 'C:\\app\\src\\Map.tsx' } }], { ...usage, output_tokens: 40 })
  assert.deepEqual(events.filter((e) => e.type === 'tokens').at(-1).tokens, { input: 10, output: 40, cacheWrite: 5, cacheRead: 100 })
  assert.deepEqual(events.at(-1), { type: 'tool', helper: null, name: 'Read', detail: 'Map.tsx' })
})

test('helpers start, act under their own name, and end', () => {
  const events = []
  const read = translator((e) => events.push(e))
  read({ type: 'assistant', parent_tool_use_id: null, message: { id: 'a', content: [{ type: 'tool_use', id: 'h1', name: 'Agent', input: { subagent_type: 'Explore', description: 'Look' } }] } })
  read({ type: 'assistant', parent_tool_use_id: 'h1', message: { id: 'b', content: [{ type: 'tool_use', id: 't', name: 'Grep', input: { pattern: 'x' } }] } })
  read({ type: 'system', subtype: 'task_notification', tool_use_id: 'h1' })
  assert.deepEqual(events.map((e) => [e.type, e.helper ?? e.id]), [['helper-start', 'h1'], ['tool', null], ['tool', 'h1'], ['helper-end', 'h1']].map(([t, h]) => [t, h ?? undefined]))
})

test('speech bubbles name the thing being touched', () => {
  assert.equal(describeTool('WebFetch', { url: 'https://docs.expo.dev/a' }), 'docs.expo.dev')
  assert.equal(describeTool('Bash', { command: 'npm test\nrm x' }), 'npm test')
})

test('plan limits are read, and missing ones are said plainly', () => {
  const plan = planFrom({ rate_limits_available: true, subscription_type: 'max', rate_limits: { five_hour: { utilization: 40, resets_at: '2026-12-28T15:00:00Z' }, seven_day: { utilization: null } } }, 1)
  assert.deepEqual(plan.windows, [{ name: '5-hour limit', percent: 40, resetsAt: Date.parse('2026-12-28T15:00:00Z') }])
  assert.equal(planFrom({ rate_limits_available: false, rate_limits: null }, 1).available, false)
  assert.match(plainError('Authentication error'), /not signed in/)
})

test('branch names and links are safe to use', () => {
  assert.equal(slug('Fix: the "map" & pins!'), 'fix-the-map-pins')
  assert.equal(slug('지도 고치기'), 'work')
  assert.equal(githubUrl('git@github.com:me/app.git'), 'https://github.com/me/app')
  assert.equal(githubUrl('https://github.com/me/app\n'), 'https://github.com/me/app')
  assert.equal(githubUrl('/some/folder'), null)
})

test('a job works in its own copy and only shipping reaches the remote', async (t) => {
  const box = mkdtempSync(path.join(tmpdir(), 'office-'))
  t.after(() => rmSync(box, { recursive: true, force: true }))
  const [remote, root] = [path.join(box, 'remote'), path.join(box, 'repo')]
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim()
  git(box, 'init', '-q', '--bare', '-b', 'main', remote)
  git(box, 'init', '-q', '-b', 'main', root)
  for (const [k, v] of [['user.name', 'T'], ['user.email', 't@example.com']]) git(root, 'config', k, v)
  git(root, 'remote', 'add', 'origin', remote)
  writeFileSync(path.join(root, 'a.txt'), 'one\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'first')
  git(root, 'push', '-q', 'origin', 'main')

  const space = createWorkspace({ root, dataDir: path.join(box, 'data'), base: 'main' })
  const job = { id: 'j1', title: 'Change a', by: 'Ravi', summary: 'Changed.' }
  job.place = await space.prepare(job)
  assert.equal(await space.finish(job), null)
  writeFileSync(path.join(job.place.cwd, 'a.txt'), 'two\n')
  const change = await space.finish(job)
  assert.equal(change.files, 1)
  assert.match(change.diff, /\+two/)
  assert.equal(git(root, 'status', '--porcelain'), '')
  assert.doesNotMatch(git(remote, 'branch'), /office/)
  await space.ship(job)
  assert.match(git(remote, 'branch'), /office\/j1-change-a/)
  assert.equal(git(remote, 'log', '--format=%s', 'main'), 'first')
  assert.ok(!existsSync(job.place.cwd))
})
