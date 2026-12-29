import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { firstNo } from '../lib/agents.mjs'
import { HELPERS, outline, printed, readGuard } from '../lib/reads.mjs'

const long = Array.from({ length: 400 }, (_, i) => (i % 50 ? '  // more' : `export function part${i}() {`)).join('\n')
async function desk() {
  const cwd = await mkdtemp(path.join(tmpdir(), 'reads-'))
  await writeFile(path.join(cwd, 'long.ts'), long)
  for (const n of [1, 2, 3, 4]) await writeFile(path.join(cwd, `short${n}.ts`), 'export const a = 1\n')
  return cwd
}
const why = (answer) => answer.hookSpecificOutput?.permissionDecision === 'deny' && answer.hookSpecificOutput.permissionDecisionReason

test('a long file is read in parts: the first answer says what is where, and asking again gives all of it', async () => {
  const cwd = await desk()
  const guard = readGuard()
  const read = (input) => guard({ tool_name: 'Read', tool_input: { file_path: path.join(cwd, 'long.ts'), ...input }, cwd })
  assert.match(why(await read()), /400 lines[^]*51: export function part50/)
  assert.deepEqual(await read({ offset: 50, limit: 60 }), {})
  assert.deepEqual(await read(), {}, 'nothing is out of reach')
  assert.match(why(await guard({ tool_name: 'Bash', tool_input: { command: 'cat long.ts short1.ts' }, cwd })), /already read long.ts/)
})

test('nobody reads an unchanged file twice, but a changed one and a colleague are fine', async () => {
  const cwd = await desk()
  const guard = readGuard()
  const cat = (command, agent_id) => guard({ tool_name: 'Bash', tool_input: { command }, cwd, agent_id })
  assert.deepEqual(await cat('cat short1.ts short2.ts'), {})
  assert.match(why(await cat('cat short1.ts')), /already read short1.ts/)
  assert.deepEqual(await cat('cat short1.ts', 'helper1'), {})
  await writeFile(path.join(cwd, 'short2.ts'), 'export const b = 22\n')
  assert.deepEqual(await cat('cat ./short2.ts'), {})
})

test('past the limit the office asks if another file is needed', async () => {
  const cwd = await desk()
  const guard = readGuard({ most: 3, helperMost: 1 })
  const cat = (command, agent_id) => guard({ tool_name: 'Bash', tool_input: { command }, cwd, agent_id })
  assert.deepEqual(await cat('cat short[12].ts || cat short1.ts short2.ts short3.ts'), {})
  assert.match(why(await cat('cat short4.ts')), /makes 4 files/)
  assert.deepEqual(await cat('cat short4.ts'), {})
  assert.match(why(await cat('cat short*.ts', 'helper1')), /makes 4 files/)
})

test('work gets two helpers, always the office kind, and helpers get none', async () => {
  const guard = firstNo(async () => ({}), readGuard())
  const start = (agent_id) => guard({ tool_name: 'Agent', tool_input: { prompt: 'x', subagent_type: 'general-purpose' }, agent_id })
  assert.match(why(await start('helper1')), /themselves/)
  for (let i = 0; i < HELPERS; i++) assert.deepEqual((await start()).hookSpecificOutput.updatedInput, { prompt: 'x', subagent_type: 'helper' })
  assert.match(why(await start()), /the most/)
})

test('only files printed whole count, not text that is cut down or written', () => {
  assert.deepEqual(printed('cd mobile && cat src/a.ts "src/b c.ts" 2>/dev/null; echo hi'), ['mobile/src/a.ts', 'mobile/src/b c.ts'])
  assert.deepEqual(printed('cat a.ts | head -20; cat > b.ts'), [])
  assert.deepEqual(printed("cat <<'EOF' > c.ts\ncat a.ts\nEOF"), [])
  assert.deepEqual(printed('sed -n 1,20p a.ts'), [])
  assert.equal(outline(long).length, 8)
})
