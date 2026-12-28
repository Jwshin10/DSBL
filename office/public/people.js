// Draws the people. Each one is a handful of rectangles, picked by name so they always look the same.

const SKIN = ['#f3cfae', '#e6b48c', '#c98f66', '#9a6543', '#6f4630', '#f0c4a0']
const HAIR = ['#2b2230', '#4a2f24', '#7a4a2b', '#c0562f', '#d9a94f', '#8d8a93', '#3a2a4a']
const SHIRT = ['#c4574f', '#4f7fa8', '#6d9a6a', '#d59a3f', '#8a6aa8', '#d98aa0', '#4d6b74', '#e8e0cf', '#5a5f86']

// Everyone on staff has a set look. Temporary hires get one from their name.
const LOOKS = {
  mina: { skin: 0, hair: 3, style: 'long', shirt: 5 },
  theo: { skin: 1, hair: 0, style: 'short', shirt: 8, tie: '#f2c94c' },
  vera: { skin: 4, hair: 0, style: 'bun', shirt: 0 },
  otis: { skin: 5, hair: 5, style: 'bald', shirt: 6, tie: '#c4574f' },
  june: { skin: 2, hair: 6, style: 'bob', shirt: 2 },
  ravi: { skin: 2, hair: 0, style: 'curly', shirt: 1 },
  elle: { skin: 0, hair: 4, style: 'long', shirt: 4 },
  bruno: { skin: 3, hair: 1, style: 'beard', shirt: 3 },
  iris: { skin: 5, hair: 3, style: 'bob', shirt: 4, glasses: true },
  noor: { skin: 2, hair: 6, style: 'scarf', shirt: 7 },
  felix: { skin: 1, hair: 2, style: 'short', shirt: 6, glasses: true },
  coco: { skin: 4, hair: 1, style: 'curly', shirt: 5 },
  dev: { skin: 3, hair: 0, style: 'short', shirt: 3, glasses: true },
  gus: { skin: 0, hair: 2, style: 'cap', shirt: 1 },
}
const STYLES = ['short', 'long', 'bob', 'curly', 'bun', 'cap', 'beard']

function hash(text) {
  let h = 7
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

export function lookOf({ id, name }) {
  if (LOOKS[id]) return LOOKS[id]
  const h = hash(name)
  return { skin: h % 6, hair: (h >> 3) % 7, style: STYLES[(h >> 6) % 7], shirt: (h >> 9) % 9, glasses: (h >> 12) % 4 === 0 }
}

/** x is the middle, y is where the feet touch the floor. */
export function drawPerson(ctx, x, y, look, { walking = 0, facing = 1, blink = false, bob = 0, typing = 0, back = false } = {}) {
  const parts = []
  const px = (color, dx, dy, w, h) => parts.push([color, Math.round(x) + (facing < 0 ? -dx - w : dx), Math.round(y) + dy, w, h])
  const skin = SKIN[look.skin]
  const hair = HAIR[look.hair]
  const shirt = SHIRT[look.shirt]
  const step = walking ? (Math.floor(walking) % 2 ? 1 : -1) : 0
  // Shadow, legs, body
  ctx.fillStyle = 'rgba(35,42,61,.18)'
  ctx.fillRect(Math.round(x) - 6, Math.round(y) - 1, 12, 2)
  px('#343a55', -4, -5 - (step > 0 ? 1 : 0), 3, 5)
  px('#343a55', 1, -5 - (step < 0 ? 1 : 0), 3, 5)
  const b = -bob
  px(shirt, -5, -13 + b, 10, 8)
  px('rgba(35,42,61,.16)', -5, -7 + b, 10, 2)
  px(shirt, -7, -12 + b + (typing ? -1 : 0), 2, 6)
  px(shirt, 5, -12 + b + (typing > 1 ? -1 : 0), 2, 6)
  px(skin, -7, -6 + b + (typing ? -1 : 0), 2, 2)
  px(skin, 5, -6 + b + (typing > 1 ? -1 : 0), 2, 2)
  if (look.tie) px(look.tie, -1, -13 + b, 2, 5)
  // Hair that hangs behind the head
  if (look.style === 'long') px(hair, -7, -23 + b, 14, 13)
  if (look.style === 'bob') px(hair, -7, -23 + b, 14, 9)
  if (look.style === 'bun') px(hair, -3, -28 + b, 6, 4)
  if (look.style === 'scarf') px(hair, -7, -24 + b, 14, 13)
  // Head
  px(skin, -5, -22 + b, 10, 9)
  if (look.style !== 'bald') {
    px(hair, -6, -25 + b, 12, 4)
    px(hair, -6, -22 + b, 2, 3)
    px(hair, 4, -22 + b, 2, 3)
  } else {
    px(skin, -4, -23 + b, 8, 1)
    px(hair, -6, -19 + b, 1, 4)
    px(hair, 5, -19 + b, 1, 4)
  }
  if (look.style === 'curly') {
    px(hair, -7, -26 + b, 4, 6)
    px(hair, -2, -27 + b, 4, 3)
    px(hair, 3, -26 + b, 4, 6)
  }
  if (look.style === 'cap') {
    px('#c4574f', -6, -25 + b, 12, 4)
    px('#9c3f3a', -1, -21 + b, 8, 1)
  }
  if (look.style === 'beard') px(hair, -5, -15 + b, 10, 3)
  // Light from the left, shade on the right
  px('rgba(20,18,40,.18)', 3, -13 + b, 2, 8)
  px('rgba(255,255,255,.18)', -5, -13 + b, 2, 1)
  if (look.style !== 'bald' && look.style !== 'cap') px('rgba(255,255,255,.16)', -4, -24 + b, 5, 1)
  // From behind we see hair instead of a face
  if (back) {
    if (look.style === 'bald') px(hair, -5, -18 + b, 10, 4)
    else px(look.style === 'cap' ? '#c4574f' : hair, -5, -22 + b, 10, look.style === 'cap' ? 4 : 8)
    if (look.style === 'cap') px(hair, -5, -18 + b, 10, 3)
    return paint(ctx, parts)
  }
  // Face
  if (blink) {
    px('#2b2230', -3, -17 + b, 2, 1)
    px('#2b2230', 2, -17 + b, 2, 1)
  } else {
    px('#2b2230', -3, -18 + b, 2, 2)
    px('#2b2230', 2, -18 + b, 2, 2)
  }
  if (look.glasses) {
    px('#e8e0cf', -4, -19 + b, 4, 1)
    px('#e8e0cf', 1, -19 + b, 4, 1)
    px('#e8e0cf', 0, -18 + b, 1, 1)
  }
  px('#d98a80', -5, -15 + b, 1, 1)
  px('#d98a80', 4, -15 + b, 1, 1)
  paint(ctx, parts)
}

/** Every piece first in ink and a little larger, then in colour. That leaves a dark edge around the whole person. */
function paint(ctx, parts) {
  ctx.fillStyle = '#14121f'
  for (const [color, x, y, w, h] of parts) if (color[0] === '#') ctx.fillRect(x - 0.8, y - 0.8, w + 1.6, h + 1.6)
  for (const [color, x, y, w, h] of parts) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
}

/** A face for the side panel. */
export function portrait(person, size = 34) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 20
  canvas.style.width = canvas.style.height = `${size}px`
  canvas.className = 'face'
  drawPerson(canvas.getContext('2d'), 10, 30, lookOf(person))
  canvas.setAttribute('aria-hidden', 'true')
  return canvas
}
