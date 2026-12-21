import { detail } from './world.js'
import * as T from './assets/three.module.min.js'
import { loadModels } from './models.js'
let renderer, ready
import { game } from './game.js'
import { audio, noise } from './audio.js'
const $ = (id) => document.getElementById(id)
const cfg = {
  hall: true,
  woods: false,
  hd: (navigator.deviceMemory ?? 4) >= 8,
  snow: 100,
  sens: 85,
  motion: 75,
  vol: 45,
  quality: 100,
  lens: true,
  dot: false,
}
try {
  Object.assign(cfg, JSON.parse(localStorage.kontur))
} catch {}
let sim,
  state = 'home',
  last,
  locked = false,
  frameId
function save() {
  try {
    localStorage.kontur = JSON.stringify(cfg)
  } catch {}
  $('sound')
    .querySelector('use')
    .setAttribute('href', cfg.vol ? '#audio' : '#mute')
}
save()
detail(cfg.hd)
function level() {
  $('menu').dataset.map = cfg.woods ? 'forest' : cfg.hall ? 'level' : 'yard'
  $('help').querySelector('p').textContent = cfg.woods
    ? 'Переживи три волны. Между волнами пополняются здоровье и боезапас.'
    : 'Зачисти сектор от пяти противников.'
  $('level').setAttribute('aria-pressed', String(cfg.hall))
  $('yard').setAttribute('aria-pressed', String(!cfg.hall && !cfg.woods))
  $('forest').setAttribute('aria-pressed', String(cfg.woods))
  document.querySelector('.objective').innerHTML = cfg.woods
    ? 'Выживание <b> / </b> 3 волны заражённых'
    : 'Зачистка <b> / </b> 5 противников'
  $('place').textContent = cfg.woods
    ? '58° 04′ N   45° 12′ E'
    : cfg.hall
      ? '56° 19′ N   44° 00′ E'
      : '56° 22′ N   43° 57′ E'
}
level()
for (const id of ['level', 'yard', 'forest'])
  $(id).onclick = () => {
    if (state === 'pause' || $(id).getAttribute('aria-pressed') === 'true')
      return
    cfg.woods = id === 'forest'
    cfg.hall = id === 'level'
    save()
    level()
    if (sim) location.reload()
  }
for (const name of Object.keys(cfg)) {
  let el = $(name)
  if (!el) continue
  if (el.type === 'checkbox') el.checked = cfg[name]
  else {
    el.value = cfg[name]
    el.previousElementSibling.value = el.value + '%'
  }
  el.oninput = () => {
    cfg[name] = el.type === 'checkbox' ? el.checked : +el.value
    if (el.type === 'range') el.previousElementSibling.value = el.value + '%'
    if (name === 'hd') detail(cfg.hd)
    if (name === 'vol') audio(cfg.vol, cfg.hall)
    save()
  }
}
$('sound').onclick = () => {
  cfg.vol = cfg.vol ? 0 : 45
  $('vol').value = cfg.vol
  $('vol').oninput()
}
$('full').onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen()
function panel(help) {
  $('options').hidden = help
  $('help').hidden = !help
  $('panel').showModal()
}
$('controls').onclick = () => panel(true)
$('settings').onclick = () => panel(false)
$('close').onclick = $('back').onclick = () => $('panel').close()
function menu(next, title, result) {
  $('forest').disabled =
    $('yard').disabled =
    $('level').disabled =
      next === 'pause'
  state = next
  cancelAnimationFrame(frameId)
  $('loading').hidden = true
  sim?.clear()
  if (document.pointerLockElement) document.exitPointerLock()
  $('menu').hidden = false
  $('hud').hidden = true
  $('menu').dataset.state = next
  const done = next === 'end'
  $('mode').textContent = done ? 'ОТЧЁТ ОБ ОПЕРАЦИИ' : title
  document.querySelector('#home h1').textContent = done
    ? title
    : next === 'pause'
      ? 'ПАУЗА'
      : 'РУБЕЖ'
  if (done) document.querySelector('.objective').textContent = result
  else level()
  $('start').querySelector('span').textContent =
    next === 'pause'
      ? 'Продолжить'
      : next === 'home'
        ? 'Начать операцию'
        : 'Ещё раз'
  $('quit').hidden = next === 'home'
}
$('quit').onclick = () => menu('home', 'ВЫБОР ОПЕРАЦИИ')
function pause() {
  if (state === 'play') menu('pause', 'ПАУЗА')
}
function frame(now) {
  if (state !== 'play') return
  sim.update(Math.min(0.065, Math.max(0.001, (now - last) / 1000)))
  last = now
  if (state === 'play') {
    $('loading').hidden = true
    frameId = requestAnimationFrame(frame)
  }
}
$('start').onclick = async () => {
  try {
    audio(cfg.vol, cfg.hall)
    noise(1500, 0.17, 0.22)
    const first = !sim
    if (first) {
      $('loading').hidden = false
      $('start').disabled = true
      $('forest').disabled = $('yard').disabled = $('level').disabled = true
      renderer ??= new T.WebGLRenderer({ powerPreference: 'high-performance' })
      document.body.prepend(renderer.domElement)
      capture()
      $('loading').textContent = 'ЗАГРУЗКА СЕКТОРА'
      ready ??= loadModels(renderer, cfg.woods, cfg.hall, (current, total) => {
        $('loading').textContent =
          current === total
            ? 'ПОДГОТОВКА СЦЕНЫ'
            : 'МОДЕЛИ   ' + current + ' / ' + total
      })
      await ready
      $('start').disabled = false
      $('forest').disabled = $('yard').disabled = $('level').disabled = false
    }
    sim ??= game(
      cfg,
      (win, n, t) =>
        menu(
          'end',
          win ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ',
          n + ' ИЗ ' + (cfg.woods ? 15 : 5) + '   ·   ' + t,
        ),
      renderer,
    )
    sim.size()
    if (state !== 'pause') sim.reset()
    state = 'play'
    last = performance.now()
    $('menu').hidden = true
    $('hud').hidden = false
    $('loading').hidden = !first
    frameId = requestAnimationFrame(() => {
      frameId = requestAnimationFrame(frame)
    })
    if (!first) capture()
  } catch (err) {
    ready = null
    $('start').disabled = false
    console.error(err)
    menu('home', 'ОШИБКА ЗАПУСКА · ПРОВЕРЬТЕ WEBGL 2')
  }
}
function capture() {
  $('lock').hidden = true
  if (!renderer.domElement.requestPointerLock) {
    $('lock').hidden = false
    return
  }
  renderer.domElement.requestPointerLock()?.catch(() => {
    $('lock').hidden = false
  })
}
document.onpointerlockchange = () => {
  if (!document.pointerLockElement && locked) pause()
  locked = !!document.pointerLockElement
  if (locked) $('lock').hidden = true
}
window.onblur = pause
window.onkeydown = (e) => {
  if (state !== 'play') return
  if (e.code === 'Escape' || e.code === 'KeyP') {
    pause()
    return
  }
  if (!e.altKey && !e.metaKey) e.preventDefault()
  sim.key(e.code, true)
}
window.onkeyup = (e) => sim?.key(e.code, false)
window.onmousemove = (e) => {
  if (state === 'play') sim.look(e.movementX, e.movementY)
}
window.onmousedown = (e) => {
  if (state !== 'play') return
  if (!locked) {
    capture()
    return
  }
  sim.button(e.button, true)
}
window.onmouseup = (e) => sim?.button(e.button, false)
window.oncontextmenu = (e) => e.preventDefault()

// Lightweight weather over a frame from the game, paused during a round.
const flurry = $('flurry'),
  ctx = flurry.getContext('2d')
const motes = Array.from({ length: 390 }, () => [
  Math.random(),
  Math.random(),
  Math.random(),
])
let prev = 0
function animateMenu(time) {
  if ($('menu').hidden) return
  requestAnimationFrame(animateMenu)
  if (time - prev < 32) return
  const dt = Math.min(0.05, (time - prev) / 1000)
  prev = time
  if (flurry.width !== innerWidth || flurry.height !== innerHeight) {
    flurry.width = innerWidth
    flurry.height = innerHeight
  }
  const w = flurry.width,
    h = flurry.height
  ctx.clearRect(0, 0, w, h)
  if (!cfg.snow || matchMedia('(prefers-reduced-motion: reduce)').matches)
    return
  const t = time * 0.001
  ctx.globalAlpha = cfg.snow / 170
  for (let i = 0; i < 9; i++) {
    const x = ((t * 0.042 + i * 0.28) % 1.6) - 0.3
    ctx.setTransform(
      w * 0.29,
      0,
      0,
      h * 0.066,
      x * w,
      h * (0.78 + 0.094 * Math.sin(i * 4.76 + t * 0.27)),
    )
    const fog = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    fog.addColorStop(0, '#cfdeeb19')
    fog.addColorStop(1, '#cfdeeb00')
    ctx.fillStyle = fog
    ctx.fillRect(-1, -1, 2, 2)
  }
  ctx.resetTransform()
  for (const p of motes) {
    const d = 0.16 + p[2] ** 3
    p[0] = (p[0] + dt * d * (0.083 + 0.045 * Math.sin(p[1] * 9 + t)) + 1) % 1
    p[1] = (p[1] + dt * (0.036 + 0.119 * d)) % 1
    ctx.globalAlpha = ((0.23 + 0.46 * d) * cfg.snow) / (cfg.hall ? 320 : 140)
    ctx.fillStyle = '#e3eef6'
    ctx.beginPath()
    ctx.ellipse(w * p[0], h * p[1], d * 1.35, d * 2.35, -0.52, 0, Math.PI * 2)
    ctx.fill()
  }
}
new MutationObserver((records) => {
  if (!$('menu').hidden && records.some((r) => r.oldValue !== null))
    requestAnimationFrame(animateMenu)
}).observe($('menu'), {
  attributes: true,
  attributeFilter: ['hidden'],
  attributeOldValue: true,
})
requestAnimationFrame(animateMenu)
