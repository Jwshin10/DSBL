import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emptyTokens, Office, spent } from '../lib/office.mjs'

const config = { name: 'Test HQ', project: 'Test', about: '', readFirst: [] }
const tokens = (n) => ({ ...emptyTokens(), input: n, cacheRead: n * 10 })
const until = async (check, what) => {
  for (let i = 0; i < 400; i++) {
    if (check()) return
    await new Promise((r) => setTimeout(r, 10))
  }
  assert.fail(`never happened: ${what}`)
}

/** An office whose agents follow a script instead of thinking. */
function setup({ saved, verdicts = ['pass'], build = async () => {}, percent = 10 } = {}) {
  const calls = []
  const shipped = []
  const run = async (request) => {
    calls.push(request)
    const { officeTools: t = {}, kind } = request
    if (t.vote) for (const [, idea] of request.prompt.matchAll(/Idea (p\d+):/g)) t.vote.run({ idea, vote: 'yes', remark: 'Fine.' })
    else if (t.sign_off) t.sign_off.run({ decision: verdicts.shift() ?? 'pass', remark: 'Name the button.' })
    else if (kind === 'read' && t.pitch_idea) t.pitch_idea.run({ title: 'Fix the map', why: 'w', plan: 'p', department: 'coding', size: 'small' })
    else if (kind === 'build') await build(request)
    return { ok: true, text: 'Done.', sessionId: 's1', tokens: tokens(100) }
  }
  const office = new Office({
    config,
    saved,
    run,
    readPlan: async () => ({ available: true, windows: [{ name: '5-hour limit', percent, resetsAt: Date.now() + 1e6 }] }),
    workspace: {
      prepare: async () => ({ cwd: '/desk', branch: 'office/x' }),
      finish: async () => ({ base: 'abc', stat: 'a | 1', files: 1, diff: '+a' }),
      ship: async (job) => (shipped.push(job.id), { branch: 'office/x', url: 'https://github.com/a/b/pull/1', opened: true }),
      discard: async () => {},
    },
  })
  return { office, calls, shipped }
}

test('an idea goes from the scout to the board to the owner, and nothing is built before approval', async () => {
  const { office, calls } = setup()
  await office.scout()
  const [pitch] = office.state.pitches
  assert.equal(pitch.status, 'open')
  assert.equal(pitch.votes.length, 3)
  assert.equal(office.state.jobs.length, 0)
  assert.ok(!calls.some((c) => c.kind === 'build'))
})

test('approved work is built, checked and left on the dock until the owner signs off', async () => {
  const { office, shipped } = setup()
  await office.scout()
  office.approve({ id: office.state.pitches[0].id })
  const [job] = office.state.jobs
  await until(() => job.status === 'ready', 'ready')
  assert.deepEqual(shipped, [])
  await office.ship({ id: job.id })
  assert.equal(job.status, 'shipped')
  assert.deepEqual(shipped, [job.id])
  assert.equal(office.state.stars, 1)
  assert.throws(() => office.approve({ id: office.state.pitches[0].id }), /no longer open/)
})

test('every finished piece of work is added to the meter, with cache re-reads apart', async () => {
  const { office } = setup()
  office.addJob({ title: 'A', brief: 'b', dept: 'coding' })
  await until(() => office.state.jobs[0].status === 'ready', 'ready')
  assert.equal(spent(office.today()), 200) // the builder and the check
  assert.equal(office.today().cacheRead, 2000)
  assert.equal(office.today().byDept.coding, 100)
  assert.equal(office.state.usage.log.length, 2)
})

test('the board can send work back once, then the owner decides', async () => {
  const { office, calls } = setup({ verdicts: ['send_back', 'send_back'] })
  office.addJob({ title: 'A', brief: 'b', dept: 'coding' })
  const [job] = office.state.jobs
  await until(() => job.status === 'ready', 'ready')
  const builds = calls.filter((c) => c.kind === 'build')
  assert.equal(builds.length, 2)
  assert.equal(builds[1].resume, 's1')
  assert.match(builds[1].prompt, /Name the button/)
  assert.equal(job.check.decision, 'send_back')
})

test('work waits when the daily budget is gone, and starts when it is raised', async () => {
  const { office } = setup()
  office.setting({ dailyBudget: 50_000 })
  office.today().input = 60_000
  office.addJob({ title: 'A', brief: 'b', dept: 'coding' })
  assert.equal(office.state.jobs[0].status, 'queued')
  assert.match(office.state.hold, /budget/)
  await assert.rejects(office.scout(), /budget/)
  office.setting({ dailyBudget: 1_000_000 })
  await until(() => office.state.jobs[0].status === 'ready', 'ready')
})

test('a nearly full Claude plan stops new work', async () => {
  const { office } = setup({ percent: 90 })
  await office.refreshPlan()
  office.addJob({ title: 'A', brief: 'b', dept: 'coding' })
  assert.equal(office.state.jobs[0].status, 'queued')
  assert.match(office.state.hold, /5-hour limit is 90% used/)
})

test('a helper joins while it works and leaves after', async () => {
  let during
  const { office } = setup({
    build: async ({ onEvent }) => {
      onEvent({ type: 'helper-start', id: 'h1', role: 'Explore', title: 'Look' })
      onEvent({ type: 'tool', helper: 'h1', name: 'Read', detail: 'a.ts' })
      during = structuredClone(office.state.staff.at(-1))
      onEvent({ type: 'helper-end', helper: 'h1' })
    },
  })
  const people = office.state.staff.length
  office.addJob({ title: 'A', brief: 'b', dept: 'coding' })
  await until(() => office.state.jobs[0].status === 'ready', 'ready')
  assert.equal(during.bossId, 'ravi')
  assert.equal(during.activity, 'Read: a.ts')
  assert.equal(office.state.staff.length, people)
})

test('a permission question waits for the owner, and stopping the work answers no', async () => {
  const replies = []
  const { office } = setup({ build: async ({ onAsk }) => replies.push(await onAsk({ kind: 'permission', title: 'wants to run', detail: 'x' })) })
  office.addJob({ title: 'A', brief: 'b', dept: 'coding' })
  await until(() => office.state.asks.length === 1, 'asked')
  assert.equal(office.person('ravi').status, 'waiting')
  office.answer({ id: office.state.asks[0].id, allow: 'yes' }) // only a real true counts
  await until(() => office.state.jobs[0].status === 'ready', 'ready')
  assert.equal(replies[0].allow, false)

  office.addJob({ title: 'B', brief: 'b', dept: 'coding' })
  await until(() => office.state.asks.length === 1, 'asked again')
  office.stop({ id: office.state.jobs[0].id })
  await until(() => office.state.jobs[0].status === 'stopped', 'stopped')
  assert.equal(office.state.asks.length, 0)
  assert.equal(replies[1].allow, false)
})

test('work that was under way when the office closed waits to be carried on', () => {
  const { office } = setup({ saved: { nextId: 9, jobs: [{ id: 'j1', title: 'A', status: 'working', notes: [], tokens: emptyTokens() }], pitches: [{ id: 'p1', status: 'board', votes: [] }] } })
  assert.equal(office.state.jobs[0].status, 'stopped')
  assert.equal(office.state.pitches[0].status, 'open')
})

test('no more jobs run at once than allowed', async () => {
  let open
  const gate = new Promise((r) => (open = r))
  const { office } = setup({ build: () => gate })
  for (const title of ['A', 'B', 'C']) office.addJob({ title, brief: 'b', dept: 'coding' })
  assert.deepEqual(office.state.jobs.map((j) => j.status).sort(), ['queued', 'working', 'working'])
  open()
  await until(() => office.state.jobs.every((j) => j.status === 'ready'), 'all ready')
})

test('the page can only ask for known actions', async () => {
  const { office } = setup()
  await assert.rejects(office.act({ type: 'constructor' }), /Unknown action/)
  await assert.rejects(office.act({ type: 'runAs' }), /Unknown action/)
})
