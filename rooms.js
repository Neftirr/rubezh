import { area, locations, mapId } from './locations.js'

// Only the invite is in the fragment. No microphone, camera, names or
// accounts are used. A room admits one peer and is destroyed on exit.
const protocol = 'rbz100-'
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const $ = (id) => document.getElementById(id)
function token(length = 10) {
  const bytes = crypto.getRandomValues(new Uint8Array(length))
  return Array.from(bytes, (b) => alphabet[b & 31]).join('')
}
function parseCode(value) {
  const text = value
    .trim()
    .split('#join=')
    .pop()
    .toUpperCase()
    .replace(/[\s-]/g, '')
  return /^[A-HJ-NP-Z2-9]{10}$/.test(text) ? text : ''
}
const urlFor = (id, code) => {
  const url = new URL(location.pathname, location.origin)
  url.searchParams.set('v', '100')
  url.searchParams.set('map', id)
  url.hash = 'join=' + code
  return url.href
}
const stamp = (code) => code.slice(0, 5) + '-' + code.slice(5)

// The start and resume barrier is shared. Each side announces readiness
// only after its textures, collisions and first rendered frame are complete.
function session(host, channel, events) {
  let epoch = 0,
    peerEpoch = 0,
    waiting = null,
    last = performance.now(),
    closed = false
  const link = {
    host,
    latency: 0,
    onPacket: null,
    playing: false,
    send(data, disposable = false) {
      if (closed || !channel.open) return
      if (
        disposable &&
        (channel.bufferSize > 3 || channel.dataChannel?.bufferedAmount > 24000)
      )
        return
      channel.send(['frame', epoch, data])
    },
    sync() {
      if (closed) return Promise.resolve(false)
      link.playing = false
      epoch++
      channel.send(['ready', epoch])
      return new Promise((resolve) => {
        waiting = resolve
        check()
      })
    },
    pause() {
      if (closed || !link.playing) return
      link.playing = false
      channel.send(['pause', epoch])
    },
    stop() {
      if (closed) return
      closed = true
      clearInterval(watch)
      waiting?.(false)
      waiting = null
      link.onPacket = null
      link.playing = false
      if (channel.open) channel.send(['leave'])
    },
  }
  function check() {
    if (!waiting || epoch !== peerEpoch) return
    link.playing = true
    waiting(true)
    waiting = null
  }
  const watch = setInterval(() => {
    if (closed) return
    if (performance.now() - last > 36000) {
      events.fail('Связь с напарником прервалась.')
      return
    }
    if (channel.open) channel.send(['ping', Math.round(performance.now())])
  }, 2600)
  channel.on('data', (msg) => {
    if (closed || !Array.isArray(msg) || msg.length > 3) return
    last = performance.now()
    const [type, n, data] = msg
    if (type === 'ping' && Number.isSafeInteger(n)) channel.send(['pong', n])
    if (type === 'pong' && Number.isSafeInteger(n))
      link.latency = Math.max(0, Math.min(999, Math.round(last - n)))
    if (type === 'ready' && n === peerEpoch + 1 && n <= epoch + 1) {
      peerEpoch = n
      events.ready()
      check()
    }
    if (type === 'frame' && n === epoch && link.playing && Array.isArray(data))
      link.onPacket?.(data)
    if (type === 'pause' && n === epoch && link.playing) {
      link.playing = false
      events.pause()
    }
    if (type === 'leave') events.fail('Напарник вышел из комнаты.')
  })
  return link
}

export function rooms(cfg, hooks) {
  const lobby = $('lobby')
  let current = null,
    invite = ''
  function note(text = '', error = false) {
    $('roomNote').hidden = !text
    $('roomNote').textContent = text
    $('roomNote').classList.toggle('error', error)
  }
  function view(name, text) {
    $('qr').setAttribute('aria-expanded', 'false')
    for (const id of ['roomPick', 'invite', 'pair']) $(id).hidden = name !== id
    $('cancelRoom').hidden = name === 'roomPick'
    $('roomHeading').textContent =
      name === 'roomPick'
        ? 'Играть вдвоём'
        : name === 'invite'
          ? 'Пригласить друга'
          : name === 'pair'
            ? area(cfg).title
            : 'Подключение'
    $('roomMap').textContent =
      'Локация — ' +
      area(cfg).title +
      '. Выбери её в главном меню до создания комнаты.'
    note(text)
    lobby.scrollTop = 0
  }
  function show(code) {
    if (current) return
    $('roomCode').value = code ? stamp(code) : ''
    view('roomPick', code ? 'Приглашение получено. Нажми «Войти».' : '')
    lobby.showModal()
    if (code) $('join').focus({ preventScroll: true })
  }
  function leave() {
    const room = current
    current = null
    invite = ''
    $('manualCopy').value = ''
    $('manualCopy').hidden = true
    $('qr').replaceChildren()
    if (!room) return
    clearTimeout(room.timer)
    room.link?.stop()
    room.peer?.destroy()
  }
  function fail(room, message) {
    if (current !== room) return
    leave()
    if (room.started) hooks.abort(message)
    if (!lobby.open) lobby.showModal()
    view('roomPick')
    note(message, true)
  }
  function timeout(room, ms, message) {
    clearTimeout(room.timer)
    room.timer = setTimeout(() => fail(room, message), ms)
  }
  async function share(room) {
    invite = urlFor(room.id, room.code)
    $('copyLink').querySelector('span').textContent = 'Скопировать ссылку'
    $('linkCode').textContent = stamp(room.code)
    view('invite', 'Ждём напарника')
    try {
      const { default: qrcode } = await import('./assets/qrcode.js')
      if (current !== room) return
      const qr = qrcode(0, 'M')
      qr.addData(invite)
      qr.make()
      $('qr').hidden = false
      $('qr').innerHTML = qr.createSvgTag({
        cellSize: 4,
        margin: 16,
        scalable: true,
      })
    } catch {
      $('qr').hidden = true
    }
  }
  function connected(room, channel) {
    if (room.link || current !== room) return
    clearTimeout(room.timer)
    room.link = session(room.host, channel, {
      fail: (msg) => fail(room, msg),
      pause: hooks.pause,
      ready() {
        if (lobby.open && current === room)
          note('Напарник готов. Можно начинать.')
      },
    })
    $('yourRole').textContent = room.host ? 'Вы · ведущий' : 'Вы · напарник'
    $('peerRole').textContent = room.host
      ? 'Напарник подключён'
      : 'Ведущий подключён'
    view('pair')
  }
  function bind(room, channel) {
    if (current !== room || room.channel) {
      channel.on('open', () => {
        channel.send(['full', protocol])
        setTimeout(() => channel.close(), 550)
      })
      return
    }
    room.channel = channel
    timeout(
      room,
      30000,
      'Невозможно связать устройства. Проверь интернет или попробуй другую сеть.',
    )
    channel.on('error', () =>
      fail(room, 'Ошибка соединения. Создайте комнату заново.'),
    )
    channel.on('close', () =>
      fail(room, 'Напарник отключился. Можно создать новую комнату.'),
    )
    channel.on('open', () => {
      if (room.host) channel.send(['invite', protocol, room.id])
    })
    channel.on('data', (msg) => {
      if (
        current !== room ||
        room.link ||
        !Array.isArray(msg) ||
        msg[1] !== protocol
      )
        return
      if (!room.host && msg[0] === 'full') {
        fail(
          room,
          'В комнате уже два игрока. Для новой пары создай другую комнату.',
        )
      } else if (room.host && msg[0] === 'accept') {
        connected(room, channel)
      } else if (
        !room.host &&
        msg[0] === 'invite' &&
        typeof msg[2] === 'string' &&
        Object.hasOwn(locations, msg[2])
      ) {
        hooks.select(msg[2])
        channel.send(['accept', protocol])
        connected(room, channel)
      }
    })
  }
  async function open(host) {
    if (current) return
    const code = host ? token() : parseCode($('roomCode').value)
    if (!code) {
      note('Вставь ссылку или код из 10 знаков.', true)
      $('roomCode').focus()
      return
    }
    if (!window.RTCPeerConnection) {
      note('В этом браузере нет поддержки WebRTC.', true)
      return
    }
    const room = { code, host, id: mapId(cfg), started: false }
    current = room
    view('connect', host ? 'Создаём комнату…' : 'Ищем комнату…')
    timeout(
      room,
      21000,
      'Сервис связи не ответил. Проверь интернет и повтори попытку.',
    )
    try {
      await import('./assets/peerjs.min.js')
      if (current !== room) return
      const peer = (room.peer = new window.Peer(
        protocol + (host ? code : 'p-' + token(16)),
        { debug: 0, secure: true },
      ))
      peer.on('error', (e) => {
        if (current !== room || (room.link && room.channel.open)) return
        const reason = {
          'peer-unavailable':
            'Комната не найдена. Проверь код и убедись, что ведущий ещё ждёт.',
          'unavailable-id': 'Код уже занят. Создай комнату заново.',
          'browser-incompatible':
            'Этот браузер не поддерживает прямое соединение.',
        }
        fail(
          room,
          reason[e.type] ||
            'Не удалось подключиться к сервису связи. Попробуй ещё раз.',
        )
      })
      peer.on('disconnected', () => {
        if (!room.link && current === room)
          fail(room, 'Потеряно соединение с сервисом связи.')
      })
      peer.on('call', (call) => call.close())
      peer.on('connection', (conn) => {
        if (host && conn.label === protocol && conn.serialization === 'json')
          bind(room, conn)
        else conn.close()
      })
      peer.on('open', () => {
        if (current !== room) return
        if (host) {
          clearTimeout(room.timer)
          share(room)
        } else {
          const conn = peer.connect(protocol + code, {
            label: protocol,
            serialization: 'json',
            reliable: true,
          })
          bind(room, conn)
        }
      })
    } catch {
      fail(
        room,
        'Не удалось запустить соединение. Обнови страницу и попробуй снова.',
      )
    }
  }
  $('coop').onclick = () => show('')
  $('host').onclick = () => open(true)
  $('enterRoom').onsubmit = (e) => {
    e.preventDefault()
    open(false)
  }
  $('qr').onclick = () => {
    const large = $('qr').getAttribute('aria-expanded') !== 'true'
    $('qr').setAttribute('aria-expanded', String(large))
    if (large) $('qr').scrollIntoView({ block: 'center' })
  }
  $('copyLink').onclick = async () => {
    if (!invite) return
    try {
      await navigator.clipboard.writeText(invite)
      $('copyLink').querySelector('span').textContent = 'Ссылка скопирована'
    } catch {
      const input = $('manualCopy')
      input.hidden = false
      input.value = invite
      input.focus()
      input.select()
    }
  }
  $('ready').onclick = () => {
    if (!current?.link || current.started) return
    current.started = true
    lobby.close()
    hooks.begin(current.link)
  }
  $('roomClose').onclick = () => {
    leave()
    lobby.close()
  }
  lobby.addEventListener('cancel', leave)
  $('cancelRoom').onclick = () => {
    leave()
    view('roomPick')
  }
  $('cancelLoad').onclick = () => {
    if (!current) return
    leave()
    hooks.abort('Загрузка отменена.')
  }
  function inviteFromURL() {
    const hash = location.hash
    if (
      !hash.startsWith('#join=') ||
      current ||
      $('menu').dataset.state !== 'home' ||
      $('menu').hidden
    )
      return
    const code = parseCode(hash)
    history.replaceState(null, '', location.pathname + location.search)
    if (code) show(code)
  }
  window.addEventListener('hashchange', inviteFromURL)
  window.addEventListener('pagehide', leave)
  inviteFromURL()
  return { leave }
}
