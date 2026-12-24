// WSS alternative for devices without a working peer-to-peer route.
// The invite remains in the URL fragment. Derive separate routing and
// encryption values locally, never send the invite or player identity.
const utf8 = new TextEncoder(),
  decode = new TextDecoder()
const random = (n) => crypto.getRandomValues(new Uint8Array(n))
const hex = (b) =>
  Array.from(b, (v) => v.toString(16).padStart(2, '0')).join('')
const digest = async (s) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', utf8.encode(s)))
const failText =
  'Сервер связи не ответил. Повторите вход или создайте комнату «Напрямую».'

export async function serverRoom(room, events) {
  const { code, host } = room
  const address =
    'rzH' + hex((await digest('rubezh-room-1/' + code)).slice(0, 10))
  const me = host ? address : 'rzG' + hex(random(10))
  const key = await crypto.subtle.importKey(
    'raw',
    await digest('rubezh-game-1/' + code),
    'AES-GCM',
    false,
    ['encrypt', 'decrypt'],
  )
  if (!events.active()) return
  const socket = new WebSocket('wss://cloud.achex.ca/')
  let stopped = false,
    auth = false,
    paired = false,
    remote = host ? '' : address
  let pending = 0,
    sendQueue = Promise.resolve(),
    receiveQueue = Promise.resolve()
  let challenge = '',
    serial = 0,
    received = 0
  let knocking, expiry, heartbeat
  const listeners = []
  const channel = {
    get open() {
      return paired && !stopped && socket.readyState === WebSocket.OPEN
    },
    get bufferSize() {
      return pending
    },
    server: true,
    dataChannel: socket,
    on(name, listener) {
      if (name === 'data') listeners.push(listener)
    },
    send(data) {
      if (channel.open) send(remote, ['msg', challenge, ++serial, data])
    },
  }
  function fail(message) {
    if (!stopped && events.active()) events.error(message)
  }
  function write(packet) {
    if (socket.readyState === WebSocket.OPEN)
      socket.send(JSON.stringify(packet))
  }
  function send(to, packet) {
    if (stopped || !to) return
    if (++pending > 64 || socket.bufferedAmount > 262144) {
      fail('Соединение перегружено. Создайте комнату заново.')
      return
    }
    // Keep ordered delivery even if AES operations finish at different times.
    const bytes = utf8.encode(JSON.stringify(packet))
    sendQueue = sendQueue
      .then(async () => {
        const iv = random(12)
        const sealed = await crypto.subtle.encrypt(
          { name: 'AES-GCM', iv, additionalData: utf8.encode(me + '/' + to) },
          key,
          bytes,
        )
        const data = new Uint8Array(12 + sealed.byteLength)
        data.set(iv)
        data.set(new Uint8Array(sealed), 12)
        write({ to, rb: btoa(String.fromCharCode(...data)) })
      })
      .catch(() => fail(failText))
      .finally(() => pending--)
  }
  function clearTimers() {
    clearInterval(knocking)
    clearInterval(heartbeat)
    clearTimeout(expiry)
  }
  room.closeServer = () => {
    if (stopped) return
    if (!paired && !host && auth) send(remote, ['cancel'])
    stopped = true
    clearTimers()
    // Let the final leave event reach the other screen before closing.
    sendQueue.finally(() => socket.close())
  }
  function connect() {
    paired = true
    clearTimers()
    events.connected(channel)
  }
  function handle(sender, packet) {
    if (!Array.isArray(packet)) return
    const [kind, nonce, n, data] = packet
    if (host && kind === 'join') {
      if (paired || (remote && remote !== sender)) {
        send(sender, ['full'])
        return
      }
      if (!remote) {
        remote = sender
        challenge = hex(random(12))
        expiry = setTimeout(() => {
          if (!paired) {
            remote = ''
            challenge = ''
          }
        }, 8500)
      }
      send(sender, ['offer', challenge, room.id])
      return
    }
    if (sender !== remote) return
    if (!paired) {
      if (!host && kind === 'full') {
        fail('В комнате уже два игрока. Создайте другую комнату.')
      } else if (
        !host &&
        kind === 'offer' &&
        typeof nonce === 'string' &&
        nonce.length === 24 &&
        events.map(n)
      ) {
        challenge = nonce
        clearInterval(knocking)
        send(remote, ['accept', challenge])
      } else if (host && kind === 'accept' && nonce === challenge) {
        send(remote, ['start', challenge])
        connect()
      } else if (
        !host &&
        kind === 'start' &&
        challenge &&
        nonce === challenge
      ) {
        connect()
      } else if (host && kind === 'cancel') {
        clearTimeout(expiry)
        remote = ''
        challenge = ''
      }
      return
    }
    if (
      kind === 'msg' &&
      nonce === challenge &&
      Number.isSafeInteger(n) &&
      n > received &&
      Array.isArray(data)
    ) {
      received = n
      for (const listener of listeners) listener(data)
    }
  }
  socket.onopen = () => write({ auth: me, passwd: hex(random(16)) })
  socket.onerror = () => fail(failText)
  socket.onclose = () =>
    fail(
      paired
        ? 'Соединение с сервером прервалось. Создайте комнату заново.'
        : failText,
    )
  socket.onmessage = ({ data }) => {
    if (
      stopped ||
      !events.active() ||
      typeof data !== 'string' ||
      data.length > 16384
    )
      return
    let msg
    try {
      msg = JSON.parse(data)
    } catch {
      return
    }
    if (!msg || typeof msg !== 'object') return
    if (!auth) {
      if (msg.auth !== 'OK') {
        fail(failText)
        return
      }
      auth = true
      clearTimeout(room.timer)
      if (host) {
        events.invite()
        heartbeat = setInterval(() => write({ ping: true }), 17000)
      } else {
        events.wait()
        send(remote, ['join'])
        knocking = setInterval(() => send(remote, ['join']), 2350)
        expiry = setTimeout(
          () =>
            fail(
              'Нет ответа от ведущего. Проверьте код и оставьте окно приглашения открытым.',
            ),
          15500,
        )
      }
      return
    }
    const sender = msg.FROM
    if (
      msg.to !== me ||
      typeof msg.rb !== 'string' ||
      typeof sender !== 'string'
    )
      return
    if (host ? !/^rzG[0-9a-f]{20}$/.test(sender) : sender !== address) return
    receiveQueue = receiveQueue
      .then(async () => {
        if (stopped) return
        const bytes = Uint8Array.from(atob(msg.rb), (ch) => ch.charCodeAt(0))
        if (bytes.length < 29) return
        const plain = await crypto.subtle.decrypt(
          {
            name: 'AES-GCM',
            iv: bytes.subarray(0, 12),
            additionalData: utf8.encode(sender + '/' + me),
          },
          key,
          bytes.subarray(12),
        )
        if (!stopped && events.active())
          handle(sender, JSON.parse(decode.decode(plain)))
      })
      .catch(() => {}) // Ignore malformed, unrelated or unauthenticated messages.
  }
}
