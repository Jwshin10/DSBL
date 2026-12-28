// The office floor. It only shows the state it is given: people walk to where their status puts them.
// The rooms are a picture, floor.webp. Every place below is measured in that picture's own pixels.

import { drawPerson, lookOf } from './people.js'

const W = 640
const H = 360
const PICTURE = 1672 / W
const INK = '#232a3d'

const px = (n) => n / PICTURE
const point = ([x, y]) => ({ x: px(x), y: px(y) })

// Where people can walk: points, and which of them connect. Doors are the only way between rooms.
const WAYS = {
  conference: [472, 298], conferenceDoor: [472, 410],
  coding: [645, 296], codingDoor: [645, 410],
  studio: [1199, 302], studioDoor: [1199, 410],
  west: [413, 410], design: [413, 748], designLane: [413, 822],
  east: [1366, 410], breakRoom: [1366, 762],
  left: [645, 475], middle: [836, 475], right: [1010, 475], rightTop: [1010, 410],
  entrance: [836, 675], outside: [836, 862],
}
const LINKS = [
  ['conference', 'conferenceDoor'], ['conferenceDoor', 'west'], ['conferenceDoor', 'codingDoor'], ['coding', 'codingDoor'],
  ['codingDoor', 'left'], ['left', 'middle'], ['middle', 'right'], ['right', 'rightTop'], ['rightTop', 'studioDoor'],
  ['studio', 'studioDoor'], ['studioDoor', 'east'], ['east', 'breakRoom'], ['west', 'design'], ['design', 'designLane'],
  ['middle', 'entrance'], ['entrance', 'outside'],
]

/** A place to be. `way` is the walking point it hangs on, and `out` leads from the place to that point. */
const at = (way, x, y, out = [], more = {}) => ({ way, ...point([x, y]), out: out.map(point), ...more })
/** At a desk that faces the wall, we see someone's back while they work. */
const BACK = { back: true }

export const SEATS = {
  coding: [
    ...[727, 838, 948].map((x) => at('coding', x, 162, [[x, 174], [660, 174], [660, 296]], { label: 178 })),
    ...[793, 887, 708, 970].map((x) => at('coding', x, 270, [[x, 296]], { ...BACK, label: 283 })),
    ...[787, 889].map((x) => at('coding', x, 162, [[x, 174], [660, 174], [660, 296]], { label: 178 })),
  ],
  studio: [
    at('studio', 1201, 262, [[1201, 302]], { ...BACK, label: 274 }),
    at('studio', 1275, 262, [[1275, 302]], { ...BACK, label: 274 }),
    at('studio', 1422, 262, [[1422, 226], [1346, 226], [1346, 302]], { label: 262 }),
    at('studio', 1370, 288, [[1346, 302]]),
    at('studio', 1470, 288, [[1500, 302]]),
    at('studio', 1420, 303, [], { ...BACK, label: 306 }),
    at('studio', 1446, 218, [[1346, 226], [1346, 302]]),
  ],
  design: [
    ...[517, 601, 253, 197].map((x) => at('designLane', x, 796, [[x, 822]], { ...BACK, label: 806 })),
    at('designLane', 341, 812, [[341, 822]]),
    at('designLane', 652, 800, [[652, 822]]),
  ],
}
/** Which room each department works in. */
const ROOM = { coding: 'coding', board: 'coding', design: 'design', research: 'studio', marketing: 'studio', ideas: 'studio' }
const HOME = {
  mina: at('middle', 868, 432, [], { label: 436 }),
  gus: at('west', 292, 508),
}
export const TABLE = [245, 348, 451, 297, 399].map((x) => at('conference', x, 236, [[x, 196], [512, 196], [512, 298]], { label: 240 }))
export const BREAK = [
  [1105, 800], [1212, 798], [1427, 795], [1015, 805], [1300, 800], [1541, 795], [1258, 785], [1160, 822], [1484, 822], [1240, 765], [1060, 822], [1395, 822], [1130, 752], [1366, 815],
].map(([x, y]) => at('breakRoom', x, y, [[x, y]]))
const DOOR = at('outside', 836, 862)
const OVERFLOW = [[1330, 500], [1290, 540], [1420, 560]].map(([x, y]) => at('east', x, y, [[1366, y]]))

/** The parts of the picture that stand in front of someone: [left, top, right, bottom], and the line that decides who is in front. */
const FRONT = [
  { line: 262, parts: [[226, 206, 474, 272]] },
  { line: 200, parts: [[703, 130, 751, 163], [763, 152, 812, 188], [804, 132, 872, 166], [865, 152, 913, 188], [925, 130, 972, 163], [677, 164, 1000, 246]] },
  ...[708, 793, 887, 970].map((x) => ({ line: 278, parts: [[x - 17, 242, x + 17, 270]] })),
  ...[1201, 1275].map((x) => ({ line: 270, parts: [[x - 17, 233, x + 17, 262]] })),
  { line: 280, parts: [[1392, 241, 1448, 280], [1383, 250, 1457, 270]] },
  { line: 305, parts: [[1402, 279, 1437, 304]] },
  ...[[197, 768], [253, 768], [517, 768], [601, 768]].map(([x, y]) => ({ line: 803, parts: [[x - 16, y, x + 16, y + 28]] })),
  { line: 450, parts: [[751, 405, 925, 457], [893, 381, 922, 411]] },
]

/** The outline of each room with a light switch. The lobby is always lit. */
const LIGHTS = {
  conference: [[125, 48], [558, 48], [556, 313], [112, 313]],
  coding: [[577, 48], [1103, 48], [1103, 307], [577, 307]],
  studio: [[1115, 48], [1550, 48], [1559, 313], [1115, 313]],
  design: [[99, 567], [345, 567], [345, 603], [391, 603], [391, 722], [435, 722], [435, 612], [672, 612], [672, 628], [692, 628], [692, 827], [80, 827], [99, 590]],
  breakRoom: [[982, 630], [1002, 630], [1002, 613], [1342, 613], [1342, 738], [1391, 738], [1391, 613], [1582, 613], [1597, 827], [984, 827]],
}
const BUILDING = [[108, 30], [1583, 30], [1640, 902], [36, 902]]

/** The room someone stands in, or null for the lobby and outside. */
export function roomAt(place) {
  const [x, y] = [place.x * PICTURE, place.y * PICTURE]
  for (const [name, outline] of Object.entries(LIGHTS)) {
    let inside = false
    outline.forEach(([ax, ay], i) => {
      const [bx, by] = outline.at(i - 1)
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside
    })
    if (inside) return name
  }
  return null
}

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

/** The shortest chain of walking points from one to the other. */
function chain(from, to) {
  const queue = [[from]]
  const seen = new Set([from])
  while (queue.length) {
    const path = queue.shift()
    const last = path.at(-1)
    if (last === to) return path
    for (const link of LINKS) {
      const next = link[0] === last ? link[1] : link[1] === last ? link[0] : null
      if (next && !seen.has(next)) seen.add(next), queue.push([...path, next])
    }
  }
  return []
}

/** The way from one place to another: through the doors, never through a wall. */
function route(from, to) {
  return [...from.out, ...chain(from.way, to.way).map((name) => point(WAYS[name])), ...to.out.toReversed(), { x: to.x, y: to.y }]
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
  const floor = new Image()
  floor.src = 'floor.webp'
  // The same picture after dark: rooms with their lamps off, and the city at night. Lobby light falls in through the doors.
  const dark = new Image()
  dark.src = 'floor-dark.webp'
  // The floor as it is lit right now, mixed from the two pictures whenever a light changes
  const ground = document.createElement('canvas')
  const mix = ground.getContext('2d')
  let mixed = ''
  let scale = 0
  let sending = 0
  let picked = null
  let last = performance.now()
  // The cat has its own clock, which stands still while it is being petted
  const cat = { clock: performance.now(), x: 0, y: 0, here: false, petted: -Infinity }
  const hearts = []
  // For each room: how far its lamps are on, from 0 to 1, and when someone was last in it
  const lights = new Map(Object.keys(LIGHTS).map((name) => [name, { on: null, seen: -Infinity, starting: false }]))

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
    const meeting = ['scouting', 'meeting'].includes(person.status) || (person.status !== 'idle' && person.task === 'Talking with you')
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
      sparks.push({ x: 320 + (Math.random() - 0.5) * 100, y: 230, vx: (Math.random() - 0.5) * 190, vy: -120 - Math.random() * 190, color: ['#f2c94c', '#e58f86', '#8fb8d8', '#9cc49a', '#f3ead7'][i % 5], life: 2.4 })
    }
  }

  // ---- Things that move or change ---------------------------------------------

  const r = (color, x, y, w, h) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }

  /** How dark the city is at the real time of day. Inside, the lamps decide. */
  function evening(date) {
    const hour = date.getHours() + date.getMinutes() / 60
    return hour < 6 || hour >= 20 ? 1 : hour < 8 || hour >= 18 ? 0.5 : 0
  }

  /** A room's light is on while someone is in it, and goes off a moment after the last one leaves. */
  function lamps(now, dt) {
    for (const actor of people.values()) {
      const room = roomAt(actor)
      if (room) lights.get(room).seen = now
    }
    for (const light of lights.values()) {
      const goal = now - light.seen < 1500 ? 1 : 0
      if (still.matches || light.on === null) light.on = goal
      if (goal && !light.on) light.starting = true
      light.on = goal ? Math.min(1, light.on + dt / 0.6) : Math.max(0, light.on - dt / 0.9)
      if (light.on === 1 || !goal) light.starting = false
    }
  }

  /** Ceiling lamps catch, dip once, then come up. They fade out evenly. */
  function brightness({ on, starting }) {
    if (!starting) return on * on * (3 - 2 * on)
    return on < 0.15 ? on * 4 : on < 0.35 ? 0.6 - (on - 0.15) * 1.5 : 0.3 + ((on - 0.35) / 0.65) * 0.7
  }

  function lightFloor() {
    const dusk = evening(new Date())
    const levels = [...lights].map(([name, light]) => [name, brightness(light)])
    const next = [dusk, ...levels.map(([, level]) => level.toFixed(3))].join()
    if (next === mixed) return
    mixed = next
    if (ground.width !== floor.naturalWidth) Object.assign(ground, { width: floor.naturalWidth, height: floor.naturalHeight })
    mix.globalAlpha = 1
    mix.drawImage(floor, 0, 0)
    const darken = (amount, outline, outside) => {
      if (!amount) return
      mix.save()
      mix.beginPath()
      if (outside) mix.rect(0, 0, ground.width, ground.height)
      outline.forEach(([x, y], i) => (i ? mix.lineTo(x, y) : mix.moveTo(x, y)))
      mix.closePath()
      mix.clip('evenodd')
      mix.globalAlpha = amount
      mix.drawImage(dark, 0, 0)
      mix.restore()
    }
    darken(dusk, BUILDING, true)
    for (const [name, level] of levels) darken(1 - level, LIGHTS[name])
  }

  /** Cuts pieces out of the picture again, so that people can stand behind them. */
  function front(parts) {
    for (const [x0, y0, x1, y1] of parts) ctx.drawImage(ground, x0, y0, x1 - x0, y1 - y0, px(x0), px(y0), px(x1 - x0), px(y1 - y0))
  }

  function plate(name, x, y, color) {
    ctx.font = '6px Silkscreen'
    ctx.textAlign = 'center'
    const w = Math.ceil(ctx.measureText(name).width) + 6
    r(color, x - w / 2, y, w, 7)
    ctx.fillStyle = INK
    ctx.fillText(name, x, y + 5.4)
  }

  /** Rewards and the cat. Each is drawn around its own spot in the picture. */
  function rewards(t) {
    const has = (n) => state.stars >= n
    const layers = []
    const add = (x, y, paint) => layers.push([px(y), () => {
      ctx.save()
      ctx.translate(Math.round(px(x)), Math.round(px(y)))
      paint()
      ctx.restore()
    }])
    /** A block with a dark edge, like everything else in the picture. */
    const block = (color, x, y, w, h) => {
      r('#12111c', x - 0.7, y - 0.7, w + 1.4, h + 1.4)
      r(color, x, y, w, h)
    }
    if (has(1)) add(700, 560, () => {
      block('#8a4f33', -5, -8, 10, 8)
      block('#3d7a45', -7, -19, 14, 11)
      block('#58994f', -4, -25, 9, 10)
      r('#d98aa0', -5, -20, 3, 3)
      r('#e3c27a', 3, -17, 3, 3)
      r('#d98aa0', 0, -24, 2, 2)
    })
    if (has(4)) add(1520, 592, () => {
      block('#4a3a78', -9, -40, 18, 40)
      r('#f2c94c', -9, -40, 18, 4)
      block('#17202e', -7, -33, 14, 11)
      r(['#e58f86', '#9cc49a', '#8fb8d8'][Math.floor(t / 300) % 3], -5 + (Math.floor(t / 180) % 9), -28, 2, 2)
      r('#2f2552', -9, -20, 18, 4)
      r('#c4574f', -5, -21, 2, 2)
    })
    if (has(7)) add(1290, 590, () => {
      block('#643620', -20, -10, 40, 10)
      block('#7db6e0', -20, -27, 40, 16)
      r('#e6d8ba', -20, -13, 40, 2)
      r('#3d7a45', 12, -20, 2, 7)
      for (const [i, c] of ['#e88b4d', '#f2c94c', '#e58f86'].entries()) r(c, -18 + (Math.sin(t / (1500 + i * 400) + i * 2) + 1) * 15, -25 + i * 4, 4, 2)
    })
    if (has(10)) add(1395, 338, () => {
      ctx.font = 'bold 9px Silkscreen'
      ctx.textAlign = 'center'
      ctx.fillStyle = Math.floor(t / 1700) % 9 ? '#e4577e' : '#8f5468'
      ctx.fillText('SHIP IT', 0, 0)
    })
    if (has(15)) add(776, 452, () => {
      block('#f2c94c', -4, -25, 8, 6)
      r('#d6a62f', -2, -18, 4, 4)
      r('#f2c94c', -6, -24, 12, 2)
    })
    if (has(2)) {
      const nap = Math.floor(cat.clock / 9000) % 3 === 0
      const turn = Math.cos(cat.clock / 5000) < 0 ? -1 : 1
      const [x, y] = nap ? [533, 578] : [740 + Math.sin(cat.clock / 5000) * 90, 622]
      Object.assign(cat, { here: true, x: px(x), y: px(y) })
      add(x, y, () => {
        ctx.scale(nap ? 1 : turn, 1)
        block('#c07f3e', -8, Math.floor(t / 600) % 2 ? -9 : -7, 3, 5)
        block('#e0a05a', -5, -5, 10, 5)
        block('#e0a05a', nap ? 3 : 4, -9, 6, 6)
        r('#c07f3e', 4, -11, 2, 2)
        r('#c07f3e', 8, -11, 2, 2)
        if (!nap) for (const dx of [-4, 3]) r('#c07f3e', dx, 0, 2, 2)
      })
    }
    return layers
  }

  /** One parcel in the lobby for each finished piece of work waiting for the owner. */
  function parcels(t, dt) {
    const box = (x, y) => {
      r('#12111c', x - 0.7, y - 0.7, 15.4, 14.4)
      r('#c98f5a', x, y, 14, 13)
      r('#e0ad78', x, y, 14, 3)
      r('#a86f40', x, y + 10, 14, 3)
      r('#f2dfae', x + 6, y, 2, 13)
    }
    const waiting = state.jobs.filter((j) => ['ready', 'held'].includes(j.status)).length
    for (let i = 0; i < Math.min(waiting, 6); i++) box(px(135) + (i % 3) * 16, px(490) - Math.floor(i / 3) * 14 - (still.matches ? 0 : Math.abs(Math.sin(t / 420 + i)) * 1.5))
    if (waiting) tag(`${waiting} for you`, px(198), px(362), '#e6b84c', INK)
    if (sending <= 0) return
    // A parcel on its way out of the front door
    sending = still.matches ? 0 : Math.max(0, sending - dt / 3)
    box(px(818), px(850 - sending * 250))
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

  function pet() {
    const now = performance.now()
    cat.petted = now
    hearts.push({ x: cat.x, y: cat.y - 14, born: now })
    if (hearts.length > 5) hearts.shift()
  }

  const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...']

  /** A heart for each time the cat is petted. It pops up, drifts off and fades. */
  function love(now) {
    while (hearts.length && now - hearts[0].born > 1600) hearts.shift()
    for (const { x, y, born } of hearts) {
      const age = (now - born) / 1600
      const dot = still.matches ? 1.5 : 1.5 * Math.min(1, 0.5 + age * 5)
      const left = x - dot * 3.5 + (still.matches ? 0 : Math.sin(age * 7) * 2)
      const top = y - dot * 6 - (still.matches ? 0 : age * 20)
      ctx.globalAlpha = Math.min(1, (1 - age) * 3)
      for (const [grow, color] of [[0.8, '#12111c'], [0, '#e4577e']]) {
        HEART.forEach((row, j) => [...row].forEach((c, i) => c === '#' && r(color, left + i * dot - grow, top + j * dot - grow, dot + grow * 2 + 0.1, dot + grow * 2 + 0.1)))
      }
      r('#ffd3dd', left + dot, top + dot, dot, dot)
      ctx.globalAlpha = 1
    }
  }

  const speaking = ({ person }) => person.say && Date.now() - person.say.at < 9000

  function speech(actor, t) {
    const { person } = actor
    if (actor.leaving) return
    const y = actor.y - 31 - (actor.path.length ? 0 : (Math.round(actor.x / 54) % 2) * 10)
    if (speaking(actor)) return bubble(short(person.say.text, 30), actor.x, y, { back: '#fdf0c4' })
    if (person.status === 'thinking') return bubble('.'.repeat(1 + (Math.floor(t / 400) % 3)).padEnd(3), actor.x, y)
    if (person.status !== 'idle' && person.activity) bubble(short(person.activity, 21), actor.x, y)
  }

  // ---- One frame ----------------------------------------------------------------

  function move(actor, now, dt) {
    let left = dt * 82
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
    const next = Math.max(1.5, Math.min(5, (canvas.clientWidth * devicePixelRatio) / W))
    if (next === scale) return
    scale = next
    canvas.width = Math.round(W * scale)
    canvas.height = Math.round(H * scale)
    ctx.imageSmoothingQuality = 'high'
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
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    lamps(now, dt)
    lightFloor()
    ctx.drawImage(ground, 0, 0, W, H)
    if (now - cat.petted > 1600) cat.clock += dt * 1000
    parcels(now, dt)
    const list = [...people.entries()]
    for (const [id, actor] of list) {
      move(actor, now, dt)
      if (actor.leaving && !actor.path.length) people.delete(id)
    }
    // The front doors open for whoever walks through
    if (list.some(([, a]) => Math.abs(a.x - px(836)) < 3 && a.y > px(690) && a.y < px(850))) {
      r('#12111c', px(790), px(711), px(92), px(72))
      r('#cdbcb0', px(796), px(717), px(80), px(66))
    }
    // Paint from the back of a room to the front.
    const layers = [...rewards(now), ...FRONT.map(({ line, parts }) => [px(line), () => front(parts)])]
    for (const [, actor] of list) {
      const sitting = !actor.path.length
      const busy = sitting && actor.place === actor.seat && actor.person.status !== 'idle'
      layers.push([actor.y, () => drawPerson(ctx, actor.x, actor.y, actor.look, {
        walking: sitting ? 0 : now / 130,
        facing: sitting ? 1 : actor.facing,
        back: busy && actor.place.back && !speaking(actor),
        blink: (now / 1000 + actor.phase) % 4 < 0.14,
        bob: !still.matches && sitting && (now / 900 + actor.phase) % 2 < 1 ? 1 : 0,
        typing: busy && !still.matches ? 1 + (Math.floor(now / 140) % 2) : 0,
      })])
    }
    for (const [, paint] of layers.sort((a, b) => a[0] - b[0])) paint()
    for (const [id, actor] of list) {
      if (actor.leaving) continue
      const seated = !actor.path.length && actor.place.label
      plate(actor.person.name, actor.x, seated ? px(seated) : actor.y + 1.5, id === picked ? '#f2c94c' : '#fffaf0')
    }
    for (const [, actor] of list) speech(actor, now)
    love(now)
    const ideas = state.pitches.filter((p) => p.status === 'open').length
    if (ideas) tag(`${ideas} ${ideas === 1 ? 'idea' : 'ideas'} for you`, px(347), px(127), '#c23a43', '#fffaf0')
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

  function pointAt(event) {
    const box = canvas.getBoundingClientRect()
    return { x: ((event.clientX - box.left) / box.width) * W, y: ((event.clientY - box.top) / box.height) * H }
  }
  const onCat = ({ x, y }) => cat.here && Math.abs(x - cat.x) < 14 && y > cat.y - 15 && y < cat.y + 5
  function personAt({ x, y }) {
    return [...people.entries()].filter(([, a]) => !a.leaving && Math.abs(a.x - x) < 14 && y < a.y + 8 && y > a.y - 28).sort((a, b) => b[1].y - a[1].y)[0]?.[0] ?? null
  }
  canvas.addEventListener('pointermove', (e) => {
    const place = pointAt(e)
    const cat = onCat(place)
    picked = cat ? null : personAt(place)
    canvas.style.cursor = cat || picked ? 'pointer' : 'default'
  })
  canvas.addEventListener('pointerleave', () => (picked = null))
  canvas.addEventListener('click', (e) => {
    const place = pointAt(e)
    if (onCat(place)) return pet()
    const id = personAt(place)
    if (id) onPick(id)
  })

  Promise.all([floor.decode(), dark.decode(), ...['7px Silkscreen', 'bold 8px Silkscreen', '500 7px "IBM Plex Mono"'].map((f) => document.fonts.load(f))]).finally(() => requestAnimationFrame(frame))
  return { update }
}
