// Touches have independent owners. The firing thumb can drag to aim, so a
// player can strafe, turn and shoot without needing a third finger.
export const handheld =
  matchMedia('(pointer: coarse)').matches ||
  (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches)

const glyph = {
  pause: 'M8 5v14M16 5v14',
  flash: 'm4 8 4-4h8l4 4-3 4H7ZM9 12v8h6v-8M12 14v2M5 2l-2-2M19 2l2-2',
  stats: 'M4 13h3l3-7 4 13 3-6h3 M3 4v16 M21 4v16',
  left: 'M20 3v18M6.5 2a3.3 3.3 0 1 0 .01 0M3 19v-4q0-4 3.5-4c3 0 7 3 8 6l1 4M8 16l2 5',
  right:
    'M4 3v18M17.5 2a3.3 3.3 0 1 0 .01 0M21 19v-4q0-4-3.5-4c-3 0-7 3-8 6l-1 4M16 16l-2 5',
  swap: 'M4 8h16l-4-4M20 16H4l4 4',
  crouch:
    'M12 6a2 2 0 1 0 0-4 2 2 0 1 0 0 4 M10 8l-4 5 7 3-5 5m2-13 4 3h6M7 14l-2 6h6M13 16h4l2 5',
  reload: 'M19 7a8.6 8.6 0 1 0 1 8M19 2v6h-6',
  aim: 'M12 1v6m0 10v6M1 12h6m10 0h6M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M11 12h2',
  fire: 'M4 16 14 6Q17.5 2.5 21 3Q21.5 6.5 18 10L8 20ZM12 8l4 4M2 18l4 4M4 11l4-4M13 20l5-5',
}
const actions = {
  pause: 'Пауза',
  flash: 'Фонарь',
  stats: 'Показать статус',
  left: 'Наклон влево',
  right: 'Наклон вправо',
  swap: 'Сменить оружие',
  crouch: 'Присесть',
  reload: 'Перезарядить',
  aim: 'Прицелиться',
  fire: 'Огонь',
}
const key = { stats: 'Tab', crouch: 'KeyC', left: 'KeyQ', right: 'KeyE' }

export function touchscreen(cfg, getGame, pause) {
  const root = document.getElementById('touchpad')
  const pads = {},
    pointers = new Map(),
    latches = new Set()
  for (const [name, title] of Object.entries(actions)) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.setAttribute('aria-label', title)
    btn.dataset.pad = name
    btn.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
      glyph[name] +
      '"/></svg>'
    if (key[name] || name === 'flash' || name === 'aim')
      btn.setAttribute('aria-pressed', 'false')
    pads[name] = btn
    root.append(btn)
  }
  const stick = document.getElementById('stick'),
    thumb = stick.firstElementChild
  const ammo = document.getElementById('pocket')
  const clamp = (a, b, c) => Math.min(c, Math.max(a, b))
  const has = (kind) =>
    Array.from(pointers.values()).some((p) => p.kind === kind)
  function press(name, on) {
    if (on) latches.add(name)
    else latches.delete(name)
    pads[name].setAttribute('aria-pressed', String(on))
    if (name === 'aim') getGame()?.button(2, on)
    else getGame()?.key(key[name], on)
  }
  function move(p, x, y) {
    const dx = x - p.x,
      dy = y - p.y
    const length = Math.hypot(dx, dy)
    const r = p.radius,
      frac = Math.min(1, length / r)
    const sx = dx / Math.max(0.001, length),
      sy = dy / Math.max(0.001, length)
    const amount = clamp((frac - 0.14) / 0.76, 0, 1)
    const sprint = dy < -r * 1.14 && sy < -0.65
    thumb.style.transform =
      'translate(' + sx * frac * r + 'px,' + sy * frac * r + 'px)'
    stick.classList.toggle('sprint', sprint)
    getGame()?.walk(sx * amount, sy * amount, sprint)
  }
  function down(e) {
    if (root.hidden || e.button > 0 || pointers.has(e.pointerId)) return
    e.preventDefault()
    const action = e.target.closest('[data-pad]')?.dataset.pad
    if (action === 'pause') {
      pause()
      return
    }
    const sim = getGame()
    if (!sim) return
    const x = e.clientX,
      y = e.clientY
    const p = { kind: action || 'look', x, y }
    if (
      !action &&
      x < innerWidth * 0.4 &&
      y > innerHeight * 0.24 &&
      !has('move')
    ) {
      const rect = stick.getBoundingClientRect()
      const r = rect.width * 0.5
      const onPad = Math.hypot(x - rect.left - r, y - rect.top - r) < r * 1.21
      p.kind = 'move'
      p.radius = r * 0.71
      p.x = onPad ? rect.left + r : clamp(x, r + 8, innerWidth * 0.41)
      p.y = onPad ? rect.top + r : clamp(y, r + 12, innerHeight - r - 8)
      stick.style.left = p.x - r + 'px'
      stick.style.top = p.y - r + 'px'
      stick.classList.add('active')
      move(p, x, y)
    } else if (action === 'fire') sim.button(0, true)
    else if (key[action] || action === 'aim') {
      if (action === 'left' && latches.has('right')) press('right', false)
      if (action === 'right' && latches.has('left')) press('left', false)
      press(action, !latches.has(action))
    } else if (action) {
      const code =
        action === 'swap' ? 'Swap' : action === 'flash' ? 'KeyF' : 'KeyR'
      sim.key(code, true)
      sim.key(code, false)
    }
    pads[action]?.classList.add('held')
    pointers.set(e.pointerId, p)
    root.setPointerCapture(e.pointerId)
  }
  function drag(e) {
    const p = pointers.get(e.pointerId)
    if (!p) return
    e.preventDefault()
    const x = e.clientX,
      y = e.clientY
    if (p.kind === 'move') return move(p, x, y)
    if (p.kind !== 'look' && p.kind !== 'fire' && p.kind !== 'aim') return
    const k = 3.35 * clamp(420 / Math.min(innerWidth, innerHeight), 0.68, 1.3)
    getGame()?.look((x - p.x) * k, (y - p.y) * k * 0.85)
    p.x = x
    p.y = y
  }
  function finish(e) {
    const p = pointers.get(e.pointerId)
    if (!p) return
    pointers.delete(e.pointerId)
    if (has(p.kind)) return
    pads[p.kind]?.classList.remove('held')
    if (p.kind === 'move') {
      stick.classList.remove('active', 'sprint')
      thumb.style.transform = ''
      stick.style.top = stick.style.left = ''
      getGame()?.walk(0, 0, false)
    }
    if (p.kind === 'fire') getGame()?.button(0, false)
  }
  function clear() {
    for (const pointerId of pointers.keys()) {
      finish({ pointerId })
      if (root.hasPointerCapture(pointerId))
        root.releasePointerCapture(pointerId)
    }
    for (const action of latches) press(action, false)
  }
  function show(visible) {
    if (!visible) clear()
    root.hidden = !visible || !cfg.touch
    document.body.classList.toggle('onpad', !root.hidden)
  }
  function draw() {
    if (root.hidden) return
    const s = getGame().controls()
    const label = (s.pistol ? 'V9' : 'K12') + '  ' + s.ammo + ' / ' + s.reserve
    if (ammo.textContent !== label) ammo.textContent = label
    pads.flash.setAttribute('aria-pressed', String(s.torch))
    pads.reload.classList.toggle('ready', s.empty)
    pads.reload.style.setProperty('--charge', s.progress * 360 + 'deg')
    pads.fire.classList.toggle('blocked', s.blocked)
    pads.swap.classList.toggle('blocked', s.busy)
    if (s.down && !root.classList.contains('down')) clear()
    root.classList.toggle('down', s.down)
  }
  root.addEventListener('pointerdown', down)
  root.addEventListener('pointermove', drag)
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
    root.addEventListener(name, finish)
  root.addEventListener('contextmenu', (e) => e.preventDefault())
  addEventListener('resize', () => {
    if (!root.hidden) clear()
  })
  return { show, draw, clear }
}
