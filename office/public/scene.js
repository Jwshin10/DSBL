// The office floor. It only shows the state it is given: people walk to where their status puts them.

import { drawPerson, lookOf } from './people.js'

const W = 640
const H = 360
const INK = '#232a3d'
const WOOD = ['#c07a48', '#96562f', '#643620']
const WALL = ['#262838', '#3d3f55', '#55586f']

// Six rooms: Conference, Coding, and Marketing & Research along the top; Design, the Lobby and the Break Room below.
// Every place knows its way out. `out` leads from the seat to the room's `gate`, and the gate leads to the corridor.
const HALL = 169
const GATES = {
  conference: [{ x: 174, y: 143 }, { x: 174, y: HALL }],
  coding: [{ x: 320, y: 143 }, { x: 320, y: HALL }],
  studio: [{ x: 466, y: 143 }, { x: 466, y: HALL }],
  design: [{ x: 186, y: 256 }, { x: 216, y: 256 }, { x: 216, y: HALL }],
  break: [{ x: 454, y: 256 }, { x: 424, y: 256 }, { x: 424, y: HALL }],
  lobby: [],
}
const at = (room, x, y, ...out) => ({ room, x, y, out: out.map(([ox, oy]) => ({ x: ox, y: oy })) })
const upper = (room, xs, gap) => [86, 128].flatMap((y) => xs.map((x) => at(room, x, y, [x + gap, y], [x + gap, 143])))

const SEATS = {
  coding: upper('coding', [226, 273, 320, 367, 412], 23),
  studio: upper('studio', [466, 509, 552, 595], 21.5),
  design: [262, 316].flatMap((y) => [42, 90, 138].map((x) => at('design', x, y, [x + 24, y], [x + 24, y + 15], [186, y + 15]))),
}
/** Which room each department works in. */
const ROOM = { coding: 'coding', board: 'coding', design: 'design', research: 'studio', marketing: 'studio', ideas: 'studio' }
const HOME = {
  mina: at('lobby', 320, 238, [356, 238], [356, HALL]),
  gus: at('lobby', 400, 326, [370, 326], [370, HALL]),
}
const TABLE_XS = [52, 75, 98, 121, 144]
const TABLE = TABLE_XS.map((x) => at('conference', x, 96, [x, 82], [174, 82]))
const BENCHES = [272, 326]
const BREAK = [478, 530, 582, 504, 556, 608].flatMap((x) => BENCHES.map((y) => at('break', x, y, [x, y - 14], [454, y - 14])))
const DOOR = at('lobby', 320, 350, [320, 306], [284, 306], [284, HALL])
const OVERFLOW = [236, 252, 268].map((x) => at('lobby', x, 200, [x, HALL]))

/** Rewards for finished work, in the order they arrive. */
export const REWARDS = [
  { at: 1, name: 'A plant for the lounge' },
  { at: 2, name: 'Office cat' },
  { at: 4, name: 'Arcade machine' },
  { at: 7, name: 'Fish tank' },
  { at: 10, name: 'Neon sign' },
  { at: 15, name: 'Golden trophy' },
]

const same = (a, b) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5

/** The way from one place to another: through the doors and along the corridor, never through a wall. */
function route(from, to) {
  const leave = (place) => (from.room === to.room && from.room !== 'lobby' ? place.out : [...place.out, ...GATES[place.room]])
  return [...leave(from), ...leave(to).toReversed(), { x: to.x, y: to.y }]
}

/** Takes out detours that lead back to a point already on the way, as when someone turns around. */
function straighten(points) {
  const path = []
  for (const point of points) {
    const seen = path.findIndex((p) => same(p, point))
    if (seen >= 0) path.length = seen
    path.push(point)
  }
  return path
}

export function createScene(canvas, { onPick }) {
  const ctx = canvas.getContext('2d')
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const people = new Map()
  const sparks = []
  let state = null
  let floor = null
  let scale = 0
  let sending = 0
  let picked = null
  let last = performance.now()

  // ---- Who should be where ----------------------------------------------------

  const roomOf = (person) => ROOM[person.dept] ?? 'coding'

  function seatFor(person) {
    if (HOME[person.id]) return HOME[person.id]
    const taken = new Set([...people.values()].map((p) => p.seat))
    // A room can fill up. Then extra people wait in the lobby.
    return SEATS[roomOf(person)].find((s) => !taken.has(s)) ?? OVERFLOW[people.size % OVERFLOW.length]
  }

  function freeSpot(spots, actor) {
    if (spots.includes(actor.spot)) return actor.spot
    const taken = new Set([...people.values()].map((a) => a.spot))
    return spots.find((s) => !taken.has(s))
  }

  /** Planning and talks with the owner happen in the Conference Room. Whoever is free is in the Break Room. */
  function placeFor(person, actor, now) {
    if (HOME[person.id]) return actor.seat
    const meeting = person.status === 'scouting' || (person.status !== 'idle' && person.task === 'Talking with you')
    if (meeting) actor.spot = freeSpot(TABLE, actor)
    else if (person.status !== 'idle') actor.spot = null
    else if (now - actor.quietSince > 5000) actor.spot = freeSpot(BREAK, actor)
    return actor.spot ?? actor.seat
  }

  function go(actor, place) {
    if (actor.place === place) return
    actor.path = still.matches ? [] : straighten([...actor.path, ...route(actor.place, place)])
    actor.place = place
    if (still.matches) Object.assign(actor, { x: place.x, y: place.y })
  }

  function update(next) {
    const first = !state
    if (state) {
      if (next.stars > state.stars) celebrate()
      if (next.jobs.some((j) => j.status === 'shipping' && state.jobs.find((o) => o.id === j.id)?.status !== 'shipping')) sending = 1
    }
    state = next
    const now = performance.now()
    for (const person of next.staff) {
      let actor = people.get(person.id)
      if (!actor) {
        actor = { x: DOOR.x, y: DOOR.y, place: DOOR, path: [], look: lookOf(person), phase: Math.random() * 9, quietSince: first ? -Infinity : now }
        actor.seat = seatFor(person)
        actor.person = person
        if (first) {
          const place = placeFor(person, actor, now)
          Object.assign(actor, { x: place.x, y: place.y, place })
        }
        people.set(person.id, actor)
      }
      if (person.status === 'idle' && actor.person.status !== 'idle') actor.quietSince = now
      actor.person = person
      go(actor, placeFor(person, actor, now))
    }
    const here = new Set(next.staff.map((p) => p.id))
    for (const [id, actor] of people) {
      if (here.has(id) || actor.leaving) continue
      actor.leaving = true
      actor.seat = actor.spot = null
      go(actor, DOOR)
    }
  }

  function celebrate() {
    if (still.matches) return
    for (let i = 0; i < 90; i++) {
      sparks.push({ x: 320 + (Math.random() - 0.5) * 100, y: 320, vx: (Math.random() - 0.5) * 190, vy: -120 - Math.random() * 190, color: ['#f2c94c', '#e58f86', '#8fb8d8', '#9cc49a', '#f3ead7'][i % 5], life: 2.4 })
    }
  }

  // ---- The room itself, drawn once --------------------------------------------

  function paintFloor(g) {
    const r = (color, x, y, w, h) => {
      g.fillStyle = color
      g.fillRect(x, y, w, h)
    }
    const tiles = (x, y, w, h, base, line, size = 16) => {
      r(base, x, y, w, h)
      for (let ty = y + size; ty < y + h; ty += size) r(line, x, ty, w, 1)
      for (let tx = x + size; tx < x + w; tx += size) r(line, tx, y, 1, h)
      // A few tiles catch the light, so the floor is not one flat colour.
      for (let ty = 0; ty * size < h; ty++) for (let tx = 0; tx * size < w; tx++) if ((tx * 7 + ty * 5) % 11 === 0) r('rgba(255,255,255,.07)', x + tx * size, y + ty * size, Math.min(size, w - tx * size), Math.min(size, h - ty * size))
    }
    /** A room: its back wall, a skirting board, the floor and the shade under the wall. */
    const room = (x, y, w, h, wall, floorColor, line) => {
      r(wall, x, y, w, 34)
      r('rgba(255,255,255,.16)', x, y, w, 2)
      r('rgba(35,42,61,.10)', x, y + 26, w, 5)
      r(WALL[1], x, y + 31, w, 3)
      tiles(x, y + 34, w, h - 34, floorColor, line)
      r('rgba(35,42,61,.16)', x, y + 34, w, 3)
      r('rgba(35,42,61,.12)', x, y + 34, 3, h - 34)
    }
    const sign = (text, x, y) => {
      g.font = '8px Silkscreen'
      const w = Math.ceil(g.measureText(text).width) + 12
      r(INK, x - w / 2 - 1, y - 1, w + 2, 14)
      r(WALL[1], x - w / 2, y, w, 12)
      r(WALL[2], x - w / 2, y, w, 1)
      g.fillStyle = '#f3ead7'
      g.textAlign = 'center'
      g.fillText(text, x, y + 9)
    }
    const plant = (x, y, tall = true) => {
      r('rgba(35,42,61,.2)', x - 6, y - 1, 12, 2)
      r('#8a4f33', x - 4, y - 8, 8, 8)
      r('#a86544', x - 5, y - 9, 10, 3)
      const leaves = tall
        ? [[-1, -22, 2, 13, 1], [-8, -20, 7, 5, 0], [2, -22, 7, 5, 0], [-6, -26, 6, 5, 2], [1, -29, 6, 6, 1], [-8, -14, 6, 4, 1], [3, -15, 6, 4, 2], [-3, -31, 4, 5, 0]]
        : [[-6, -13, 5, 4, 0], [1, -14, 6, 4, 1], [-3, -17, 6, 6, 2]]
      for (const [dx, dy, w, h, c] of leaves) r(['#3d7a45', '#2f6138', '#58994f'][c], x + dx, y + dy, w, h)
    }
    const books = (x, y, w, rows) => {
      r(INK, x - 1, y - 1, w + 2, rows * 11 + 4)
      r(WOOD[2], x, y, w, rows * 11 + 2)
      for (let row = 0; row < rows; row++) {
        r('#3b2117', x + 2, y + 2 + row * 11, w - 4, 9)
        for (let i = 0; i < (w - 6) / 3; i++) {
          const h = 5 + ((i * 7 + row * 3 + x) % 4)
          if ((i + row * 2) % 7 !== 5) r(['#a8483f', '#46709c', '#c79a48', '#5d8a5f', '#d8cbb0', '#7d5f97'][(i * 5 + row + x) % 6], x + 3 + i * 3, y + 11 + row * 11 - h, 2, h)
        }
      }
    }
    const frame = (x, y, w, h, back) => {
      r(INK, x - 1, y - 1, w + 2, h + 2)
      r(back, x, y, w, h)
    }

    // The building
    r(WALL[0], 6, 12, 628, 342)
    r(WALL[2], 8, 14, 624, 2)
    r(WALL[1], 8, 16, 624, 334)
    r(WALL[0], 8, 346, 624, 6)

    // Lobby and corridor
    tiles(16, 156, 608, 26, '#cdbcb0', '#c4b2a7')
    tiles(206, 182, 228, 164, '#cdbcb0', '#c4b2a7')
    r('rgba(35,42,61,.16)', 16, 156, 608, 3)

    room(16, 18, 180, 132, '#eedccd', '#a58f86', '#9b867d')
    room(202, 18, 236, 132, '#c6c4dc', '#73768f', '#6b6e87')
    room(444, 18, 180, 132, '#eedccd', '#b3b1bf', '#aaa8b7')
    room(16, 187, 184, 159, '#d3cde4', '#8b8ca4', '#83849c')
    room(440, 187, 184, 159, '#eedccd', '#888ca2', '#80849a')

    // Walls between the rooms, with a gap wherever there is a door
    const wall = (x, y, w, h) => {
      r(WALL[1], x, y, w, h)
      r(WALL[2], x, y, w, 1)
      r(WALL[0], x, y + h - 1, w, 1)
    }
    wall(16, 150, 146, 7)
    wall(186, 150, 122, 7)
    wall(332, 150, 122, 7)
    wall(478, 150, 146, 7)
    wall(16, 181, 190, 6)
    wall(434, 181, 190, 6)
    for (const x of [196, 438]) r(WALL[0], x, 18, 6, 132)
    for (const [x, inside] of [[200, 5], [434, 0]]) {
      r(WALL[0], x, 187, 6, 48)
      r(WALL[0], x, 264, 6, 82)
      r(WALL[2], x + inside, 187, 1, 48)
      r(WALL[2], x + inside, 264, 1, 82)
      r('#b9a89d', x, 235, 6, 29)
    }
    for (const x of [162, 308, 454]) {
      r('#b9a89d', x, 150, 24, 7)
      r('rgba(255,255,255,.18)', x, 150, 24, 1)
    }

    // Conference Room: cabinets and plants. The big screen and the notebook change, so they are drawn live.
    for (const x of [26, 188]) plant(x, 66)
    r('rgba(35,42,61,.14)', 34, 112, 128, 4)
    sign('CONFERENCE ROOM', 106, 13)

    // Coding Department: server racks and a code sign
    for (const x of [208, 418]) {
      r(INK, x - 1, 27, 16, 42)
      r('#343748', x, 28, 14, 40)
      for (let i = 0; i < 6; i++) r('#1d2030', x + 2, 31 + i * 6, 10, 4)
    }
    frame(384, 25, 24, 18, '#3a3d63')
    g.fillStyle = '#e8e4f4'
    g.font = 'bold 9px Silkscreen'
    g.textAlign = 'center'
    g.fillText('</>', 396.5, 37)
    frame(236, 28, 20, 15, '#f2efe6')
    for (const [i, w] of [12, 8, 14, 6].entries()) r(['#8088b8', '#c79a48', '#8088b8', '#5d8a5f'][i], 239, 31 + i * 3, w, 1)
    plant(206 + 6, 148, false)
    sign('CODING DEPARTMENT', 320, 13)

    // Marketing & Research: pinboard, growth chart, books
    frame(456, 28, 34, 19, '#a8764b')
    for (const [dx, dy, c] of [[3, 3, '#f0d98a'], [12, 2, '#e8a79c'], [22, 4, '#a9c8e0'], [5, 11, '#b7d3a8'], [15, 11, '#f0d98a'], [24, 12, '#e8e0cf']]) r(c, 456 + dx, 28 + dy, 6, 5)
    frame(504, 27, 38, 21, '#fbf7ee')
    for (let i = 0; i < 7; i++) r('#6f94c4', 508 + i * 4.5, 45 - (3 + i * 2), 3, 3 + i * 2)
    r('#c4574f', 508, 30, 12, 1)
    books(558, 26, 34, 2)
    plant(610, 64)
    sign('MARKETING & RESEARCH', 534, 13)

    // Work pinned up over the desks
    frame(96, 196, 14, 18, '#5d6b9c')
    r('#e3c27a', 100, 200, 6, 6)
    r('#f3ead7', 98, 209, 10, 1)
    frame(116, 196, 14, 18, '#c98a6b')
    r('#f6f0e4', 119, 200, 8, 7)
    r('#3d7a45', 121, 202, 4, 4)

    // Design: mood board, swatches, posters, an easel
    frame(42, 195, 30, 20, '#f6f0e4')
    for (const [dx, dy, w, h, c] of [[2, 2, 12, 8, '#e3a07c'], [16, 2, 11, 5, '#8fb0c9'], [16, 9, 11, 8, '#d9c6a0'], [2, 12, 12, 5, '#9db58f']]) r(c, 42 + dx, 195 + dy, w, h)
    for (const [i, c] of ['#a8483f', '#d08a54', '#e3c27a', '#8ea878', '#6f94b0', '#8a78a4'].entries()) r(c, 142 + i * 7, 199, 6, 12)
    r(INK, 141, 198, 43, 1)
    r(INK, 141, 211, 43, 1)
    plant(24, 240)
    r(WOOD[2], 173, 219, 2, 22)
    r(WOOD[2], 187, 219, 2, 22)
    frame(171, 214, 20, 17, '#fbf7ee')
    r('#f0c98a', 172, 215, 18, 8)
    r('#d98a80', 172, 223, 18, 3)
    r('#6d7f98', 172, 226, 18, 4)
    r('#fff3c8', 179, 218, 5, 5)
    plant(26, 344, false)
    sign('DESIGN', 100, 177)

    // Break Room: kitchen, drinks, fridge
    r(INK, 451, 203, 78, 26)
    r('#e9dfd2', 452, 204, 76, 5)
    r('#8f6a50', 452, 209, 76, 19)
    for (let i = 0; i < 4; i++) {
      r('#a57d60', 453 + i * 19, 211, 17, 15)
      r('#e9dfd2', 466 + i * 19, 217, 2, 3)
    }
    r('#2b2f3d', 457, 192, 13, 12)
    r('#c4574f', 460, 194, 3, 2)
    r('#e9dfd2', 460, 199, 7, 4)
    r('#c9d0d6', 478, 196, 18, 8)
    r('#59708c', 480, 198, 11, 4)
    for (const [x, c] of [[504, '#c79a48'], [511, '#a8483f'], [518, '#46709c']]) r(c, x, 199, 5, 5)
    r(INK, 543, 190, 25, 41)
    r('#3a4f86', 544, 191, 23, 39)
    r('#141a2a', 547, 194, 12, 25)
    for (let i = 0; i < 12; i++) r(['#e3c27a', '#d98a80', '#8fb8d8', '#8ea878'][(i * 7) % 4], 549 + (i % 3) * 3, 197 + Math.floor(i / 3) * 6, 2, 3)
    r('#e9dfd2', 562, 197, 3, 5)
    r('#141a2a', 547, 222, 14, 5)
    r(INK, 577, 188, 22, 43)
    r('#d9dee4', 578, 189, 20, 41)
    r('#aab3bf', 578, 204, 20, 1)
    r('#7f8894', 581, 197, 2, 5)
    r('#7f8894', 581, 208, 2, 8)
    plant(449, 344)
    sign('BREAK ROOM', 490, 177)

    // Lobby: the wall behind reception, the mat, a place to sit, the front door
    r(INK, 281, 187, 78, 27)
    r('#efe2d6', 282, 188, 76, 25)
    r(WALL[1], 282, 211, 76, 3)
    frame(302, 189, 36, 21, '#4c5596')
    // A map pin, for the places Linger remembers
    r('#f3ead7', 316, 192, 8, 8)
    r('#f3ead7', 314, 194, 12, 4)
    r('#4c5596', 318, 194, 4, 4)
    r('#f3ead7', 317, 200, 6, 2)
    r('#f3ead7', 319, 202, 2, 4)
    plant(272, 216)
    plant(376, 212)
    r('#8d8a9c', 279, 262, 82, 33)
    r('#c9c4cf', 281, 264, 78, 29)
    r('#6c6a80', 282, 265, 76, 27)
    g.fillStyle = '#f3ead7'
    g.textAlign = 'center'
    g.font = 'bold 10px Silkscreen'
    g.fillText(state.name.toUpperCase().slice(0, 12), 320, 282, 70)
    books(236, 216, 34, 2)
    r('#34548c', 226, 246, 54, 54)
    r('#4066a4', 228, 248, 50, 50)
    for (const [x, inner] of [[230, 236], [264, 262]]) {
      r('#262b3d', x, 260, 12, 26)
      r('#3b4260', inner, 263, 6, 20)
    }
    r(WOOD[2], 246, 264, 15, 18)
    r(WOOD[0], 246, 262, 15, 15)
    r('#e9dfd2', 251, 267, 4, 4)
    // Water cooler
    r('rgba(35,42,61,.2)', 409, 217, 16, 2)
    r('#8fc3e8', 411, 190, 11, 11)
    r('#eef2f4', 410, 201, 13, 17)
    r('#4f7fa8', 413, 205, 2, 3)
    r('#c4574f', 417, 205, 2, 3)
    // Front door
    r(WALL[0], 286, 340, 68, 14)
    r('#a9c8e0', 292, 343, 27, 9)
    r('#a9c8e0', 321, 343, 27, 9)
    r('rgba(255,255,255,.5)', 295, 343, 4, 9)
    r('rgba(255,255,255,.5)', 324, 343, 4, 9)
    r('#3d3f55', 296, 326, 48, 12)
    r('#5b5d76', 298, 328, 44, 8)
    for (const x of [276, 354]) plant(x, 344)
  }

  // ---- Things that move or change ---------------------------------------------

  const r = (color, x, y, w, h) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }

  /** The city around the building, with the light of the real time of day. */
  function outside(date) {
    const hour = date.getHours() + date.getMinutes() / 60
    const night = hour < 5.5 || hour >= 20
    const [sky, far, near] = night ? ['#1f2747', '#2b3358', '#222946'] : hour < 7.5 ? ['#eab79a', '#b98f93', '#8a7186'] : hour >= 17.5 ? ['#e09a80', '#a87682', '#765a76'] : ['#9cc9ea', '#7fa0c4', '#62809f']
    r(sky, 0, 0, W, 12)
    for (let x = 0, i = 0; x < W; i++) {
      const w = 14 + ((i * 11) % 17)
      const h = 3 + ((i * 7) % 8)
      r(i % 2 ? far : near, x, 12 - h, w, h)
      for (let k = 2; k < w - 2; k += 4) if ((i + k) % 3 === 0 && h > 5) r(night ? '#f0cf7a' : 'rgba(255,255,255,.45)', x + k, 14 - h, 1, 2)
      x += w + ((i * 5) % 6)
    }
    for (const x of [0, 634]) {
      r(night ? '#233a35' : '#4d7a55', x, 12, 6, H - 12)
      for (let y = 14; y < H; y += 9) r(night ? '#1b2e2b' : '#3f6848', x + ((y / 9) % 2 ? 0 : 3), y, 3, 5)
    }
    r(night ? '#2a2d42' : '#6e7188', 0, 354, W, 6)
    // Lamps are on after dark
    if (night) for (const [x, y, w, h] of [[16, 52, 180, 98], [202, 52, 236, 98], [444, 52, 180, 98], [16, 221, 184, 125], [440, 221, 184, 125], [206, 159, 228, 187]]) r('rgba(255,196,120,.07)', x, y, w, h)
  }

  /** The things on the walls that show what is going on. */
  function screens(t) {
    // Conference Room: big ideas on the screen, and the shared notebook beside it
    const ideas = state.pitches.filter((p) => p.status === 'open').length
    const planning = state.staff.some((s) => s.status === 'scouting')
    r(INK, 71, 27, 54, 23)
    r(ideas || planning ? '#1f3a57' : '#2f3a52', 72, 28, 52, 21)
    for (let i = 0; i < Math.min(ideas, 4); i++) {
      r('#f2c94c', 78 + i * 12, 32, 6, 6)
      r('#fff3c8', 80 + i * 12, 33, 2, 2)
      r('#c9c4cf', 79 + i * 12, 39, 4, 2)
    }
    if (planning) for (let i = 0; i < 6; i++) r('#8fb8d8', 77 + i * 8, 45, 1 + ((Math.floor(t / 300) + i) % 6), 1)
    r(INK, 138, 28, 30, 21)
    r('#fbf7ee', 139, 29, 28, 19)
    r('#a8483f', 143, 29, 1, 19)
    const lines = Math.min(state.notebook?.lessons.length ?? 0, 6)
    for (let i = 0; i < 6; i++) r(i < lines ? '#55586f' : '#e3dccf', 146, 32 + i * 2.6, i < lines ? 10 + ((i * 7) % 8) : 18, 1)
    // Coding: the server lights blink while something is being checked
    const checking = state.jobs.some((j) => j.status === 'checking')
    for (const x of [208, 418]) for (let i = 0; i < 6; i++) r((Math.floor(t / (checking ? 140 : 1300)) + i * 3) % 4 ? '#5fae6b' : '#2c4a3a', x + 10, 32 + i * 6, 1, 2)
  }

  /** Furniture with people behind and in front of it, from the back of a room to the front. */
  function furniture() {
    const layers = []
    for (const x of TABLE_XS) layers.push([95, () => chair(x, 94, INK)], [126, () => chair(x, 130, INK)])
    layers.push([96.5, () => {
      r(WOOD[0], 34, 88, 128, 13)
      r('rgba(255,255,255,.12)', 34, 88, 128, 1)
      r(WOOD[1], 34, 101, 128, 9)
      r(WOOD[2], 34, 109, 128, 2)
      r('#2b2f3d', 84, 91, 28, 6)
      for (const x of [58, 128]) r('#fffaf0', x, 91, 8, 5)
    }])
    for (const y of BENCHES) {
      for (const x of [478, 504, 530, 556, 582, 608]) layers.push([y - 2, () => chair(x, y - 2, '#6b5a8e')])
      layers.push([y + 0.5, () => {
        r('rgba(35,42,61,.18)', 466, y + 9, 154, 2)
        r('#efe4d3', 466, y - 6, 154, 6)
        r('#c9b9a4', 466, y, 154, 3)
        for (const x of [474, 540, 608]) r('#55586f', x, y + 3, 3, 7)
        for (const [x, c] of [[490, '#c4574f'], [544, '#4f7fa8'], [596, '#c79a48']]) r(c, x, y - 7, 4, 4)
      }])
    }
    return layers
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
    if (!actor || actor.place !== actor.seat || actor.path.length) {
      r(INK, x - 6, y - 18, 12, 10)
      r(WALL[1], x - 5, y - 17, 10, 8)
    }
    r(WOOD[0], x - width / 2, top, width, 5)
    r(WOOD[1], x - width / 2, top + 5, width, 9)
    r(WOOD[2], x - width / 2, top + 13, width, 1)
    monitor(x - width / 2 + 2, top - 9, person && ['working', 'thinking'].includes(person.status) && actor.place === actor.seat && !actor.path.length, t)
    // Papers and a mug, a little different on each desk
    const kind = Math.round(x + y) % 3
    if (kind !== 1) r('#f3ead7', x + width / 2 - 12, top + 1, 7, 3)
    if (kind !== 0) r(kind === 1 ? '#a8483f' : '#4f7fa8', x + width / 2 - 4, top - 2, 3, 4)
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

  function chair(x, y, color) {
    r(color, x - 6, y - 13, 12, 10)
    r('rgba(35,42,61,.25)', x - 6, y - 5, 12, 2)
  }

  function rewards() {
    const has = (n) => state.stars >= n
    const t = performance.now()
    const layers = []
    if (has(1)) layers.push([244, () => {
      r('#8a4f33', 390, 234, 11, 10)
      r('#3d7a45', 388, 221, 15, 12)
      r('#58994f', 391, 214, 9, 12)
      r('#d98aa0', 390, 218, 3, 3)
      r('#e3c27a', 398, 222, 3, 3)
    }])
    if (has(4)) layers.push([231, () => {
      r('#4a3a78', 603, 188, 17, 42)
      r('#f2c94c', 603, 188, 17, 4)
      r('#17202e', 605, 195, 13, 11)
      r(['#e58f86', '#9cc49a', '#8fb8d8'][Math.floor(t / 300) % 3], 607 + (Math.floor(t / 180) % 8), 200, 2, 2)
      r('#2f2552', 603, 208, 17, 4)
      r('#c4574f', 607, 207, 2, 2)
    }])
    if (has(7)) layers.push([330, () => {
      r(WOOD[2], 220, 320, 40, 10)
      r('#8fc3e8', 220, 304, 40, 16)
      r('#e6d8ba', 220, 317, 40, 3)
      for (const [i, c] of ['#e88b4d', '#f2c94c', '#e58f86'].entries()) r(c, 223 + (Math.sin(t / (1500 + i * 400) + i * 2) + 1) * 15, 306 + i * 4, 4, 2)
    }])
    if (has(10)) layers.push([1, () => {
      ctx.font = 'bold 9px Silkscreen'
      ctx.textAlign = 'center'
      ctx.fillStyle = Math.floor(t / 1700) % 9 ? '#e4577e' : '#8f5468'
      ctx.fillText('SHIP IT', 338, 38)
    }])
    if (has(15)) layers.push([239, () => {
      r('#f2c94c', 335, 218, 10, 7)
      r('#d6a62f', 338, 225, 4, 5)
      r('#f2c94c', 333, 220, 14, 2)
    }])
    if (has(2)) {
      const nap = Math.floor(t / 9000) % 3 === 0
      const x = nap ? 253 : 300 + Math.sin(t / 5000) * 40
      const y = nap ? 297 : 314
      layers.push([y, () => {
        r('#e0a05a', x - 5, y - 5, 10, 5)
        r('#e0a05a', x + (nap ? 3 : 4), y - 9, 6, 6)
        r('#c07f3e', x + 4, y - 11, 2, 2)
        r('#c07f3e', x + 8, y - 11, 2, 2)
        r('#c07f3e', x - 8, y - (Math.floor(t / 600) % 2 ? 9 : 7), 3, 5)
        if (!nap) for (const dx of [-4, 3]) r('#c07f3e', x + dx, y, 2, 2)
      }])
    }
    return layers
  }

  /** One parcel by the front door for each finished piece of work waiting for the owner. */
  function parcels(t, dt) {
    const box = (x, y) => {
      r('rgba(35,42,61,.18)', x - 1, y + 12, 16, 2)
      r('#d8ad78', x, y, 14, 13)
      r('#b98552', x, y + 10, 14, 3)
      r('#f2c94c', x + 6, y, 2, 13)
    }
    const waiting = state.jobs.filter((j) => ['ready', 'held'].includes(j.status)).length
    for (let i = 0; i < Math.min(waiting, 6); i++) box(382 + (i % 3) * 16, 284 - Math.floor(i / 3) * 13 - (still.matches ? 0 : Math.abs(Math.sin(t / 420 + i)) * 1.5))
    if (waiting) tag(`${waiting} for you`, 404, 260, '#e6b84c', INK)
    if (sending <= 0) return
    // A parcel on its way out of the door
    sending = still.matches ? 0 : Math.max(0, sending - dt / 3)
    box(313 + sending * 60, 334 - sending * 16)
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
    if (person.say && Date.now() - person.say.at < 9000) return bubble(short(person.say.text, 30), actor.x, y, { back: '#fdf0c4' })
    if (person.status === 'thinking') return bubble('.'.repeat(1 + (Math.floor(t / 400) % 3)).padEnd(3), actor.x, y)
    if (person.status !== 'idle' && person.activity) bubble(short(person.activity, 21), actor.x, y)
  }

  // ---- One frame ----------------------------------------------------------------

  function move(actor, now, dt) {
    let left = dt * (82)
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
    // After a few quiet moments, whoever is free goes to the Break Room.
    if (!actor.path.length && !actor.leaving) go(actor, placeFor(actor.person, actor, now))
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
    outside(new Date())
    screens(now)
    parcels(now, dt)
    const list = [...people.entries()]
    for (const [id, actor] of list) {
      move(actor, now, dt)
      if (actor.leaving && !actor.path.length) people.delete(id)
    }
    // Paint from the back of the room to the front.
    const layers = [...furniture(), ...rewards()]
    for (const seats of Object.values(SEATS)) {
      for (const seat of seats) {
        const actor = list.map(([, a]) => a).find((a) => a.seat === seat)
        layers.push([seat.y + 0.5, () => desk(seat, actor, now)])
      }
    }
    for (const [id, seat] of Object.entries(HOME)) layers.push([seat.y + 0.5, () => desk(seat, people.get(id), now, id === 'gus' ? 38 : 64)])
    for (const [, actor] of list) {
      const busy = !actor.path.length && actor.place === actor.seat && actor.person.status === 'working'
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
    for (const [id, actor] of list) if (!actor.leaving && (actor.path.length || actor.place !== actor.seat || id === picked)) plate(actor.person.name, actor.x, actor.y + 2, id === picked ? '#f2c94c' : '#fffaf0')
    const ideas = state.pitches.filter((p) => p.status === 'open').length
    if (ideas) tag(`${ideas} big ${ideas === 1 ? 'idea' : 'ideas'} for you`, 98, 57, '#c23a43', '#fffaf0')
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
