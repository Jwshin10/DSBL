import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BREAK, roomAt, SEATS, TABLE } from '../public/scene.js'

test('a light comes on for everyone who sits in a room', () => {
  for (const [room, seats] of Object.entries({ ...SEATS, conference: TABLE, breakRoom: BREAK })) {
    for (const seat of seats) assert.equal(roomAt(seat), room, `${room} at ${seat.x}, ${seat.y}`)
  }
})

test('the lobby and the ways to the rooms have no switch', () => {
  const picture = 1672 / 640
  for (const [x, y] of [[868, 432], [292, 508], [836, 475], [472, 410], [413, 650], [1366, 650], [836, 862]]) {
    assert.equal(roomAt({ x: x / picture, y: y / picture }), null, `${x}, ${y}`)
  }
})
