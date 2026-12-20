import * as T from './assets/three.module.min.js'
import { loadModels } from './models.js'
let renderer, ready
import { game } from './game.js'
import { audio, noise } from './audio.js'
const $ = (id) => document.getElementById(id)
const cfg = {
  hall: true,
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
function level() {
  $('level').setAttribute('aria-pressed', String(cfg.hall))
  $('yard').setAttribute('aria-pressed', String(!cfg.hall))
  $('place').textContent = cfg.hall
    ? '56° 19′ N   44° 00′ E'
    : '56° 22′ N   43° 57′ E'
}
level()
for (const id of ['level', 'yard'])
  $(id).onclick = () => {
    if (state === 'pause' || (id === 'level') === cfg.hall) return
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
function menu(next, title) {
  $('yard').disabled = $('level').disabled = next === 'pause'
  state = next
  cancelAnimationFrame(frameId)
  $('loading').hidden = true
  sim?.clear()
  if (document.pointerLockElement) document.exitPointerLock()
  $('menu').hidden = false
  $('hud').hidden = true
  $('mode').textContent = title
  $('start').querySelector('span').textContent =
    next === 'pause'
      ? 'Продолжить'
      : next === 'home'
        ? 'Начать операцию'
        : 'Ещё раз'
  $('quit').hidden = next === 'home'
}
$('quit').onclick = () => menu('home', 'ОДИНОЧНАЯ ИГРА')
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
      $('yard').disabled = $('level').disabled = true
      renderer ??= new T.WebGLRenderer({ powerPreference: 'high-performance' })
      document.body.prepend(renderer.domElement)
      capture()
      ready ??= loadModels(renderer)
      await ready
      $('start').disabled = false
      $('yard').disabled = $('level').disabled = false
    }
    sim ??= game(
      cfg,
      (win, n, t) =>
        menu(
          'end',
          (win ? 'ВЫПОЛНЕНО' : 'ПОРАЖЕНИЕ') + ' / ' + n + ' ИЗ 5 / ' + t,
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
