// The page: meters, panels and dialogs around the office floor. It shows what the office says and
// sends back what the owner decides. Everything written by an agent is put in as text, never as HTML.

import { portrait } from './people.js'
import { createScene, REWARDS } from './scene.js'
import { connect } from './link.js'

const $ = (id) => document.getElementById(id)
const dialog = $('dialog')
let state = null
let act = async () => {}
let tab = 'ideas'
let sound = false
let audio = null
let trouble = ''

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value)
    else if (key === 'class') node.className = value
    else if (key in node) node[key] = value
    else node.setAttribute(key, value)
  }
  node.append(...children.flat().filter((c) => c != null && c !== false))
  return node
}

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
const count = (n) => compact.format(n)
const spent = (t) => t.input + t.output + t.cacheWrite
const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const when = (ms) => (new Date(ms).toDateString() === new Date().toDateString() ? clock(ms) : `${new Date(ms).toLocaleDateString([], { weekday: 'short' })} ${clock(ms)}`)
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
const DEPTS = { front: 'Front desk', ideas: 'Ideas', board: 'Board', coding: 'Coding', research: 'Research', marketing: 'Marketing', dock: 'Shipping' }
const STATUS = { idle: 'Free', thinking: 'Thinking', working: 'Working', scouting: 'Looking around', meeting: 'In a meeting', waiting: 'Needs you' }
const JOB = { queued: 'Waiting to start', working: 'Being worked on', review: 'Being checked', ready: 'Ready for you', shipping: 'Shipping', shipped: 'Shipped', filed: 'Filed', stopped: 'Stopped', failed: 'Ran into trouble', binned: 'Thrown away' }

async function send(type, body = {}) {
  try {
    await act({ type, ...body })
    trouble = ''
    notice()
    return true
  } catch (error) {
    trouble = error.message
    notice()
    return false
  }
}
/** A button that can't be pressed twice while its order is on the way. */
const order = (label, type, body, cls = '') =>
  el('button', { type: 'button', class: cls, onclick: async (e) => {
    const button = e.currentTarget
    button.disabled = true
    if (!(await send(type, body))) button.disabled = false
  } }, label)

function chime(notes) {
  if (!sound || !audio) return
  notes.forEach((pitch, i) => {
    const [tone, volume, at] = [audio.createOscillator(), audio.createGain(), audio.currentTime + i * 0.11]
    tone.type = 'square'
    tone.frequency.value = pitch
    volume.gain.setValueAtTime(0.045, at)
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.16)
    tone.connect(volume).connect(audio.destination)
    tone.start(at)
    tone.stop(at + 0.17)
  })
}

// ---- Top bar -------------------------------------------------------------------

function meter(name, left, note, live = false) {
  const on = left > 0 ? Math.max(1, Math.round(left / 5)) : 0
  const bar = el('div', { class: `bar ${left <= 5 ? 'out' : left <= 25 ? 'low' : ''}` })
  for (let i = 0; i < 20; i++) bar.append(el('i', { class: i < on ? `on${live && i === on - 1 ? ' now' : ''}` : '' }))
  return el('button', { type: 'button', class: 'meter', title: 'See where it went', onclick: () => open('usage') }, el('span', {}, el('b', {}, name), `${Math.round(left)}% left`), bar, el('span', {}, el('small', {}, note)))
}

function today() {
  const d = new Date()
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return state.usage.days[key] ?? { input: 0, output: 0, cacheWrite: 0, cacheRead: 0, runs: 0, byDept: {} }
}

function budget() {
  const used = spent(today()) + state.usage.live
  const total = state.settings.dailyBudget
  return { used, total, left: Math.max(0, total - used) }
}

function meters() {
  const { plan } = state.usage
  const day = budget()
  const list = [meter("Today's tokens", (day.left / day.total) * 100, `${count(day.left)} of ${count(day.total)} left`, state.usage.live > 0)]
  for (const w of (plan?.windows ?? []).slice(0, 2)) list.push(meter(w.name, 100 - w.percent, w.resetsAt ? `Resets ${when(w.resetsAt)}` : 'Your Claude plan'))
  if (!plan) list.push(el('p', { class: 'meter' }, 'Reading your Claude plan…'))
  else if (!plan.available) list.push(el('p', { class: 'meter', title: plan.note }, 'Plan limits are not available right now.'))
  $('meters').replaceChildren(...list)
}

function notice() {
  const text = trouble || (state?.hold ? `New work is on hold. ${state.hold}` : '')
  $('notice').hidden = !text
  $('notice').className = `notice ${trouble ? 'bad' : ''}`
  $('notice').textContent = text
}

// ---- Panels --------------------------------------------------------------------

function ideas() {
  const shown = state.pitches.filter((p) => ['open', 'board'].includes(p.status))
  const looking = state.staff.find((s) => s.id === 'theo').status === 'scouting'
  const next = state.settings.autopilot ? `Theo looks again ${when(Math.max(Date.now(), state.nextScoutAt))}, or after work is finished.` : 'Autopilot is off, so Theo looks only when you ask.'
  return [
    el('div', { class: 'between' }, el('h2', {}, "Theo's ideas"), looking ? el('span', { class: 'status scouting' }, 'Looking') : order('Find ideas', 'scout', {})),
    el('p', { class: 'meta' }, next),
    ...shown.map((p) =>
      el('article', { class: 'card' },
        el('h3', {}, p.title),
        el('p', { class: 'meta' }, `${DEPTS[p.dept]}, ${p.size}, from ${p.by}`),
        el('p', {}, p.why),
        el('details', {}, el('summary', {}, 'The plan'), el('p', {}, p.plan)),
        el('ul', { class: 'votes' }, p.votes.map((v) => el('li', {}, portrait({ id: v.id, name: v.who }, 24), el('span', {}, el('b', { class: v.vote }, `${v.who}: ${v.vote}. `), v.remark)))),
        p.status === 'board'
          ? el('p', { class: 'meta' }, 'The board is talking about it.')
          : el('div', { class: 'row' }, order('Approve', 'approve', { id: p.id }, 'main'), order('Dismiss', 'dismiss', { id: p.id }), el('button', { type: 'button', class: 'quiet', onclick: () => approveWithNote(p) }, 'Approve with a note')),
      )),
    !shown.length && el('p', { class: 'empty' }, 'No ideas waiting. Send Theo to look around, or tell Mina what you want.'),
  ]
}

function member(s) {
  return el('button', { type: 'button', class: `member ${s.bossId ? 'helper' : ''}`, onclick: () => about(s.id) }, portrait(s),
    el('span', {}, el('span', { class: 'between' }, el('b', {}, s.name), el('span', { class: `status ${s.status}` }, STATUS[s.status])),
      el('span', { class: 'meta' }, s.role),
      s.task && el('span', {}, s.step ? `Step ${s.step.at} of ${s.step.of}: ${s.step.text}` : s.task),
      s.activity && el('code', {}, s.activity)))
}

function team() {
  const busy = state.staff.filter((s) => s.status !== 'idle').length
  const list = []
  for (const s of state.staff.filter((p) => !p.bossId).sort((a, b) => (b.status !== 'idle') - (a.status !== 'idle'))) {
    list.push(s)
    const under = (id) => state.staff.filter((h) => h.bossId === id).forEach((h) => (list.push(h), under(h.id)))
    under(s.id)
  }
  return [el('div', { class: 'between' }, el('h2', {}, "Who's on what"), el('span', { class: 'meta' }, `${busy} busy, ${state.staff.length - busy} free`)), ...list.map(member)]
}

function dock() {
  const rank = ['ready', 'working', 'review', 'shipping', 'queued', 'failed', 'stopped', 'shipped', 'filed']
  const jobs = state.jobs.filter((j) => j.status !== 'binned').sort((a, b) => rank.indexOf(a.status) - rank.indexOf(b.status) || b.at - a.at)
  const reward = REWARDS.find((r) => r.at > state.stars)
  return [
    el('h2', {}, 'Work and shipping'),
    el('p', { class: 'meta' }, `${plural(state.stars, 'thing')} finished. ${reward ? `${plural(reward.at - state.stars, 'more')}`.replace(/mores?$/, 'more') + ` until the next treat: ${reward.name.toLowerCase()}.` : 'The office has every treat.'}`),
    ...jobs.map((j) =>
      el('article', { class: 'card' },
        el('h3', {}, j.title),
        el('p', { class: 'meta' }, [JOB[j.status], j.by, DEPTS[j.dept], spent(j.tokens) ? `${count(spent(j.tokens))} tokens` : ''].filter(Boolean).join(', ')),
        j.problem && el('p', {}, j.problem),
        j.status === 'ready' && j.check?.remark && el('p', {}, `${j.check.by}: ${j.check.remark}`),
        j.shipped?.url && el('p', {}, el('a', { href: j.shipped.url, target: '_blank', rel: 'noopener' }, j.shipped.opened ? 'Open the pull request' : 'Open the pull request page on GitHub')),
        el('div', { class: 'row' },
          j.status === 'ready' && el('button', { type: 'button', class: 'main', onclick: () => inspect(j.id) }, 'Look and sign off'),
          ['shipped', 'filed'].includes(j.status) && el('button', { type: 'button', class: 'quiet', onclick: () => inspect(j.id) }, 'Read again'),
          ['working', 'review', 'queued'].includes(j.status) && order('Stop', 'stop', { id: j.id }),
          ['stopped', 'failed'].includes(j.status) && [order('Carry on', 'resume', { id: j.id }, 'main'), order('Throw away', 'bin', { id: j.id })]),
      )),
    !jobs.length && el('p', { class: 'empty' }, 'Nothing here yet. Approve an idea and it will show up.'),
  ]
}

const nameOf = (id) => state.staff.find((s) => s.id === id)?.name ?? { owner: 'you', board: 'the board' }[id] ?? 'a helper'

/** The last few things said, under the floor where there is room. The Talk tab has them all. */
let recentKey = ''
function recent() {
  const lines = state.chat.filter((c) => c.from !== 'owner').slice(-6).reverse()
  if (recentKey === (recentKey = lines[0]?.id ?? '')) return
  $('recent').replaceChildren(...lines.map((c) => el('p', {}, portrait({ id: c.from, name: nameOf(c.from) }, 24), el('span', {}, el('b', {}, `${nameOf(c.from)}${c.to ? ` to ${nameOf(c.to)}` : ''}: `), c.text))))
}

function chat() {
  const name = nameOf
  return [
    el('h2', {}, 'Office talk'),
    !state.chat.length && el('p', { class: 'empty' }, 'Quiet so far. What people say to you and to each other shows up here.'),
    ...state.chat.map((c) => c.from === 'owner'
      ? el('div', { class: 'line mine' }, el('div', {}, el('p', {}, c.text), el('span', { class: 'meta' }, clock(c.at))))
      : el('div', { class: 'line' }, portrait({ id: c.from, name: name(c.from) }, 30), el('div', {}, el('span', { class: 'meta' }, `${name(c.from)}${c.to ? ` to ${name(c.to)}` : ''}, ${clock(c.at)}`), el('p', {}, c.text)))),
  ]
}

function usage() {
  const day = today()
  const { plan, days, log, live } = state.usage
  const b = budget()
  const week = Array.from({ length: 14 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - 13 + i)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return { label: d.toLocaleDateString([], { month: 'short', day: 'numeric' }), used: days[key] ? spent(days[key]) : 0 }
  })
  const top = Math.max(1, ...week.map((d) => d.used))
  const most = Math.max(1, ...Object.values(day.byDept))
  return [
    el('h2', {}, 'Usage'),
    el('div', {}, el('p', { class: 'big' }, `${count(b.left)} left`), el('p', {}, `${count(b.used)} of today's ${count(b.total)} tokens used${live ? `, ${count(live)} of it by work under way` : ''}.`), el('p', { class: 'meta' }, `Another ${count(day.cacheRead)} were re-reads from cache, which weigh far less and aren't in the budget.`)),
    el('div', {}, el('h3', {}, 'Your Claude plan'),
      ...(plan?.windows ?? []).map((w) => el('p', {}, `${w.name}: ${Math.round(100 - w.percent)}% left${w.resetsAt ? `, resets ${when(w.resetsAt)}` : ''}`)),
      plan && !plan.available && el('p', {}, plan.note),
      el('p', { class: 'meta' }, 'Claude reports plan limits as a percentage, not as a number of tokens. They include everything you do with Claude, not only this office.')),
    Object.keys(day.byDept).length > 0 && el('div', { class: 'split' }, el('h3', {}, 'Today by department'), ...Object.entries(day.byDept).sort((a, c) => c[1] - a[1]).map(([d, n]) => {
      const bar = el('i')
      bar.style.width = `${(n / most) * 100}%`
      return el('div', {}, el('span', { class: 'between' }, DEPTS[d], el('code', {}, count(n))), bar)
    })),
    el('div', {}, el('h3', {}, 'Last 14 days'), el('div', { class: 'days', role: 'img', 'aria-label': week.map((d) => `${d.label}: ${count(d.used)}`).join(', ') }, week.map((d) => {
      const bar = el('i', { title: `${d.label}: ${count(d.used)}` })
      bar.style.height = `${(d.used / top) * 100}%`
      return bar
    }))),
    el('h3', {}, 'Finished work'),
    ...log.slice(0, 60).map((l) => el('div', { class: 'log' }, el('span', {}, `${l.who}: ${l.title}`, el('span', { class: 'meta' }, ` ${when(l.at)}${l.ok ? '' : ', not finished'}`)), el('b', {}, `+${count(spent(l.tokens))}`))),
    !log.length && el('p', { class: 'empty' }, 'Each piece of work is added here when it ends.'),
  ]
}

const PANELS = {
  ideas: ['Ideas', ideas, () => state.pitches.filter((p) => p.status === 'open').length],
  team: ['Team', team],
  dock: ['Dock', dock, () => state.jobs.filter((j) => j.status === 'ready').length],
  chat: ['Talk', chat],
  usage: ['Usage', usage],
}

let drawn = ''
function panel() {
  $('tabs').replaceChildren(...Object.entries(PANELS).map(([id, [label, , number]]) => {
    const n = number?.()
    return el('button', { type: 'button', role: 'tab', id: `tab-${id}`, 'aria-selected': String(id === tab), onclick: () => open(id) }, label, n ? el('b', {}, String(n)) : null)
  }))
  // Leave the panel alone while nothing in it changed, so buttons and open folds don't jump.
  const about = { ideas: [state.pitches, state.settings.autopilot, state.staff.find((s) => s.id === 'theo').status], team: state.staff, dock: [state.jobs.map((j) => [j.id, j.status, j.problem, j.by, j.tokens, j.shipped, j.check]), state.stars], chat: state.chat, usage: [state.usage, state.settings.dailyBudget] }[tab]
  const key = tab + JSON.stringify(about)
  if (key === drawn) return
  const box = $('panel')
  const sameTab = drawn.startsWith(tab)
  const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 40
  const keep = box.scrollTop
  const unfolded = [...box.querySelectorAll('article')].filter((a) => a.querySelector('details')?.open).map((a) => a.querySelector('h3').textContent)
  drawn = key
  box.setAttribute('aria-labelledby', `tab-${tab}`)
  box.replaceChildren(...PANELS[tab][1]().flat().filter(Boolean))
  for (const a of box.querySelectorAll('article')) if (unfolded.includes(a.querySelector('h3').textContent) && a.querySelector('details')) a.querySelector('details').open = true
  box.scrollTop = tab === 'chat' && (atEnd || !sameTab) ? box.scrollHeight : sameTab ? keep : 0
}

function open(id) {
  tab = id
  panel()
}

let askedKey = ''
function asks() {
  const key = JSON.stringify(state.asks.map((a) => a.id))
  if (key === askedKey) return
  askedKey = key
  $('asks').replaceChildren(...state.asks.slice(0, 2).map((a) =>
    el('section', { class: 'ask' },
      el('h3', {}, `${a.who} ${a.title}`),
      a.detail && el('pre', {}, a.detail),
      el('div', { class: 'row' }, a.kind === 'question'
        ? el('button', { type: 'button', class: 'main', onclick: () => question(a) }, 'Answer')
        : [order('Allow', 'answer', { id: a.id, allow: true }, 'main'), a.canRemember && order('Allow for this job', 'answer', { id: a.id, allow: true, remember: true }), order('No', 'answer', { id: a.id, allow: false })]))),
    ...(state.asks.length > 2 ? [el('p', { class: 'ask' }, `${state.asks.length - 2} more waiting`)] : []))
}

// ---- Dialogs -------------------------------------------------------------------

function show(...children) {
  dialog.replaceChildren(...children.flat().filter(Boolean))
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
const closer = (label = 'Close') => el('button', { type: 'button', onclick: () => dialog.close() }, label)

function approveWithNote(p) {
  const note = el('textarea', { rows: 4, id: 'note' })
  show(el('h2', {}, p.title), el('label', { htmlFor: 'note' }, 'What should they know before they start?'), note,
    el('div', { class: 'row' }, el('button', { type: 'button', class: 'main', onclick: async () => (await send('approve', { id: p.id, note: note.value })) && dialog.close() }, 'Approve and start'), closer('Cancel')))
}

function about(id) {
  const s = state.staff.find((p) => p.id === id)
  if (!s) return
  const mine = state.usage.log.filter((l) => l.who === s.name)
  show(el('div', { class: 'line' }, portrait(s, 64), el('div', {}, el('h2', {}, s.name), el('p', {}, `${s.role}. ${s.trait[0].toUpperCase()}${s.trait.slice(1)}.`))),
    el('p', {}, el('span', { class: `status ${s.status}` }, STATUS[s.status]), s.task ? `: ${s.task}` : ''),
    s.activity && el('pre', {}, s.activity),
    mine.length > 0 && el('div', {}, el('h3', {}, 'Lately'), ...mine.slice(0, 6).map((l) => el('div', { class: 'log' }, el('span', {}, l.title), el('b', {}, `${count(spent(l.tokens))}`)))),
    el('div', { class: 'row' }, s.jobId && ['thinking', 'working', 'waiting'].includes(s.status) && !s.bossId && el('button', { type: 'button', onclick: async () => (await send('stop', { id: s.jobId })) && dialog.close() }, 'Stop this work'), closer()))
}

/** Just enough Markdown for a report. Builds elements, so nothing in the text can run. */
function markdown(text) {
  const inline = (line) => line.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g).map((part) => {
    if (/^\*\*.+\*\*$/.test(part)) return el('b', {}, part.slice(2, -2))
    if (/^`.+`$/.test(part)) return el('code', {}, part.slice(1, -1))
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/)
    return link ? el('a', { href: link[2], target: '_blank', rel: 'noopener noreferrer' }, link[1]) : part
  })
  const box = el('div', { class: 'report' })
  for (const block of text.split(/```/).entries()) {
    if (block[0] % 2) {
      box.append(el('pre', {}, block[1].replace(/^\w*\n/, '')))
      continue
    }
    let list = null
    for (const line of block[1].split('\n')) {
      const item = line.match(/^\s*(?:[-*]|\d+\.)\s+(.*)/)
      if (item) {
        if (!list) box.append((list = el('ul')))
        list.append(el('li', {}, inline(item[1])))
        continue
      }
      list = null
      if (/^#+\s/.test(line)) box.append(el('h3', {}, inline(line.replace(/^#+\s/, ''))))
      else if (line.trim()) box.append(el('p', {}, inline(line)))
    }
  }
  return box
}

function inspect(id) {
  const j = state.jobs.find((job) => job.id === id)
  const note = el('textarea', { rows: 3, id: 'note' })
  const ready = j.status === 'ready'
  const done = async (type, body) => (await send(type, { id, ...body })) ? dialog.close() : show(el('h2', {}, 'That did not work'), el('p', {}, trouble), el('div', { class: 'row' }, closer()))
  const button = (label, cls, run) => el('button', { type: 'button', class: cls, onclick: (e) => ((e.currentTarget.disabled = true), run()) }, label)
  show(
    el('h2', {}, j.title),
    el('p', { class: 'meta' }, `${j.by}, ${DEPTS[j.dept]}, ${count(spent(j.tokens))} tokens`),
    markdown(j.report ?? j.summary ?? ''),
    j.check && el('p', {}, el('b', {}, `${j.check.by} checked it: `), j.check.remark),
    j.change && el('details', {}, el('summary', {}, `What changed: ${plural(j.change.files, 'file')}`), el('pre', {}, j.change.diff.split('\n').map((line) => el('span', { class: line.startsWith('@@') ? 'hunk' : /^\+(?!\+\+)/.test(line) ? 'add' : /^-(?!--)/.test(line) ? 'del' : '' }, `${line}\n`)))),
    ready && [
      el('p', { class: 'meta' }, j.change ? 'Shipping sends the branch to GitHub as a pull request. It is not merged, so the app does not change yet.' : 'Filing keeps the report here.'),
      el('div', { class: 'row' }, button(j.change ? 'Sign off and ship' : 'Sign off and file', 'main', () => done('ship')), button('Throw away', '', () => done('bin')), closer('Later')),
      el('label', { htmlFor: 'note' }, 'Or say what should change'), note,
      el('div', { class: 'row' }, el('button', { type: 'button', onclick: () => note.value.trim() ? done('sendBack', { note: note.value }) : note.focus() }, 'Send back')),
    ],
    !ready && el('div', { class: 'row' }, closer()),
  )
}

function question(a) {
  const groups = a.questions.map((q, i) => {
    const other = el('input', { type: 'text', 'aria-label': `Your own answer to: ${q.question}`, placeholder: 'Or in your own words' })
    const box = el('fieldset', {}, el('legend', {}, q.question), (q.options ?? []).map((o) => el('label', {}, el('input', { type: q.multiSelect ? 'checkbox' : 'radio', name: `q${i}`, value: o.label }), el('span', {}, el('b', {}, o.label), o.description ? ` ${o.description}` : ''))), other)
    return { q, box, value: () => other.value.trim() || [...box.querySelectorAll('input:checked')].map((n) => n.value).join(', ') }
  })
  const missing = el('p', { role: 'alert' })
  show(el('h2', {}, `${a.who} has a question`), groups.map((g) => g.box), missing, el('div', { class: 'row' }, el('button', { type: 'button', class: 'main', onclick: async () => {
    if (groups.some((g) => !g.value())) return (missing.textContent = 'Please answer each question.')
    if (await send('answer', { id: a.id, allow: true, answers: Object.fromEntries(groups.map((g) => [g.q.question, g.value()])) })) dialog.close()
  } }, 'Answer'), closer('Later')))
}

function settings() {
  const s = state.settings
  const number = (key, label, help, step = 1) => el('label', {}, el('span', {}, label, el('small', {}, help)), el('input', { type: 'number', name: key, value: s[key], min: 0, step }))
  const model = (key, label, help) => el('label', {}, el('span', {}, label, el('small', {}, help)), el('select', { name: `model-${key}` }, [['haiku', 'Haiku, lightest'], ['sonnet', 'Sonnet, balanced'], ['opus', 'Opus, strongest and heaviest']].map(([v, l]) => el('option', { value: v, selected: s.models[key] === v }, l))))
  const form = el('form', { onsubmit: async (e) => {
    e.preventDefault()
    const f = new FormData(form)
    const body = { models: {} }
    for (const [k, v] of f) k.startsWith('model-') ? (body.models[k.slice(6)] = v) : (body[k] = Number(v))
    if (await send('setting', body)) dialog.close()
  } },
  el('div', { class: 'fields' },
    number('dailyBudget', 'Tokens a day', 'New work waits once this is used up.', 50_000),
    number('stopAtPlanPercent', 'Stop at plan limit, %', 'Leaves the rest of your Claude plan for you.'),
    number('scoutHours', 'Hours between rounds', 'How often Theo looks for ideas on autopilot.'),
    number('maxOpenPitches', 'Most open ideas', 'Theo rests while this many wait for you.'),
    number('maxJobs', 'Jobs at once', 'More is faster and uses your plan faster.'),
    model('builder', 'Who does the work', 'Used by the departments and the final check.'),
    model('scout', 'Who finds ideas', 'Used by Theo.'),
    model('talk', 'Who talks', 'Used by Mina, the board and quick questions.')),
  el('div', { class: 'row' }, el('button', { class: 'main' }, 'Save'), closer('Cancel')))
  show(el('h2', {}, 'Settings'), form)
}

function welcome() {
  if (state.lastScoutAt || state.chat.length || state.jobs.length || state.demo || dialog.open || sessionStorage.getItem('welcomed')) return
  sessionStorage.setItem('welcomed', '1')
  show(el('h2', {}, `Welcome to ${state.name}`),
    el('p', {}, `Theo walks the floor looking for useful work on ${state.project}. The board gives its view, and then the idea comes to you. Nothing is built until you approve it, and nothing goes to GitHub until you sign it off.`),
    el('p', {}, `The people here are real Claude agents, so their work counts toward your Claude plan. New work stops for the day at ${count(state.settings.dailyBudget)} tokens, or when a plan limit reaches ${state.settings.stopAtPlanPercent}%. You can change both in Settings.`),
    el('div', { class: 'row' }, el('button', { type: 'button', class: 'main', onclick: async () => {
      dialog.close()
      await send('setting', { autopilot: true })
      await send('scout')
    } }, 'Open the office'), closer('Look around first')))
}

// ---- Keeping up ----------------------------------------------------------------

const scene = createScene($('scene'), { onPick: about })

function update(next) {
  const before = state
  state = next
  document.title = `${next.asks.length ? `(${next.asks.length}) ` : ''}${next.name}`
  $('name').textContent = next.name
  const busy = next.staff.filter((s) => s.status !== 'idle').length
  $('sub').textContent = `${next.demo ? 'Demo with pretend agents. ' : ''}${next.staff.length} people, ${busy} busy`
  $('autopilot').setAttribute('aria-checked', String(next.settings.autopilot))
  $('autopilot').textContent = next.settings.autopilot ? 'Autopilot on' : 'Autopilot off'
  if (before) {
    if (next.asks.length > before.asks.length) chime([660, 880, 660])
    else if (next.stars > before.stars) chime([523, 659, 784, 1047])
    else if (next.usage.log[0]?.id !== before.usage.log[0]?.id) chime([784])
  }
  meters()
  notice()
  asks()
  panel()
  recent()
  scene.update(next)
  welcome()
}

$('autopilot').addEventListener('click', () => send('setting', { autopilot: !state.settings.autopilot }))
$('settings').addEventListener('click', settings)
$('sound').addEventListener('click', (e) => {
  sound = !sound
  audio ??= new AudioContext()
  e.currentTarget.textContent = sound ? 'Sound on' : 'Sound off'
  e.currentTarget.setAttribute('aria-pressed', String(sound))
  chime([660])
})
$('talk').addEventListener('submit', async (e) => {
  e.preventDefault()
  const text = $('message').value.trim()
  if (!text) return $('message').focus()
  if (await send('talk', { text })) {
    $('message').value = ''
    open('chat')
  }
})
$('message').addEventListener('keydown', (e) => {
  // While Korean or Japanese is being composed, Enter finishes the letter instead of sending.
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    $('talk').requestSubmit()
  }
})
$('panel').addEventListener('keydown', (e) => e.key === 'Escape' && $('message').focus())

act = connect({
  onState: update,
  onLost: (lost) => {
    trouble = lost ? 'The office is closed. Start it again on this computer and this page will catch up.' : ''
    notice()
  },
})
