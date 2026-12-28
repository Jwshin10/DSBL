// Stands in for link.js in the browser demo. The office's own rules run for real;
// only Claude, GitHub and the usage numbers are pretend.

import { Office } from './lib/office.mjs'

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const pick = (list) => list[Math.floor(Math.random() * list.length)]

const IDEAS = [
  { title: 'Show how far away the nearest memory is', why: 'People open the app with nothing in range and see only locked icons. A distance gives them a reason to walk.', plan: 'Reuse the distance the map already works out. Show it on the bottom card and update it as they move.', department: 'coding', size: 'small' },
  { title: 'Check how other place apps explain location access', why: 'If someone says no to location, nothing in the app opens. The wording of that first screen matters most.', plan: 'Compare five apps, note when they ask and what they say, and suggest wording.', department: 'research', size: 'small' },
  { title: 'Write three one-line descriptions of the app', why: 'Friends who try it need one sentence that makes sense without a demo.', plan: 'Draft three, each from a different angle, and say who each one is for.', department: 'marketing', size: 'small' },
  { title: 'Add an empty state to the friends list', why: 'With no friends yet, the screen looks broken.', plan: 'A small drawing, one sentence and an invite button, in the retro style.', department: 'coding', size: 'small' },
  { title: 'Find out how accurate phone location is indoors', why: 'Memories open within 10 m, and location can be off by about that much.', plan: 'Collect measured numbers and say whether 10 m is too strict inside buildings.', department: 'research', size: 'medium' },
  { title: 'Plan a first-week test with ten friends', why: 'Nobody outside the team has used it for a whole week.', plan: 'Who to ask, what to watch for, and three questions to ask at the end.', department: 'marketing', size: 'medium' },
]
const REMARKS = {
  vera: [['yes', 'Easy to check. I want to see it with location turned off too.'], ['no', 'The plan skips what happens when it fails.']],
  otis: [['yes', 'Small job, clear payoff.'], ['yes', 'Fine, if it stays this size.'], ['no', 'Nice, but not this week.']],
  june: [['yes', 'I would have wanted this on day one.'], ['yes', 'Vera has a point, but people will feel this one.']],
}
const FILES = ['MapScreen.tsx', 'BottomCard.tsx', 'distance.ts', 'theme.ts', 'SPEC.md', 'FriendsScreen.tsx', 'location.ts']
const DIFF = `diff --git a/mobile/src/features/map/BottomCard.tsx b/mobile/src/features/map/BottomCard.tsx
@@ -41,6 +41,9 @@ export function BottomCard({ nearest }: Props) {
   return (
     <Card>
       <Title>{nearest.name}</Title>
+      <Distance meters={nearest.distance} />
+      {nearest.distance > 100 && <Hint>Walk closer to see it glow</Hint>}
     </Card>`

let percent = 31
let answered = 0

async function run({ kind, prompt, officeTools = {}, signal, onEvent, onAsk }) {
  const tokens = { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 }
  const step = async (ms, event) => {
    await wait(ms * (0.7 + Math.random() * 0.6))
    if (signal.aborted) throw new Error('stopped')
    tokens.input += 300 + Math.floor(Math.random() * 900)
    tokens.output += 150 + Math.floor(Math.random() * 700)
    tokens.cacheWrite += kind === 'talk' ? 900 : 2500 + Math.floor(Math.random() * 5000)
    tokens.cacheRead += kind === 'talk' ? 4000 : 42_000
    onEvent({ type: 'tokens', tokens: { ...tokens } })
    if (event) onEvent(event)
  }
  const tool = (name, detail, helper) => ({ type: 'tool', name, detail, helper })
  const done = (text) => {
    percent = Math.min(99, percent + (tokens.input + tokens.output + tokens.cacheWrite) / 60_000)
    return { ok: true, text, tokens }
  }

  if (officeTools.vote) {
    const ids = [...prompt.matchAll(/Idea (p\d+)/g)].map((m) => m[1])
    const who = prompt.includes('You speak first') ? 'vera' : prompt.includes('Otis on') ? 'june' : 'otis'
    for (const idea of ids) {
      await step(2200)
      const [vote, remark] = pick(REMARKS[who])
      officeTools.vote.run({ idea, vote, remark })
    }
    return done('')
  }
  if (officeTools.start_work) {
    await step(1500)
    const said = prompt.split('The owner says:\n')[1].split('\n\nIf they want')[0]
    if (/\?\s*$/.test(said)) return done('In this demo I only know a few lines. In the real office I look at what everyone is doing and answer you.')
    const department = /market|word|name|post|launch/i.test(said) ? 'marketing' : /research|find out|compare|why/i.test(said) ? 'research' : 'coding'
    officeTools.start_work.run({ title: said.slice(0, 70), brief: said, department })
    return done(`On it! I gave that to ${department}. You will see it on the dock when it is ready.`)
  }
  if (officeTools.sign_off) {
    await step(2000, tool('Read', pick(FILES)))
    await step(2500, tool('Bash', 'git diff main...HEAD'))
    officeTools.sign_off.run({ decision: 'pass', remark: 'Does what was asked. I also tried it with nothing nearby.' })
    return done('')
  }
  if (kind === 'read' && officeTools.pitch_idea) {
    for (const name of ['SPEC.md', pick(FILES), pick(FILES)]) await step(2600, tool('Read', name))
    await step(1500, tool('Grep', 'TODO'))
    const fresh = IDEAS.filter((i) => !prompt.includes(i.title)).slice(0, 2)
    for (const idea of fresh) officeTools.pitch_idea.run(idea)
    return done(fresh.length ? '' : 'I have shown you every idea in this demo.')
  }
  if (kind === 'read') {
    await step(1800, tool('Read', pick(FILES)))
    await step(1800)
    return done('Yes, but keep it under 100 m. Further out the number jumps around too much to be useful.')
  }

  // Building or studying, with helpers
  onEvent({ type: 'thinking' })
  await step(1800, tool('Read', 'SPEC.md'))
  const helpers = [['Explore', 'Find where this belongs'], ['Reviewer', 'Look for what could break']].slice(0, 1 + Math.floor(Math.random() * 2))
  const ids = helpers.map(([role, title]) => {
    const id = crypto.randomUUID()
    onEvent({ type: 'helper-start', id, role, title })
    return id
  })
  const studying = kind === 'study'
  for (let i = 0; i < 5; i++) {
    onEvent({ type: 'step', step: { at: Math.min(3, 1 + Math.floor(i / 2)), of: 3, text: ['Reading what is there', studying ? 'Comparing' : 'Making the change', 'Checking it'][Math.min(2, Math.floor(i / 2))] } })
    await step(2100, studying ? tool(pick(['WebSearch', 'Read']), pick(['location permission wording', 'indoor accuracy study', 'SPEC.md'])) : tool(pick(['Edit', 'Read', 'Bash']), pick([...FILES, 'npm test'])))
    for (const helper of ids) if (Math.random() < 0.8) onEvent(tool(pick(['Grep', 'Read']), pick(FILES), helper))
    if (i === 2 && officeTools.ask_colleague) await officeTools.ask_colleague.run({ who: prompt.includes('report the owner reads') ? 'Ravi' : 'Noor', question: 'Is the distance steady enough to show as a number?' })
    if (i === 3 && !studying && answered++ % 2 === 0) {
      const reply = await onAsk({ kind: 'permission', title: 'wants to run a command', detail: 'npx expo install expo-haptics', canRemember: true })
      if (signal.aborted) throw new Error('stopped')
      if (!reply.allow) onEvent(tool('Edit', 'theme.ts'))
    }
  }
  for (const helper of ids) onEvent({ type: 'helper-end', helper })
  await step(1500)
  return done(studying
    ? '## Short answer\nAsk for location **after** showing one locked memory, not on the first screen.\n\n## Why\n- People agree more often when they can see what it is for.\n- Asking twice is not possible on iPhone, so the first ask has to count.\n\nThis is sample text from the demo, not real research.'
    : 'The bottom card now shows how far away the nearest memory is, and a hint when it is beyond 100 m.\n\n- Checked with the test suite.\n- Please try it outside: walk toward a memory and watch the number.\n\nThis is a sample from the demo. No code was changed.')
}

export function connect({ onState }) {
  let timer = null
  const start = Date.now()
  const office = new Office({
    config: { name: 'Linger HQ', motto: 'Every place remembers', project: 'Linger', about: '', readFirst: [] },
    saved: { settings: { autopilot: true } },
    run,
    workspace: {
      prepare: async () => ({ cwd: '', branch: 'demo' }),
      finish: async () => ({ base: 'main', stat: '', files: 1, diff: DIFF }),
      ship: async () => (await wait(900), { branch: 'demo', url: null }),
      discard: async () => {},
    },
    readPlan: async () => ({ available: true, plan: 'demo', at: Date.now(), windows: [{ name: '5-hour limit', percent, resetsAt: start + 2.6 * 3600_000 }, { name: 'Weekly limit', percent: 18 + percent / 10, resetsAt: start + 4 * 86400_000 }] }),
    onChange: () => (timer ??= setTimeout(() => {
      timer = null
      onState(structuredClone({ ...office.state, demo: true }))
    }, 100)),
  })
  office.refreshPlan()
  setTimeout(() => office.scout().catch(() => {}), 1500)
  setInterval(() => office.tick(), 5000)
  return (body) => office.act(body)
}
