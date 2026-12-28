// The office itself: who is doing what, and what happens next.
// Nothing here touches the disk, the network or Claude. Those arrive as `run`, `workspace`
// and `readPlan`, so the browser demo and the tests use this same file with stand-ins.

import { DEPARTMENTS, STAFF, TEMP_NAMES } from './staff.mjs'
import * as prompts from './prompts.mjs'

const MINUTE = 60_000
const KEEP = { chat: 120, log: 200, pitches: 80, jobs: 60, days: 30 }
const SIZES = ['small', 'medium', 'large']

export const DEFAULT_SETTINGS = {
  autopilot: false, // turned on by the welcome screen, so nothing is spent before the owner says so
  scoutHours: 4,
  maxOpenPitches: 6,
  maxJobs: 2,
  dailyBudget: 2_000_000,
  stopAtPlanPercent: 80,
  models: { builder: 'sonnet', scout: 'sonnet', talk: 'haiku' },
}

const LIMITS = { scoutHours: [1, 48], maxOpenPitches: [1, 20], maxJobs: [1, 6], dailyBudget: [50_000, 100_000_000], stopAtPlanPercent: [10, 100] }

export const emptyTokens = () => ({ input: 0, output: 0, cacheWrite: 0, cacheRead: 0 })
/** The tokens that count toward the budget. Re-read cache is far cheaper, so it is shown apart. */
export const spent = (t) => t.input + t.output + t.cacheWrite

export function dayKey(ms) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const clip = (text, max) => {
  const t = String(text ?? '').trim()
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

export class Office {
  constructor({ config, run, workspace, readPlan, saved, onChange = () => {}, now = Date.now }) {
    Object.assign(this, { config, run, workspace, readPlan, onChange, now })
    this.stops = new Map() // staff id -> AbortController
    this.answers = new Map() // ask id -> resolve
    this.live = new Map() // staff id -> tokens so far in the current run
    this.state = this.restore(saved)
  }

  restore(saved) {
    const settings = { ...DEFAULT_SETTINGS, ...saved?.settings, models: { ...DEFAULT_SETTINGS.models, ...saved?.settings?.models } }
    const state = {
      name: this.config.name,
      motto: this.config.motto,
      project: this.config.project,
      settings,
      nextId: saved?.nextId ?? 1,
      stars: saved?.stars ?? 0,
      lens: saved?.lens ?? 0,
      lastScoutAt: saved?.lastScoutAt ?? 0,
      pitches: saved?.pitches ?? [],
      jobs: saved?.jobs ?? [],
      chat: saved?.chat ?? [],
      asks: [],
      usage: { days: saved?.usage?.days ?? {}, log: saved?.usage?.log ?? [], plan: null, live: 0 },
      hold: null,
      staff: STAFF.map((s) => ({ ...s, status: 'idle', task: '', activity: '', since: this.now() })),
    }
    // Work that was under way when the office closed can be picked up again, but only when asked.
    for (const job of state.jobs) {
      if (['working', 'review', 'queued'].includes(job.status)) {
        job.status = 'stopped'
        job.problem = 'The office closed while this was under way.'
      }
    }
    for (const pitch of state.pitches) if (pitch.status === 'board') pitch.status = 'open'
    return state
  }

  /** What is written to disk. People and open questions are rebuilt on start. */
  toSave() {
    const { settings, nextId, stars, lens, lastScoutAt, pitches, jobs, chat, usage } = this.state
    return { settings, nextId, stars, lens, lastScoutAt, pitches, jobs, chat, usage: { days: usage.days, log: usage.log } }
  }

  changed() {
    this.state.usage.live = [...this.live.values()].reduce((sum, t) => sum + spent(t), 0)
    this.state.nextScoutAt = this.state.lastScoutAt + this.state.settings.scoutHours * 60 * MINUTE
    this.onChange(this.state)
  }

  id(prefix) {
    return `${prefix}${this.state.nextId++}`
  }

  person(id) {
    return this.state.staff.find((s) => s.id === id)
  }

  set(person, patch) {
    if (patch.status && patch.status !== person.status) person.since = this.now()
    Object.assign(person, patch)
    this.changed()
  }

  say(from, text, to = null) {
    const line = { id: this.id('c'), at: this.now(), from, to, text: clip(text, 4000) }
    this.state.chat.push(line)
    this.state.chat.splice(0, this.state.chat.length - KEEP.chat)
    const person = this.person(from)
    if (person) person.say = { text: clip(text, 90), at: line.at }
    this.changed()
  }

  // ---- Usage ----------------------------------------------------------------

  today() {
    const { days } = this.state.usage
    const key = dayKey(this.now())
    if (!days[key]) {
      days[key] = { ...emptyTokens(), runs: 0, byDept: {} }
      for (const old of Object.keys(days).sort().slice(0, -KEEP.days)) delete days[old]
    }
    return days[key]
  }

  /** Adds one finished piece of work to the meter. */
  meter(person, title, tokens, ok) {
    const day = this.today()
    for (const key of Object.keys(emptyTokens())) day[key] += tokens[key] ?? 0
    day.runs += 1
    day.byDept[person.dept] = (day.byDept[person.dept] ?? 0) + spent(tokens)
    const { log } = this.state.usage
    log.unshift({ id: this.id('u'), at: this.now(), who: person.name, dept: person.dept, title: clip(title, 90), tokens, ok })
    log.splice(KEEP.log)
  }

  async refreshPlan() {
    try {
      this.state.usage.plan = await this.readPlan()
    } catch (error) {
      this.state.usage.plan = { available: false, windows: [], note: clip(error?.message ?? error, 200), at: this.now() }
    }
    this.changed()
    this.pump()
  }

  /** Why no new work may start right now, or null when it may. */
  spendingBlock() {
    const { dailyBudget, stopAtPlanPercent } = this.state.settings
    if (spent(this.today()) + [...this.live.values()].reduce((s, t) => s + spent(t), 0) >= dailyBudget) {
      return "Today's token budget is used up. Work goes on tomorrow, or when you raise the budget."
    }
    const full = (this.state.usage.plan?.windows ?? []).find((w) => w.percent >= stopAtPlanPercent && !(w.resetsAt && w.resetsAt <= this.now()))
    if (full) return `Your ${full.name.toLowerCase()} is ${Math.round(full.percent)}% used, past the ${stopAtPlanPercent}% stop line.`
    return null
  }

  // ---- Running one agent ----------------------------------------------------

  async whenFree(person, giveUp = () => false) {
    while (person.status !== 'idle' && !giveUp()) await new Promise((r) => setTimeout(r, 300))
  }

  async runAs(person, { title, activity = '', status = 'thinking', job = null, ...request }) {
    const stop = new AbortController()
    this.stops.set(person.id, stop)
    this.live.set(person.id, emptyTokens())
    this.set(person, { status, task: title, activity, jobId: job?.id ?? null, model: request.model, tools: 0 })
    const helpers = new Map()
    let result
    try {
      result = await this.run({
        ...request,
        signal: stop.signal,
        onEvent: (event) => this.onAgentEvent(person, helpers, status, event),
        onAsk: (ask) => this.ask(person, job, ask, stop.signal),
      })
    } catch (error) {
      result = { ok: false, text: '', error: clip(error?.message ?? error, 400), tokens: this.live.get(person.id) }
    }
    if (stop.signal.aborted) result = { ...result, ok: false, stopped: true, error: 'Stopped by you.' }
    for (const helper of helpers.values()) this.leave(helper)
    this.stops.delete(person.id)
    this.live.delete(person.id)
    this.meter(person, title, result.tokens ?? emptyTokens(), result.ok)
    this.set(person, { status: 'idle', task: '', activity: '', jobId: null, step: null })
    this.refreshPlan()
    return result
  }

  onAgentEvent(person, helpers, busy, event) {
    const actor = event.helper ? helpers.get(event.helper) : person
    if (event.type === 'tokens') {
      this.live.set(person.id, event.tokens)
      this.changed()
    } else if (event.type === 'helper-start') {
      const boss = helpers.get(event.parent) ?? person
      helpers.set(event.id, this.hire({ dept: person.dept, role: event.role || 'Helper', task: event.title, bossId: boss.id, jobId: person.jobId }))
    } else if (event.type === 'helper-end') {
      if (actor) {
        helpers.delete(event.helper)
        this.leave(actor)
      }
    } else if (actor && actor.status !== 'waiting') {
      if (event.type === 'tool') {
        const status = busy === 'scouting' || busy === 'meeting' ? busy : 'working'
        this.set(actor, { status, activity: `${event.name}: ${clip(event.detail, 80)}`, tools: (actor.tools ?? 0) + 1 })
      }
      if (event.type === 'thinking' && busy !== 'scouting' && busy !== 'meeting') this.set(actor, { status: 'thinking' })
      if (event.type === 'step') this.set(actor, { step: event.step })
    }
  }

  hire({ dept, role, task = '', bossId = null, jobId = null }) {
    const taken = new Set(this.state.staff.map((s) => s.name))
    const id = this.id('t')
    const name = TEMP_NAMES.find((n) => !taken.has(n)) ?? `Temp ${id.slice(1)}`
    const person = { id, name, role: clip(role, 30), dept, trait: 'focused', temp: true, bossId, jobId, status: 'thinking', task: clip(task, 120), activity: '', tools: 0, since: this.now() }
    this.state.staff.push(person)
    this.changed()
    return person
  }

  leave(person) {
    this.state.staff = this.state.staff.filter((s) => s.id !== person.id)
    this.changed()
  }

  // ---- Asking the owner -----------------------------------------------------

  ask(person, job, { kind, title, detail, questions, canRemember }, signal) {
    const ask = { id: this.id('a'), at: this.now(), staffId: person.id, who: person.name, jobId: job?.id ?? null, kind, title: clip(title, 200), detail: clip(detail, 4000), questions, canRemember }
    const before = person.status
    this.state.asks.push(ask)
    this.set(person, { status: 'waiting' })
    return new Promise((resolve) => {
      const settle = (answer) => {
        if (!this.answers.delete(ask.id)) return
        this.state.asks = this.state.asks.filter((a) => a.id !== ask.id)
        if (this.person(person.id) && !this.state.asks.some((a) => a.staffId === person.id)) this.set(person, { status: before })
        else this.changed()
        resolve(answer)
      }
      this.answers.set(ask.id, settle)
      signal.addEventListener('abort', () => settle({ allow: false, note: 'The work was stopped.' }), { once: true })
      if (signal.aborted) settle({ allow: false, note: 'The work was stopped.' })
    })
  }

  answer({ id, allow, remember, answers, note }) {
    const settle = this.answers.get(id)
    if (!settle) throw new Error('That question is already settled.')
    settle({ allow: allow === true, remember: remember === true, answers, note: clip(note, 1000) })
  }

  // ---- Ideas ----------------------------------------------------------------

  openPitches() {
    return this.state.pitches.filter((p) => p.status === 'open' || p.status === 'board')
  }

  pitchTool(person, collected) {
    return {
      about: 'Put one idea for new work in front of the board and the owner.',
      fields: {
        title: { type: 'text', max: 90, about: 'What to do, starting with a verb' },
        why: { type: 'text', max: 400, about: 'What the owner or the users get, and the evidence' },
        plan: { type: 'text', max: 900, about: 'How it would be done' },
        department: { type: 'choice', values: Object.keys(DEPARTMENTS) },
        size: { type: 'choice', values: SIZES },
      },
      run: ({ title, why, plan, department, size }) => {
        if (collected.length >= 3) return 'That is enough ideas for one round.'
        const pitch = { id: this.id('p'), at: this.now(), by: person.name, title: clip(title, 90), why: clip(why, 400), plan: clip(plan, 900), dept: department, size, status: 'board', votes: [] }
        this.state.pitches.unshift(pitch)
        this.trim('pitches', (p) => p.status === 'approved' || p.status === 'dismissed')
        collected.push(pitch)
        this.changed()
        return 'Noted. The board will look at it.'
      },
    }
  }

  trim(list, done) {
    const items = this.state[list]
    for (let i = items.length - 1; i >= 0 && items.length > KEEP[list]; i--) if (done(items[i])) items.splice(i, 1)
  }

  async scout() {
    const theo = this.person('theo')
    if (this.scouting) throw new Error('Theo is already out looking for ideas.')
    const block = this.spendingBlock()
    if (block) throw new Error(block)
    this.scouting = true
    const { state } = this
    const lens = Object.keys(DEPARTMENTS)[state.lens++ % 3]
    state.lastScoutAt = this.now()
    const collected = []
    try {
      const result = await this.runAs(theo, {
        title: `Looking for ideas: ${DEPARTMENTS[lens].name.toLowerCase()}`,
        status: 'scouting',
        kind: 'read',
        model: state.settings.models.scout,
        system: prompts.persona(theo, this.config),
        prompt: prompts.scoutPrompt({ config: this.config, lens, past: state.pitches.slice(0, 40) }),
        maxTurns: 40,
        officeTools: { pitch_idea: this.pitchTool(theo, collected) },
      })
      if (!result.ok && !result.stopped) this.say('theo', `I had to stop looking: ${result.error}`)
      else if (!collected.length && result.ok) this.say('theo', result.text || 'Nothing worth your time today.')
      await this.boardMeeting(collected)
    } finally {
      this.scouting = false
      this.changed()
    }
  }

  async boardMeeting(pitches) {
    if (!pitches.length) return
    // One meeting at a time: the directors can only sit at one table.
    const before = this.meeting ?? Promise.resolve()
    const mine = before.then(() => this.holdMeeting(pitches))
    this.meeting = mine.catch(() => {})
    return mine
  }

  async holdMeeting(pitches) {
    const remarks = []
    const board = this.state.staff.filter((s) => s.dept === 'board')
    for (const director of board) {
      if (this.spendingBlock()) break
      const vote = {
        about: 'Give your view on one idea.',
        fields: {
          idea: { type: 'choice', values: pitches.map((p) => p.id) },
          vote: { type: 'choice', values: ['yes', 'no'] },
          remark: { type: 'text', max: 200 },
        },
        run: ({ idea, vote, remark }) => {
          const pitch = pitches.find((p) => p.id === idea)
          if (pitch.votes.some((v) => v.id === director.id)) return 'You already voted on that one.'
          pitch.votes.push({ id: director.id, who: director.name, vote, remark })
          remarks.push(`${director.name} on ${idea}: ${vote}. ${remark}`)
          this.say(director.id, remark, 'board')
          return 'Vote taken.'
        },
      }
      await this.whenFree(director)
      await this.runAs(director, {
        title: 'Board meeting',
        status: 'meeting',
        kind: 'talk',
        model: this.state.settings.models.talk,
        system: prompts.persona(director, this.config),
        prompt: prompts.boardPrompt({ pitches, remarks }),
        maxTurns: 6,
        officeTools: { vote },
      })
    }
    for (const pitch of pitches) if (pitch.status === 'board') pitch.status = 'open'
    this.say('theo', pitches.length === 1 ? 'I have an idea for you.' : `I have ${pitches.length} ideas for you.`, 'owner')
  }

  approve({ id, note }) {
    const pitch = this.state.pitches.find((p) => p.id === id && p.status !== 'approved')
    if (!pitch) throw new Error('That idea is no longer open.')
    pitch.status = 'approved'
    const brief = `Why: ${pitch.why}\n\nPlan: ${pitch.plan}`
    this.addJob({ title: pitch.title, brief, dept: pitch.dept, notes: note ? [`From the owner: ${clip(note, 1000)}`] : [] })
  }

  dismiss({ id }) {
    const pitch = this.state.pitches.find((p) => p.id === id)
    if (!pitch || pitch.status === 'approved') throw new Error('That idea is no longer open.')
    pitch.status = 'dismissed'
    this.changed()
  }

  // ---- Jobs -----------------------------------------------------------------

  job(id) {
    const job = this.state.jobs.find((j) => j.id === id)
    if (!job) throw new Error('That piece of work is gone.')
    return job
  }

  addJob({ title, brief, dept, notes = [] }) {
    const job = { id: this.id('j'), at: this.now(), title: clip(title, 120), brief: clip(brief, 8000), dept, notes, status: 'queued', rounds: 0, tokens: emptyTokens() }
    this.state.jobs.unshift(job)
    this.trim('jobs', (j) => ['shipped', 'filed', 'binned'].includes(j.status))
    this.changed()
    this.pump()
    return job
  }

  /** Starts queued work while there is room for it. */
  pump() {
    const { jobs, settings } = this.state
    const queued = jobs.filter((j) => j.status === 'queued').reverse()
    const block = this.spendingBlock()
    this.state.hold = block
    if (!block) {
      for (const job of queued) {
        if (jobs.filter((j) => j.status === 'working' || j.status === 'review').length >= settings.maxJobs) break
        this.work(job).catch((error) => this.fail(job, error))
      }
    }
    this.changed()
  }

  fail(job, error) {
    job.status = 'failed'
    job.problem = clip(error?.message ?? error, 400)
    this.say('mina', `"${job.title}" ran into trouble: ${job.problem}`, 'owner')
    this.pump()
  }

  async work(job) {
    job.status = 'working'
    job.problem = null
    job.stopWanted = false
    const desk = this.state.staff.filter((s) => s.dept === job.dept && !s.bossId)
    const person = desk.find((s) => s.id === job.staffId && s.status === 'idle') ?? desk.find((s) => s.status === 'idle') ?? this.hire({ dept: job.dept, role: 'Extra hands' })
    // Take the desk now, so work that starts in the same moment goes to someone else.
    this.set(person, { status: 'thinking', task: job.title, jobId: job.id })
    job.staffId = person.id
    job.by = person.name
    try {
      if (job.dept === 'coding') job.place = await this.workspace.prepare(job)
      const result = await this.runAs(person, {
        title: job.title,
        job,
        kind: job.dept === 'coding' ? 'build' : 'study',
        model: this.state.settings.models.builder,
        system: prompts.persona(person, this.config),
        prompt: job.sessionId ? this.followUp(job) : prompts.jobPrompt({ config: this.config, job }),
        cwd: job.place?.cwd,
        resume: job.sessionId,
        maxTurns: 150,
        officeTools: { ask_colleague: this.colleagueTool(person, job), pitch_idea: this.pitchTool(person, (job.extraIdeas = [])) },
      })
      this.addTokens(job, result.tokens)
      job.sessionId = result.sessionId ?? job.sessionId
      const extra = job.extraIdeas
      delete job.extraIdeas
      this.boardMeeting(extra).catch(() => {})
      if (result.stopped) {
        job.status = 'stopped'
        job.problem = 'You stopped this.'
        return
      }
      if (!result.ok) throw new Error(result.error || 'The work ended without an answer.')
      job.rounds += 1
      job.summary = clip(result.text, 6000)
      const change = job.dept === 'coding' ? await this.workspace.finish(job) : null
      job.change = change
      job.report = change ? null : clip(result.text, 12000)
      await this.review(job)
    } finally {
      if (person.temp) this.leave(person)
      else if (person.status === 'thinking' && !this.stops.has(person.id)) this.set(person, { status: 'idle', task: '', jobId: null })
      this.pump()
    }
  }

  followUp(job) {
    return `Back to "${job.title}". ${job.notes.at(-1) ?? 'Please carry on from where you stopped.'}\nFinish with the same kind of note to the owner as before.`
  }

  addTokens(job, tokens) {
    for (const key of Object.keys(job.tokens)) job.tokens[key] += tokens?.[key] ?? 0
  }

  async review(job) {
    job.status = 'review'
    const vera = this.person('vera')
    await this.whenFree(vera, () => job.stopWanted)
    if (job.stopWanted) {
      job.status = 'stopped'
      job.problem = 'You stopped this before the check.'
      return
    }
    let verdict = null
    const result = await this.runAs(vera, {
      title: `Checking: ${job.title}`,
      job,
      kind: 'read',
      model: this.state.settings.models.builder,
      system: prompts.persona(vera, this.config),
      prompt: prompts.reviewPrompt({ job, change: job.change }),
      cwd: job.place?.cwd,
      maxTurns: 30,
      officeTools: {
        sign_off: {
          about: 'Give your decision on this work.',
          fields: { decision: { type: 'choice', values: ['pass', 'send_back'] }, remark: { type: 'text', max: 1200 } },
          run: (v) => {
            verdict = v
            return 'Thank you.'
          },
        },
      },
    })
    this.addTokens(job, result.tokens)
    if (result.stopped) {
      job.status = 'stopped'
      job.problem = 'You stopped this during the check.'
      return
    }
    job.check = verdict ? { by: 'Vera', ...verdict } : { by: 'Vera', decision: 'none', remark: result.error ? `The check did not finish: ${result.error}` : 'The check ended without a decision.' }
    // One automatic round of fixes. After that the owner decides, so two agents can't go back and forth forever.
    if (verdict?.decision === 'send_back' && job.rounds < 2) {
      this.say('vera', `${job.by}, one more pass please: ${verdict.remark}`, job.staffId)
      job.notes.push(`From Vera, who checked it: ${verdict.remark}`)
      job.status = 'queued'
      return
    }
    job.status = 'ready'
    job.readyAt = this.now()
    this.say('gus', `"${job.title}" is on the dock, ready for you.`, 'owner')
    this.scoutSoon()
  }

  colleagueTool(person, job) {
    let left = 3
    const others = STAFF.filter((s) => DEPARTMENTS[s.dept] && s.id !== person.id)
    return {
      about: `Ask a colleague a question and hear their answer. ${others.map((s) => `${s.name}: ${s.role}`).join('; ')}.`,
      fields: { who: { type: 'choice', values: others.map((s) => s.name) }, question: { type: 'text', max: 800 } },
      run: async ({ who, question }) => {
        if (left-- <= 0) return 'You have asked enough for one assignment. Use your own judgment now.'
        const other = this.person(others.find((s) => s.name === who)?.id)
        if (!other) return 'Nobody by that name is around.'
        this.say(person.id, question, other.id)
        if (other.status !== 'idle') {
          this.say(other.id, 'Busy right now, sorry!', person.id)
          return `${who} is busy with other work. Carry on without them.`
        }
        const answer = await this.runAs(other, {
          title: `Helping ${person.name}`,
          kind: 'read',
          model: this.state.settings.models.talk,
          system: prompts.persona(other, this.config),
          prompt: prompts.colleaguePrompt({ from: person, question, job }),
          cwd: job.place?.cwd,
          maxTurns: 12,
        })
        if (!answer.ok) return `${who} could not answer: ${answer.error}`
        this.say(other.id, answer.text, person.id)
        return answer.text
      },
    }
  }

  stop({ id }) {
    const job = this.job(id)
    if (job.status === 'queued') {
      job.status = 'stopped'
      job.problem = 'You stopped this before it began.'
      return this.changed()
    }
    job.stopWanted = true
    for (const person of this.state.staff) if (person.jobId === id) this.stops.get(person.id)?.abort()
  }

  resume({ id }) {
    const job = this.job(id)
    if (!['stopped', 'failed'].includes(job.status)) throw new Error('That work is not stopped.')
    job.status = 'queued'
    this.pump()
  }

  sendBack({ id, note }) {
    const job = this.job(id)
    if (job.status !== 'ready') throw new Error('That work is not on the dock.')
    if (!note?.trim()) throw new Error('Say what should change.')
    job.notes.push(`From the owner: ${clip(note, 2000)}`)
    job.status = 'queued'
    this.pump()
  }

  /** The owner signs off. Code goes to GitHub as a pull request; it is never merged from here. */
  async ship({ id }) {
    const job = this.job(id)
    if (job.status !== 'ready') throw new Error('That work is not on the dock.')
    if (job.change) {
      job.status = 'shipping'
      this.changed()
      try {
        job.shipped = await this.workspace.ship(job)
        job.status = 'shipped'
      } catch (error) {
        job.status = 'ready'
        job.problem = clip(error?.message ?? error, 400)
        this.changed()
        throw error
      }
    } else {
      job.status = 'filed'
      if (job.place) await this.workspace.discard(job)
    }
    job.problem = null
    this.state.stars += 1
    this.say('gus', job.change ? 'Out the door!' : 'Filed in the cabinet.')
  }

  async bin({ id }) {
    const job = this.job(id)
    if (!['ready', 'stopped', 'failed'].includes(job.status)) throw new Error('Stop the work first.')
    if (job.place) await this.workspace.discard(job)
    job.status = 'binned'
    this.changed()
  }

  // ---- The front desk -------------------------------------------------------

  async talk({ text }) {
    const message = clip(text, 4000)
    if (!message) throw new Error('Say something first.')
    this.say('owner', message, 'mina')
    // One visitor at a time, in the order they spoke.
    this.desk = (this.desk ?? Promise.resolve()).then(() => this.receive(message)).catch(() => {})
  }

  async receive(message) {
    const mina = this.person('mina')
    const { state } = this
    const status = [
      ...state.staff.filter((s) => s.status !== 'idle').map((s) => `${s.name} (${s.dept}) is ${s.status}: ${s.task}`),
      ...state.jobs.filter((j) => !['shipped', 'filed', 'binned'].includes(j.status)).map((j) => `Work ${j.id} [${j.status}] ${j.title}`),
      ...this.openPitches().map((p) => `Open idea: ${p.title}`),
      state.hold ? `On hold: ${state.hold}` : '',
    ].filter(Boolean).join('\n') || 'Quiet. Nobody is working.'
    const history = state.chat.filter((c) => c.from === 'owner' || c.to === 'owner').slice(-9, -1).map((c) => `${c.from}: ${clip(c.text, 300)}`).join('\n') || 'None yet.'
    const result = await this.runAs(mina, {
      title: 'Talking with you',
      kind: 'talk',
      model: state.settings.models.talk,
      system: prompts.persona(mina, this.config),
      prompt: prompts.frontDeskPrompt({ config: this.config, status, history, message }),
      maxTurns: 8,
      officeTools: {
        start_work: {
          about: 'Give a piece of work to a department.',
          fields: { title: { type: 'text', max: 120 }, brief: { type: 'text', max: 6000 }, department: { type: 'choice', values: Object.keys(DEPARTMENTS) } },
          run: ({ title, brief, department }) => {
            this.addJob({ title, brief: `${brief}\n\nThe owner's own words: ${message}`, dept: department })
            return state.hold ? `Queued, but on hold. ${state.hold}` : 'Handed over.'
          },
        },
        send_scout: {
          about: 'Send Theo to look for ideas.',
          fields: {},
          run: () => {
            if (this.scouting) return 'Theo is already looking.'
            const block = this.spendingBlock()
            if (block) return block
            this.scout().catch(() => {})
            return 'Theo is on his way.'
          },
        },
      },
    })
    this.say('mina', result.ok ? result.text || 'Done!' : `Sorry, I could not do that: ${result.error}`, 'owner')
  }

  // ---- Autopilot ------------------------------------------------------------

  /** After finished work Theo looks for more, but not more than once in half an hour. */
  scoutSoon() {
    if (this.now() - this.state.lastScoutAt > 30 * MINUTE) this.scoutDue = true
  }

  tick() {
    this.pump()
    const { settings, lastScoutAt, hold } = this.state
    if (!settings.autopilot || hold || this.scouting || this.openPitches().length >= settings.maxOpenPitches) return
    if (this.scoutDue || this.now() - lastScoutAt >= settings.scoutHours * 60 * MINUTE) {
      this.scoutDue = false
      this.scout().catch(() => {})
    }
  }

  setting(patch) {
    const { settings } = this.state
    if (typeof patch.autopilot === 'boolean') settings.autopilot = patch.autopilot
    for (const [key, [low, high]] of Object.entries(LIMITS)) {
      if (patch[key] === undefined) continue
      const value = Number(patch[key])
      if (!Number.isFinite(value)) throw new Error('That needs to be a number.')
      settings[key] = Math.min(high, Math.max(low, Math.round(value)))
    }
    for (const role of Object.keys(settings.models)) {
      const model = patch.models?.[role]
      if (model !== undefined && ['haiku', 'sonnet', 'opus'].includes(model)) settings.models[role] = model
    }
    this.pump()
  }

  /** Everything the page can ask for. */
  async act({ type, ...body }) {
    const actions = ['talk', 'scout', 'approve', 'dismiss', 'answer', 'stop', 'resume', 'sendBack', 'ship', 'bin', 'setting', 'refreshPlan']
    if (!actions.includes(type)) throw new Error('Unknown action.')
    if (type === 'scout') {
      const round = this.scout()
      // Say at once if he can't go; otherwise don't make the page wait for the whole round.
      return Promise.race([round, new Promise((r) => setTimeout(r, 50))]).then(() => round.catch(() => {}) && undefined)
    }
    await this[type](body)
  }
}
