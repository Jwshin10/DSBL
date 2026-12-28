// Runs before the rest of the page. It is the page's only way to reach the office (see app/browser.mjs).
(() => {
  const send = window.officeSend
  delete window.officeSend
  const answers = new Map()
  let listen = () => {}
  let latest = null
  let nextId = 1
  let lastLine = null
  let awake = null

  window.office = {
    act: (body) => new Promise((resolve) => {
      answers.set(nextId, resolve)
      send(JSON.stringify({ id: nextId++, act: body }))
    }),
    onState(next) {
      listen = next
      send(JSON.stringify({ ready: true }))
    },
  }

  window.officeAnswer = (id, answer) => {
    answers.get(id)?.(answer)
    answers.delete(id)
  }

  const working = (state) => Boolean(state?.jobs.some((j) => ['working', 'checking', 'shipping'].includes(j.status)))

  window.officeState = (state) => {
    latest = state
    listen(state)
    announce(state)
    stayAwake()
  }

  window.officeProblem = (text) => {
    document.body.replaceChildren(Object.assign(document.createElement('pre'), { textContent: `The office could not open.\n\n${text}`, style: 'padding:32px;white-space:pre-wrap;font:16px system-ui' }))
  }

  /** Tells the owner when someone speaks to them while the window is not in front. */
  function announce(state) {
    const line = state.chat.findLast((c) => c.to === 'owner')
    const fresh = lastLine !== null && line && line.id !== lastLine
    lastLine = line?.id ?? ''
    if (!fresh || line.from === 'mina' || document.hasFocus() || Notification.permission !== 'granted') return
    const note = new Notification(state.staff.find((s) => s.id === line.from)?.name ?? state.name, { body: line.text, icon: '/icon.png' })
    note.onclick = () => send(JSON.stringify({ show: true }))
  }

  /** While someone works and the window is on screen, the computer doesn't fall asleep. */
  async function stayAwake() {
    if (!working(latest)) return void awake?.release()
    if (document.hidden || (awake && !awake.released)) return
    awake = await navigator.wakeLock?.request('screen').catch(() => null)
  }
  document.addEventListener('visibilitychange', stayAwake)

  // The browser asks "Leave?" before it closes a window in which someone is still working.
  addEventListener('beforeunload', (event) => working(latest) && event.preventDefault())

  // Links open in the owner's own browser. The window itself never leaves the office.
  addEventListener('click', (event) => {
    const link = event.target.closest?.('a[href^="https://"]')
    if (!link) return
    event.preventDefault()
    send(JSON.stringify({ open: link.href }))
  }, true)
})()
