// The office floor. It only shows the state it is given: people walk to where their status puts them.

import { drawPerson, lookOf } from './people.js'

const W = 640
const H = 372
const INK = '#232a3d'
const WOOD = ['#c48a58', '#a86a40', '#7d4a2c']

// Where people sit, and the way out from behind each desk to an aisle.
const row = (xs, y) => xs.map((x) => ({ x, y, lane: y - 3 }))
const SEATS = {
  coding: [...row([36, 90, 144, 198, 252], 190), ...row([36, 90, 144, 198, 252], 238)],
  research: [...row([334, 390, 446], 190), ...row([334, 390, 446], 238)],
  marketing: row([36, 90, 144, 198, 252], 302),
}
const HOME = {
  mina: { x: 62, y: 112, out: [{ x: 98, y: 110 }, { x: 98, y: 149 }], lane: 149 },
  theo: { x: 170, y: 108, out: [{ x: 208, y: 106 }, { x: 208, y: 149 }], lane: 149 },
  gus: { x: 594, y: 352, out: [{ x: 560, y: 350 }, { x: 560, y: 322 }], lane: 322 },
}
const TABLE = [262, 300, 338, 376, 414].map((x) => ({ x, y: 100, out: [{ x: 238, y: 97 }, { x: 238, y: 149 }], lane: 149 }))
const BREAK = [104, 156, 208].flatMap((y) => [522, 562, 602].map((x) => ({ x, y, out: [{ x: 496, y: y - 3 }], lane: y - 3 })))
const DOOR = { x: 21, y: 66, out: [{ x: 21, y: 149 }], lane: 149 }
const AISLES = [306, 488]
const ROUND = [{ x: 63, y: 212, lane: 212 }, { x: 171, y: 212, lane: 212 }, { x: 306, y: 212, lane: 212 }, { x: 418, y: 212, lane: 212 }, { x: 117, y: 274, lane: 274 }, { x: 225, y: 274, lane: 274 }]

/** Rewards for finished work, in the order they arrive. */
export const REWARDS = [
  { at: 1, name: 'A plant for the lounge' },
  { at: 2, name: 'Office cat' },
  { at: 4, name: 'Arcade machine' },
  { at: 7, name: 'Fish tank' },
  { at: 10, name: 'Neon sign' },
  { at: 15, name: 'Golden trophy' },
]

function route(from, to) {
  const points = [...(from.out ?? [])]
  const here = points.at(-1) ?? from
  const laneA = from.lane ?? from.y
  const laneB = to.lane ?? to.y
  const back = [...(to.out ?? [])].reverse()
  const goal = back[0] ?? { x: to.x, y: laneB }
  if (!from.out) points.push({ x: from.x, y: laneA })
  if (Math.abs(laneA - laneB) > 1) {
    const aisle = AISLES.reduce((a, b) => (Math.abs(here.x - a) + Math.abs(goal.x - a) <= Math.abs(here.x - b) + Math.abs(goal.x - b) ? a : b))
    points.push({ x: aisle, y: laneA }, { x: aisle, y: laneB })
  }
  points.push(goal, ...back.slice(1), { x: to.x, y: to.y })
  return points
}

export function createScene(canvas, { onPick }) {
  const ctx = canvas.getContext('2d')
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const people = new Map()
  const sparks = []
  let state = null
  let floor = null
  let scale = 0
  let truck = 0
  let picked = null
  let last = performance.now()

  // ---- Who should be where ----------------------------------------------------

  function freeSeat(dept) {
    const taken = new Set([...people.values()].map((p) => p.seat))
    return (SEATS[dept] ?? SEATS.coding).find((s) => !taken.has(s))
  }

  function seatFor(person, actor) {
    if (HOME[person.id]) return HOME[person.id]
    if (person.dept === 'board') return TABLE[['vera', 'otis', 'june'].indexOf(person.id)]
    // The floor can fill up. Then helpers stand beside whoever called them.
    return actor.seat ?? freeSeat(person.dept) ?? { x: 306 + (people.size % 5) * 9 - 18, y: 268, lane: 268 }
  }

  function placeFor(person, actor) {
    if (person.status === 'scouting') return actor.stop ?? ROUND[0]
    if (person.status === 'idle' && actor.rest) return actor.rest
    return actor.seat
  }

  function go(actor, place) {
    if (actor.place === place) return
    actor.path = still.matches ? [] : route(actor.path.length ? { x: actor.x, y: actor.y } : actor.place, place)
    actor.place = place
    if (still.matches) Object.assign(actor, { x: place.x, y: place.y })
  }

  function update(next) {
    const first = !state
    if (state) {
      if (next.stars > state.stars) celebrate()
      if (next.jobs.some((j) => ['shipping', 'shipped'].includes(j.status) && !['shipping', 'shipped'].includes(state.jobs.find((o) => o.id === j.id)?.status))) truck = 1
    }
    state = next
    const now = performance.now()
    for (const person of next.staff) {
      let actor = people.get(person.id)
      if (!actor) {
        actor = { x: DOOR.x, y: DOOR.y, place: DOOR, path: [], look: lookOf(person), phase: Math.random() * 9, nextRest: now + 15_000 + Math.random() * 60_000 }
        actor.seat = seatFor(person, actor)
        if (first) Object.assign(actor, { x: actor.seat.x, y: actor.seat.y, place: actor.seat })
        people.set(person.id, actor)
      }
      actor.person = person
      if (person.status !== 'idle') actor.rest = null
      if (person.status !== 'scouting') actor.stop = null
      go(actor, placeFor(person, actor))
    }
    const here = new Set(next.staff.map((p) => p.id))
    for (const [id, actor] of people) {
      if (here.has(id) || actor.leaving) continue
      actor.leaving = true
      actor.seat = null
      go(actor, DOOR)
    }
  }

  function celebrate() {
    if (still.matches) return
    for (let i = 0; i < 90; i++) {
      sparks.push({ x: 320 + (Math.random() - 0.5) * 120, y: 330, vx: (Math.random() - 0.5) * 190, vy: -120 - Math.random() * 190, color: ['#f2c94c', '#e58f86', '#8fb8d8', '#9cc49a', '#f3ead7'][i % 5], life: 2.4 })
    }
  }

  // ---- The room itself, drawn once --------------------------------------------

  function paintFloor(g) {
    const r = (color, x, y, w, h) => {
      g.fillStyle = color
      g.fillRect(x, y, w, h)
    }
    const sign = (text, x, y, back = '#2f4a63', color = '#f3ead7') => {
      g.font = '7px Silkscreen'
      const w = Math.ceil(g.measureText(text).width) + 10
      r('rgba(35,42,61,.25)', x + 1, y + 1, w, 11)
      r(back, x, y, w, 11)
      g.fillStyle = color
      g.textAlign = 'left'
      g.fillText(text, x + 5, y + 8)
    }
    // Floors
    r('#b4bfca', 0, 58, W, 258)
    for (let y = 58; y < 316; y += 16) for (let x = (y / 16) % 2 ? 0 : 16; x < W; x += 32) r('rgba(255,255,255,.05)', x, y, 16, 16)
    r('#9db0d6', 0, 260, 300, 56)
    r('#8ea2cb', 0, 260, 300, 2)
    r('#8ea2cb', 298, 260, 2, 56)
    r('#aeb0a8', 0, 316, W, 56)
    r('#8b8d86', 0, 316, W, 3)
    for (let x = 0; x < W; x += 40) r('rgba(35,42,61,.06)', x, 319, 1, 53)
    // Break room tiles
    for (let y = 0; y < 262; y += 10) for (let x = 492; x < W; x += 10) r((x / 2 + y / 10) % 2 ? '#f1e6cd' : '#e6d8ba', x, y, 10, 10)
    // Back wall
    r('#f3ead7', 0, 0, 490, 58)
    r('#e6d8ba', 0, 50, 490, 5)
    r('#cdb994', 0, 55, 490, 3)
    r('#cdb994', 488, 0, 3, 262)
    for (const x of [118, 222]) {
      r('#e0cfa9', x, 0, 3, 55)
      r('#d7e4ec', x, 58, 3, 60)
      r('#8fa6b8', x, 58, 1, 60)
      r('#8fa6b8', x + 2, 58, 1, 60)
    }
    // Low glass in front of the two top rooms
    for (const [x, w] of [[121, 72], [252, 236]]) {
      r('#d7e4ec', x, 128, w, 6)
      r('#8fa6b8', x, 128, w, 1)
      r('#8fa6b8', x, 134, w, 2)
    }
    // Lift
    r('#7f8894', 8, 8, 28, 50)
    r('#c9d0d6', 11, 12, 10, 46)
    r('#c9d0d6', 23, 12, 10, 46)
    r('#aab3bb', 20, 12, 1, 46)
    r('#aab3bb', 23, 12, 1, 46)
    r('#f2c94c', 19, 3, 6, 3)
    // Shelf, board and pictures on the wall
    r(WOOD[1], 128, 38, 30, 3)
    for (const [x, h, c] of [[130, 12, '#c4574f'], [134, 14, '#4f7fa8'], [138, 11, '#e6b84c'], [142, 13, '#6d9a6a']]) r(c, x, 38 - h, 3, h)
    r('#f2c94c', 149, 30, 5, 5)
    r('#b98a2c', 150, 35, 3, 3)
    r('#cdb994', 236, 10, 50, 32)
    r('#fffaf0', 238, 12, 46, 28)
    r('#c4574f', 242, 17, 18, 2)
    r('#8fa6b8', 242, 22, 24, 1)
    r('#8fa6b8', 242, 26, 20, 1)
    for (const [i, h] of [5, 9, 7, 13].entries()) r('#6d9a6a', 266 + i * 4, 37 - h, 3, h)
    // Coffee corner and vending machines
    r('#51796b', 496, 8, 78, 11)
    r('#3f6256', 496, 17, 78, 2)
    r('#f6f0e2', 498, 24, 74, 20)
    r('#2b2f3d', 502, 27, 13, 14)
    r('#c4574f', 505, 29, 3, 2)
    r('#e8e0cf', 505, 35, 7, 4)
    r('#3a4152', 522, 30, 22, 11)
    r('#8fb8d8', 524, 32, 13, 7)
    r('#e6b84c', 552, 33, 5, 8)
    r('#8fb8d8', 560, 34, 4, 7)
    r('#8fa6b8', 496, 44, 78, 14)
    r('#6f8799', 534, 46, 1, 10)
    for (const [x, c, d] of [[582, '#c23a43', '#8f262e'], [610, '#3565b5', '#254a87']]) {
      r(d, x, 6, 25, 54)
      r(c, x, 6, 23, 52)
      r('#20242f', x + 3, 10, 12, 32)
      for (let i = 0; i < 12; i++) r(['#f2c94c', '#e58f86', '#8fb8d8', '#9cc49a'][(i * 7 + x) % 4], x + 5 + (i % 3) * 3, 13 + Math.floor(i / 3) * 7, 2, 4)
      r('#f3ead7', x + 17, 14, 3, 5)
      r('#20242f', x + 4, 47, 12, 6)
    }
    g.font = '7px Silkscreen'
    g.fillStyle = '#f3ead7'
    g.textAlign = 'center'
    g.fillText('BREAK ROOM', 535, 16)
    // Printer, pigeonholes and water by the lounge
    r('#e8e4d8', 500, 276, 30, 20)
    r('#c3beb0', 500, 290, 30, 6)
    r('#fffaf0', 505, 271, 18, 6)
    r('#3a4152', 504, 280, 8, 3)
    r(WOOD[2], 542, 268, 34, 32)
    for (let i = 0; i < 9; i++) {
      r('#5e3620', 544 + (i % 3) * 11, 270 + Math.floor(i / 3) * 10, 9, 8)
      if (i % 2 === 0) r('#f3ead7', 546 + (i % 3) * 11, 274 + Math.floor(i / 3) * 10, 5, 4)
    }
    r('#8fc3e8', 590, 264, 14, 14)
    r('#eef2f4', 588, 278, 18, 24)
    r('#8fa6b8', 592, 283, 3, 3)
    r('#c4574f', 599, 283, 3, 3)
    // Lounge rug and sofa
    r('#d9a08c', 314, 270, 166, 40)
    r('#e9c0a8', 318, 274, 158, 32)
    r('#6b86a8', 322, 268, 46, 14)
    r('#86a0c0', 322, 278, 46, 10)
    r('#5a7391', 319, 272, 5, 18)
    r('#5a7391', 366, 272, 5, 18)
    // Dock shelves
    for (const x of [96, 190, 284]) {
      r('#5b6b86', x, 326, 84, 3)
      r('#5b6b86', x, 342, 84, 3)
      for (const dx of [0, 82]) r('#46546c', x + dx, 324, 2, 26)
      for (let i = 0; i < 7; i++) {
        if ((x + i * 5) % 4) r(['#c99a63', '#b98552', '#d8ad78'][(i + x) % 3], x + 4 + i * 11, 318 + (i % 2), 8, 8 - (i % 2))
        if ((x + i * 3) % 5) r(['#b98552', '#d8ad78', '#c99a63'][(i + x) % 3], x + 4 + i * 11, 335, 8, 7)
      }
    }
    r('#2b2f3d', 612, 322, 28, 34)
    r('#7f8894', 614, 324, 26, 32)
    for (let y = 327; y < 356; y += 5) r('#69727e', 614, y, 26, 1)
    // Signs
    r('#d9c9a3', 44, 9, 68, 30)
    r('#fffaf0', 46, 11, 64, 26)
    g.fillStyle = INK
    g.font = 'bold 8px Silkscreen'
    g.fillText(state.name.toUpperCase().slice(0, 12), 78, 22)
    g.font = '4px Silkscreen'
    g.fillText((state.motto ?? '').toUpperCase(), 78, 31, 58)
    sign('IDEAS', 126, 137, '#e6b84c', INK)
    sign('BOARD ROOM', 256, 137)
    sign('CODING', 6, 150)
    sign('RESEARCH', 414, 150)
    sign('MARKETING', 6, 262, '#46588a')
    sign('SHIPPING DOCK', 6, 322, '#46546c')
  }

  // ---- Things that move or change ---------------------------------------------

  const r = (color, x, y, w, h) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }

  function windows(date) {
    const hour = date.getHours() + date.getMinutes() / 60
    const sky = hour < 5 || hour >= 20 ? ['#26304f', '#36426a'] : hour < 7.5 ? ['#e7a990', '#f4d3b0'] : hour >= 17.5 ? ['#d98a80', '#f0b98c'] : ['#8fc3e8', '#c4e2f3']
    for (const x of [172, 336, 384, 432]) {
      const w = x === 172 ? 38 : 40
      r('#cdb994', x - 2, 8, w + 4, 34)
      r(sky[0], x, 10, w, 30)
      r(sky[1], x, 26, w, 14)
      if (sky[0] === '#26304f') for (const [dx, dy] of [[6, 4], [17, 9], [29, 5], [34, 14]]) r('#f3ead7', x + dx, 10 + dy, 1, 1)
      else r('rgba(255,255,255,.75)', x + ((date.getTime() / 900 + x) % (w - 12)), 16, 12, 3)
      r('#f3ead7', x + w / 2 - 1, 10, 2, 30)
      r('#f3ead7', x, 24, w, 1)
    }
    // Wall clock with the real time
    const [cx, cy] = [309, 24]
    ctx.fillStyle = INK
    ctx.beginPath()
    ctx.arc(cx, cy, 10, 0, 7)
    ctx.fill()
    ctx.fillStyle = '#fffaf0'
    ctx.beginPath()
    ctx.arc(cx, cy, 8.4, 0, 7)
    ctx.fill()
    ctx.strokeStyle = INK
    for (const [turn, length, width] of [[hour / 12, 4.4, 1.5], [date.getMinutes() / 60, 6.6, 1]]) {
      ctx.lineWidth = width
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.lineTo(cx + Math.sin(turn * 2 * Math.PI) * length, cy - Math.cos(turn * 2 * Math.PI) * length)
      ctx.stroke()
    }
  }

  function monitor(x, y, busy, t) {
    r('#1d2230', x, y, 12, 9)
    r('#3a4152', x + 4, y + 9, 4, 2)
    if (!busy) return r('#2f3648', x + 1, y + 1, 10, 7)
    r('#20354a', x + 1, y + 1, 10, 7)
    for (let i = 0; i < 3; i++) r(['#9cc49a', '#8fb8d8', '#f2c94c'][i], x + 2, y + 2 + i * 2, 2 + ((Math.floor(t / 260) + i * 3) % 7), 1)
  }

  function desk({ x, y }, actor, t, width = 38) {
    const person = actor?.person
    const top = y - 9
    r('rgba(35,42,61,.16)', x - width / 2, y + 6, width, 2)
    r(WOOD[0], x - width / 2, top, width, 5)
    r(WOOD[1], x - width / 2, top + 5, width, 9)
    r(WOOD[2], x - width / 2, top + 13, width, 1)
    monitor(x - width / 2 + 2, top - 9, person && ['working', 'thinking'].includes(person.status) && !actor.path.length, t)
    if (!person) return
    plate(person.name, x, top + 6, person.temp ? '#dfe7ee' : '#f6e2c0')
  }

  function plate(name, x, y, color) {
    ctx.font = '6px Silkscreen'
    ctx.textAlign = 'center'
    const w = Math.ceil(ctx.measureText(name).width) + 6
    r(color, x - w / 2, y, w, 7)
    ctx.fillStyle = INK
    ctx.fillText(name, x, y + 5.4)
  }

  function table(t) {
    r('rgba(35,42,61,.16)', 246, 112, 186, 3)
    r(WOOD[1], 246, 92, 186, 8)
    r(WOOD[2], 246, 100, 186, 11)
    for (const x of [262, 300, 338]) {
      const actor = [...people.values()].find((a) => a.seat?.x === x && a.seat.y === 100)
      if (actor) plate(actor.person.name, x, 102, '#f6e2c0')
    }
    for (const x of [376, 414]) r('#fffaf0', x - 4, 94, 8, 4)
    // Screen on a stand
    r('#1d2230', 450, 76, 26, 18)
    r('#3a4152', 462, 94, 2, 16)
    r('#3a4152', 456, 110, 14, 2)
    const meeting = state.staff.some((s) => s.status === 'meeting')
    r(meeting ? '#20354a' : '#2f3648', 452, 78, 22, 14)
    if (meeting) for (let i = 0; i < 4; i++) r('#f2c94c', 454 + i * 5, 90 - 3 - ((Math.floor(t / 500) + i * 2) % 6), 3, 3 + ((Math.floor(t / 500) + i * 2) % 6))
  }

  function chair(x, y, color) {
    r(color, x - 6, y - 13, 12, 10)
    r('rgba(35,42,61,.25)', x - 6, y - 5, 12, 2)
  }

  function rewards(t) {
    const has = (at) => state.stars >= at
    if (has(1)) {
      r('#b9643f', 382, 280, 10, 9)
      r('#4f8a58', 380, 268, 14, 10)
      r('#6fac72', 384, 262, 7, 10)
    }
    if (has(4)) {
      r('#4a3a78', 402, 262, 17, 34)
      r('#f2c94c', 402, 262, 17, 4)
      r('#17202e', 404, 268, 13, 10)
      r(['#e58f86', '#9cc49a', '#8fb8d8'][Math.floor(t / 300) % 3], 406 + (Math.floor(t / 180) % 8), 272, 2, 2)
      r('#2f2552', 402, 280, 17, 4)
      r('#c4574f', 406, 279, 2, 2)
    }
    if (has(7)) {
      r(WOOD[2], 428, 286, 32, 9)
      r('#8fc3e8', 428, 268, 32, 18)
      r('#e6d8ba', 428, 283, 32, 3)
      for (const [i, c] of ['#e88b4d', '#f2c94c', '#e58f86'].entries()) {
        const x = 431 + (Math.sin(t / (1500 + i * 400) + i * 2) + 1) * 11
        r(c, x, 271 + i * 4, 4, 2)
      }
    }
    if (has(10)) {
      ctx.font = 'bold 9px Silkscreen'
      ctx.textAlign = 'center'
      ctx.fillStyle = Math.floor(t / 1700) % 9 ? '#e4577e' : '#8f5468'
      ctx.fillText('SHIP IT', 566, 256)
    }
    if (has(15)) {
      r(WOOD[2], 466, 286, 12, 9)
      r('#f2c94c', 467, 272, 10, 8)
      r('#d6a62f', 470, 280, 4, 6)
      r('#f2c94c', 465, 274, 14, 2)
    }
    if (has(2)) {
      const nap = Math.floor(t / 9000) % 3 === 0
      const x = nap ? 344 : 340 + Math.sin(t / 5000) * 22
      const y = nap ? 277 : 303
      r('#e0a05a', x - 5, y - 5, 10, 5)
      r('#e0a05a', x + (nap ? 3 : 4), y - 9, 6, 6)
      r('#c07f3e', x + 4, y - 11, 2, 2)
      r('#c07f3e', x + 8, y - 11, 2, 2)
      r('#c07f3e', x - 8, y - (Math.floor(t / 600) % 2 ? 9 : 7), 3, 5)
      if (!nap) for (const dx of [-4, 3]) r('#c07f3e', x + dx, y, 2, 2)
    }
  }

  function dock(t, dt) {
    // One box for each finished piece of work waiting for the owner.
    const waiting = state.jobs.filter((j) => j.status === 'ready').length
    for (let i = 0; i < Math.min(waiting, 6); i++) {
      const [x, y] = [400 + (i % 3) * 19, 352 - Math.floor(i / 3) * 14 - (still.matches ? 0 : Math.abs(Math.sin(t / 420 + i)) * 1.5)]
      r('#d8ad78', x, y, 16, 13)
      r('#b98552', x, y + 10, 16, 3)
      r('#f2c94c', x + 7, y, 2, 13)
    }
    if (waiting) tag(`${waiting} for you`, 427, 330, '#e6b84c', INK)
    let x = 484
    if (truck > 0) {
      truck = still.matches ? 0 : Math.max(0, truck - dt / 4)
      x = 484 + Math.sin(truck * Math.PI) * 112
      if (truck > 0.5) {
        r('#d8ad78', x + 27, 345, 13, 11)
        r('#f2c94c', x + 33, 345, 2, 11)
      }
    }
    r('#e6b84c', x, 346, 20, 12)
    r('#c4932f', x, 355, 20, 3)
    r(INK, x + 3, 334, 2, 13)
    r(INK, x + 15, 334, 2, 13)
    r(INK, x + 2, 333, 16, 2)
    r('#46546c', x + 21, 336, 2, 22)
    r('#46546c', x + 23, 356, 11, 2)
    r('#1d2230', x + 2, 357, 6, 5)
    r('#1d2230', x + 13, 357, 6, 5)
  }

  function tag(text, x, y, back, color) {
    ctx.font = '6px Silkscreen'
    ctx.textAlign = 'center'
    const w = Math.ceil(ctx.measureText(text).width) + 8
    r(back, x - w / 2, y, w, 9)
    ctx.fillStyle = color
    ctx.fillText(text, x, y + 6.6)
  }

  function bubble(text, x, y, { back = '#fffaf0', edge = INK, color = INK } = {}) {
    ctx.font = '500 6.2px "IBM Plex Mono", monospace'
    ctx.textAlign = 'left'
    const w = Math.ceil(ctx.measureText(text).width) + 8
    const left = Math.max(2, Math.min(W - w - 2, x - w / 2))
    r(edge, left, y - 11, w, 11)
    r(back, left + 1, y - 10, w - 2, 9)
    r(edge, x - 2, y, 4, 1)
    r(back, x - 1, y - 1, 2, 1)
    r(edge, x - 1, y + 1, 2, 1)
    ctx.fillStyle = color
    ctx.fillText(text, left + 4, y - 3.4)
  }

  const short = (text, n) => (text.length > n ? `${text.slice(0, n - 1)}…` : text)

  function speech(actor, t) {
    const { person } = actor
    if (actor.leaving) return
    const y = actor.y - 31 - (actor.path.length ? 0 : (Math.round(actor.x / 54) % 2) * 10)
    if (person.status === 'waiting') {
      const hop = still.matches ? 0 : Math.abs(Math.sin(t / 260)) * 3
      r('#c23a43', actor.x - 3, actor.y - 43 - hop, 6, 12)
      r('#fffaf0', actor.x - 1, actor.y - 41 - hop, 2, 5)
      r('#fffaf0', actor.x - 1, actor.y - 35 - hop, 2, 2)
      return
    }
    if (person.say && Date.now() - person.say.at < 9000) return bubble(short(person.say.text, 30), actor.x, y, { back: '#fdf0c4' })
    if (person.status === 'thinking') return bubble('.'.repeat(1 + (Math.floor(t / 400) % 3)).padEnd(3), actor.x, y)
    if (person.status !== 'idle' && person.activity) bubble(short(person.activity, 21), actor.x, y)
  }

  // ---- One frame ----------------------------------------------------------------

  function move(actor, now, dt) {
    let left = dt * (actor.person.status === 'scouting' ? 46 : 74)
    while (left > 0 && actor.path.length) {
      const goal = actor.path[0]
      const [dx, dy] = [goal.x - actor.x, goal.y - actor.y]
      const far = Math.hypot(dx, dy)
      if (Math.abs(dx) > 1) actor.facing = Math.sign(dx)
      if (far <= left) {
        Object.assign(actor, { x: goal.x, y: goal.y })
        actor.path.shift()
        left -= far
      } else {
        actor.x += (dx / far) * left
        actor.y += (dy / far) * left
        left = 0
      }
    }
    if (actor.path.length) return
    if (actor.person.status === 'scouting' && now > (actor.nextStop ?? 0)) {
      actor.nextStop = now + 6000
      actor.stop = ROUND[Math.floor(Math.random() * ROUND.length)]
      go(actor, actor.stop)
    }
    // Quiet people take a break now and then, but not in the middle of a meeting. It is only for show and costs nothing.
    if (actor.person.dept === 'board' && state.staff.some((s) => s.status === 'meeting')) return
    if (actor.person.status === 'idle' && !['mina', 'gus'].includes(actor.person.id) && now > actor.nextRest) {
      const taken = new Set([...people.values()].map((a) => a.rest))
      const spots = BREAK.filter((s) => !taken.has(s))
      actor.rest = actor.rest || !spots.length ? null : spots[Math.floor(Math.random() * spots.length)]
      actor.nextRest = now + (actor.rest ? 20_000 : 60_000) + Math.random() * 60_000
      go(actor, actor.rest ?? actor.seat)
    }
  }

  function resize() {
    const next = Math.max(2, Math.min(5, Math.ceil((canvas.clientWidth * devicePixelRatio) / W)))
    if (next === scale && floor) return
    scale = next
    canvas.width = W * scale
    canvas.height = H * scale
    floor = document.createElement('canvas')
    floor.width = canvas.width
    floor.height = canvas.height
    const g = floor.getContext('2d')
    g.scale(scale, scale)
    paintFloor(g)
  }

  function frame(now) {
    requestAnimationFrame(frame)
    if (!state || !canvas.clientWidth || document.hidden) return
    // Pixel art looks right at 30 frames a second, and it is easier on a laptop.
    if (now - last < 30) return
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    draw(now, dt)
  }

  function draw(now, dt) {
    resize()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(floor, 0, 0)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    windows(new Date())
    rewards(now)
    dock(now, dt)
    const list = [...people.entries()]
    for (const [id, actor] of list) {
      move(actor, now, dt)
      if (actor.leaving && !actor.path.length) people.delete(id)
    }
    // Paint from the back of the room to the front.
    const layers = []
    for (const [dept, seats] of Object.entries(SEATS)) {
      for (const seat of seats) {
        const actor = list.map(([, a]) => a).find((a) => a.seat === seat)
        layers.push([seat.y + 0.5, () => desk(seat, actor, now)])
      }
    }
    for (const [id, seat] of Object.entries(HOME)) layers.push([seat.y + 0.5, () => desk(seat, people.get(id), now, id === 'gus' ? 38 : 52)])
    layers.push([100.5, () => table(now)])
    for (const x of [262, 300, 338, 376, 414]) layers.push([98, () => chair(x, 96, '#2b2f3d')], [122, () => chair(x, 128, '#2b2f3d')])
    for (const y of [104, 156, 208]) {
      for (const x of [522, 562, 602]) layers.push([y - 2, () => chair(x, y - 2, '#dd7a52')])
      layers.push([y + 0.5, () => {
        r('rgba(35,42,61,.14)', 502, y + 10, 124, 2)
        r('#fbf7ec', 502, y - 6, 124, 6)
        r('#d3cab4', 502, y, 124, 3)
        r('#9aa3ab', 510, y + 3, 3, 8)
        r('#9aa3ab', 615, y + 3, 3, 8)
      }])
    }
    for (const [, actor] of list) {
      const busy = !actor.path.length && actor.person.status === 'working'
      layers.push([actor.y, () => drawPerson(ctx, actor.x, actor.y, actor.look, {
        walking: actor.path.length ? now / 130 : 0,
        facing: actor.path.length ? actor.facing : 1,
        blink: (now / 1000 + actor.phase) % 4 < 0.14,
        bob: !still.matches && !actor.path.length && (now / 900 + actor.phase) % 2 < 1 ? 1 : 0,
        typing: busy && !still.matches ? 1 + (Math.floor(now / 140) % 2) : 0,
      })])
    }
    for (const [, paint] of layers.sort((a, b) => a[0] - b[0])) paint()
    for (const [, actor] of list) speech(actor, now)
    // Name of anyone away from their desk, and of whoever is pointed at
    for (const [id, actor] of list) if (!actor.leaving && (actor.path.length || actor.rest || actor.stop || id === picked)) plate(actor.person.name, actor.x, actor.y + 2, id === picked ? '#f2c94c' : '#fffaf0')
    const on = state.asks.length
    if (on) tag(`${on} on hold`, 62, 126, '#c23a43', '#fffaf0')
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]
      s.life -= dt
      s.vy += 260 * dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      if (s.life <= 0) sparks.splice(i, 1)
      else r(s.color, s.x, s.y, 3, 3)
    }
  }

  function personAt(event) {
    const box = canvas.getBoundingClientRect()
    const x = ((event.clientX - box.left) / box.width) * W
    const y = ((event.clientY - box.top) / box.height) * H
    return [...people.entries()].filter(([, a]) => !a.leaving && Math.abs(a.x - x) < 14 && y < a.y + 8 && y > a.y - 28).sort((a, b) => b[1].y - a[1].y)[0]?.[0] ?? null
  }
  canvas.addEventListener('pointermove', (e) => {
    picked = personAt(e)
    canvas.style.cursor = picked ? 'pointer' : 'default'
  })
  canvas.addEventListener('pointerleave', () => (picked = null))
  canvas.addEventListener('click', (e) => {
    const id = personAt(e)
    if (id) onPick(id)
  })

  // The signs need their lettering before the room is painted.
  Promise.all(['7px Silkscreen', 'bold 8px Silkscreen', '500 7px "IBM Plex Mono"'].map((f) => document.fonts.load(f))).finally(() => requestAnimationFrame(frame))
  return { update }
}
