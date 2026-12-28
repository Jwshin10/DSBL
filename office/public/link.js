// The line between this page and the office on this computer.

export function connect({ onState, onLost }) {
  const events = new EventSource('/api/events')
  let lost = false
  events.onmessage = (event) => {
    if (lost) onLost((lost = false))
    onState(JSON.parse(event.data))
  }
  events.onerror = () => {
    if (!lost) onLost((lost = true))
  }
  return async (body) => {
    const reply = await fetch('/api/act', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {
      throw new Error('The office did not answer. Is it still open on this computer?')
    })
    if (!reply.ok) throw new Error((await reply.json().catch(() => ({}))).error ?? 'The office could not do that.')
  }
}
