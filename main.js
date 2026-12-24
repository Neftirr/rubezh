import { rooms } from './rooms.js'
import { handheld, touchscreen } from './touch.js'
import * as T from './assets/three.module.min.js'
import { detail, waitForTextures } from './world.js'
import { loadModels, releaseModels } from './models.js'
import { game } from './game.js'
import { audio, activeAudio, effect } from './audio.js'
import { locations, mapId, area, selectMap } from './locations.js'
import { presets } from './quality.js'

const $ = (id) => document.getElementById(id)
const ids = Object.keys(locations)
const cfg = {
  hall: false,
  woods: true,
  village: true,
  touch: handheld,
  preset: handheld
    ? 'low'
    : (navigator.deviceMemory ?? 4) >= 8
      ? 'high'
      : 'medium',
  hd: !handheld && (navigator.deviceMemory ?? 4) >= 8,
  dynamic: true,
  snow: 100,
  sens: 85,
  motion: matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 0
    : handheld
      ? 46
      : 75,
  vol: 45,
  quality: handheld ? 80 : 100,
  lens: true,
  dot: handheld,
}
let remembered
try {
  remembered = JSON.parse(localStorage.kontur)
  if (remembered) {
    for (const name of Object.keys(cfg)) {
      if (
        handheld &&
        remembered.touch === undefined &&
        ['quality', 'hd', 'motion', 'dot', 'preset'].includes(name)
      )
        continue
      if (typeof remembered[name] === typeof cfg[name])
        cfg[name] = remembered[name]
    }
  }
} catch {}
if (!Object.hasOwn(presets, cfg.preset))
  cfg.preset = handheld ? 'low' : 'medium'
for (const field of document.querySelectorAll('#options input[type=range]')) {
  field.value = cfg[field.id]
  cfg[field.id] = field.valueAsNumber
}
const url = new URL(location.href)
const direct = url.searchParams.get('map')
url.hash = ''
selectMap(
  cfg,
  ids.includes(direct) ? direct : remembered ? mapId(remembered) : 'village',
)
let renderer,
  sim,
  state = 'home',
  last,
  locked = false,
  frameId,
  readyMap,
  volumeBeforeMute = cfg.vol || 45

let partner = null,
  loadTask = 0,
  freeMouse = false
const pad = touchscreen(cfg, () => sim, pause)
function save() {
  try {
    localStorage.kontur = JSON.stringify(cfg)
  } catch {}
  $('sound')
    .querySelector('use')
    .setAttribute('href', cfg.vol ? '#audio' : '#mute')
  $('sound').setAttribute('aria-pressed', String(!!cfg.vol))
  $('sound').title = cfg.vol ? 'Выключить звук' : 'Включить звук'
}
detail(cfg.hd)
save()
function level() {
  const id = mapId(cfg),
    place = area(cfg)
  document.title = 'РУБЕЖ • ' + place.title
  $('menu').dataset.map = id
  $('touch-help').hidden = !cfg.touch
  $('key-help').hidden = cfg.touch
  $('help').querySelector('p').textContent = cfg.woods
    ? 'Переживи три волны по ' +
      place.group +
      ' заражённых. Между волнами пополняются здоровье и боезапас.' +
      (cfg.village && !cfg.touch ? ' Нажми F, чтобы включить фонарь.' : '')
    : 'Зачисти сектор от пяти противников.'
  for (const name of ids)
    $(name).setAttribute('aria-pressed', String(id === name))
  $('mode').textContent = cfg.woods ? 'Выживание' : 'Зачистка'
  document
    .querySelector('.eyebrow use')
    .setAttribute('href', cfg.woods ? '#infection' : '#target')
  document.querySelector('h1').textContent = place.title
  document.querySelector('.objective').innerHTML = cfg.woods
    ? '3 волны <b></b> ' + place.group * place.waves + ' заражённых'
    : '5 противников <b></b> Один раунд'
  $('hour').textContent = place.hour
  $('temp').textContent = '−' + Math.abs(place.temperature) + ' °C'
  $('place').textContent = place.coords
}
level()
function choose(id) {
  if (state !== 'home' || id === mapId(cfg)) return
  selectMap(cfg, id)
  url.searchParams.set('map', id)
  history.replaceState(null, '', url)
  level()
  save()
}
for (const id of ids) $(id).onclick = () => choose(id)
function advance(d) {
  const i = ids.indexOf(mapId(cfg))
  choose(ids[(i + d + ids.length) % ids.length])
}
$('prev').onclick = () => advance(-1)
$('next').onclick = () => advance(1)
const labels = {
  low: 'До 720p. Базовые тени, туман и мягкое свечение. Для слабой графики.',
  medium:
    'До 900p. Контактные тени SSAO и объёмный свет. Отражения от окружения.',
  high: 'До 1080p. Добавляет отражения SSR, динамические тени от фонаря и объёмные лучи.',
  ultra:
    'До 1440p. Более точные тени, отражения SSR, объёмный свет и свечение.',
}
const settings = [...document.querySelectorAll('#options input')]
function controls() {
  for (const el of settings) {
    if (el.type === 'checkbox') el.checked = cfg[el.id]
    else {
      el.value = cfg[el.id]
      el.previousElementSibling.value = el.value + '%'
    }
  }
  for (const button of document.querySelectorAll('[data-preset]'))
    button.setAttribute(
      'aria-pressed',
      String(button.dataset.preset === cfg.preset),
    )
  $('preset-info').textContent = labels[cfg.preset]
}
for (const el of settings)
  el.oninput = () => {
    cfg[el.id] = el.type === 'checkbox' ? el.checked : +el.value
    if (el.id === 'hd') detail(cfg.hd)
    if (el.id === 'vol') audio(cfg.vol)
    save()
    controls()
  }
for (const button of document.querySelectorAll('[data-preset]'))
  button.onclick = () => {
    cfg.preset = button.dataset.preset
    cfg.hd = presets[cfg.preset].hd
    cfg.quality = 100
    detail(cfg.hd)
    controls()
    save()
  }
controls()
$('sound').onclick = () => {
  if (cfg.vol) volumeBeforeMute = cfg.vol
  cfg.vol = cfg.vol ? 0 : volumeBeforeMute
  audio(cfg.vol)
  controls()
  save()
}
if (!document.documentElement.requestFullscreen || !document.fullscreenEnabled)
  $('full').hidden = true
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    $('full').title = 'Полноэкранный режим недоступен'
  }
}
function panel(help) {
  $('touch-help').hidden = !cfg.touch
  $('key-help').hidden = cfg.touch
  $('options').hidden = help
  $('help').hidden = !help
  $('panel').showModal()
}
$('controls').onclick = () => panel(true)
$('settings').onclick = () => panel(false)
$('close').onclick = $('back').onclick = () => $('panel').close()
function menu(next, title, result) {
  state = next
  $('start').disabled = false
  cancelAnimationFrame(frameId)
  activeAudio(false)
  $('loading').hidden = true
  pad.show(false)
  sim?.clear()
  if (document.pointerLockElement) document.exitPointerLock()
  freeMouse = false
  $('menu').hidden = false
  $('hud').hidden = true
  $('menu').dataset.state = next
  level()
  if (next !== 'home') {
    $('mode').textContent =
      area(cfg).title + '   /   ' + (cfg.woods ? 'Выживание' : 'Зачистка')
    document.querySelector('h1').textContent =
      next === 'pause' ? 'Пауза' : title
    if (next === 'end')
      document.querySelector('.objective').textContent = result
  }
  $('start').querySelector('span').textContent =
    next === 'pause'
      ? 'Продолжить'
      : next === 'home'
        ? 'Начать операцию'
        : 'Ещё раз'
  $('quit').hidden = next === 'home'
  $('quit').textContent = partner ? 'Выйти из комнаты' : 'В главное меню'
  if (next === 'pause' && partner) {
    document.querySelector('.objective').textContent =
      'Игра остановлена для обоих. Нажмите «Продолжить» вдвоём.'
  }
  if (next === 'end' && partner) {
    document.querySelector('.objective').textContent += '   ·   Счёт команды'
  }
  $('cancelLoad').hidden = true
  $('squad').hidden = true
}
function exitRoom() {
  partner = null
  loadTask++
  menu('home')
}
const roomUI = rooms(cfg, {
  select: choose,
  begin(link) {
    partner = link
    start()
  },
  abort() {
    exitRoom()
  },
  pause: () => pause(false),
})
$('quit').onclick = () => {
  roomUI.leave()
  exitRoom()
}
function pause(notify = true) {
  if (state !== 'play') return
  if (notify) partner?.pause()
  menu('pause')
}
function frame(now) {
  if (state !== 'play') return
  sim.update(Math.min(0.065, Math.max(0.001, (now - last) / 1000)))
  last = now
  pad.draw()
  if (state === 'play') frameId = requestAnimationFrame(frame)
}
function progress(text, ratio) {
  $('loadtext').textContent = text
  $('progress').value = ratio
}
const paintFrame = () =>
  new Promise((resolve) => requestAnimationFrame(resolve))
$('start').onclick = () => start()
async function start() {
  if (state === 'loading' || state === 'play') return
  const resume = state === 'pause',
    id = mapId(cfg)
  const task = ++loadTask,
    link = partner,
    cacheKey = id + (link ? '/pair' : '/solo')
  state = 'loading'
  $('start').disabled = true
  try {
    audio(cfg.vol)
    activeAudio(true)
    effect('click', 0.18)
    const first =
      !sim || readyMap !== cacheKey || (!resume && link && sim.link !== link)
    if (first || link) {
      $('cancelLoad').hidden = !link
      $('cancelLoad').textContent = cfg.touch
        ? 'Выйти из комнаты'
        : 'Выйти из комнаты  ·  Esc'
      $('loading').className = id
      $('loadhint').innerHTML = cfg.touch
        ? 'Джойстик слева отвечает за движение. Веди пальцем справа, чтобы осмотреться.'
        : cfg.village
          ? 'Включи фонарь клавишей <kbd>F</kbd>. Держи <kbd>Tab</kbd>, чтобы проверить боезапас и здоровье.'
          : cfg.woods
            ? 'Между волнами ты восстановишь здоровье и пополнишь боезапас.'
            : 'Удерживай <kbd>Q</kbd> или <kbd>E</kbd>, чтобы выглянуть из укрытия.'
      $('loading').hidden = false
      document.querySelector('.loadtitle').textContent = area(cfg).title
      progress('Загрузка сектора', 0.018)
    }
    if (!renderer) {
      renderer = new T.WebGLRenderer({ powerPreference: 'high-performance' })
      document.body.prepend(renderer.domElement)
    }
    capture()
    if (first) {
      await paintFrame()
      if (task !== loadTask) return
      sim?.dispose()
      sim = null
      readyMap = null
      releaseModels()
      await loadModels(
        renderer,
        cfg.woods,
        cfg.hall,
        (current, total) => {
          if (task === loadTask)
            progress(
              'Модели  ' + current + ' / ' + total,
              0.04 + (0.62 * current) / total,
            )
        },
        cfg.village,
        !!link,
      )
      if (task !== loadTask) return
      progress('Подготовка локации', 0.68)
      await paintFrame()
      if (task !== loadTask) return
      sim = game(
        cfg,
        (win, n, t) => {
          const total = area(cfg).group * area(cfg).waves
          menu(
            'end',
            win ? 'Победа' : 'Поражение',
            n + ' из ' + total + '   ·   ' + t,
          )
        },
        renderer,
        link,
      )
      progress('Материалы', 0.78)
      await waitForTextures()
      if (task !== loadTask) return
      progress('Освещение', 0.86)
      await paintFrame()
      if (task !== loadTask) return
      sim.reset()
      sim.update(0.001)
      await waitForTextures()
      progress('Готово', 1)
      await paintFrame()
      if (task !== loadTask) return
      readyMap = cacheKey
    } else {
      sim.size()
      if (!resume) sim.reset()
    }
    if (link) {
      progress('Ждём напарника', 1)
      $('loadhint').textContent =
        'Когда оба игрока будут готовы, игра продолжится автоматически.'
      const ok = await link.sync()
      if (!ok || task !== loadTask) return
    }
    state = 'play'
    last = performance.now()
    $('menu').hidden = true
    $('loading').hidden = true
    $('hud').hidden = false
    $('squad').hidden = !link
    pad.show(true)
    if (!cfg.touch && !document.pointerLockElement) $('lock').hidden = false
    if (document.hidden || (link && !link.playing)) pause()
    else frameId = requestAnimationFrame(frame)
  } catch (err) {
    if (task !== loadTask) return
    readyMap = null
    if (partner) {
      roomUI.leave()
      partner = null
    }
    console.error(err)
    menu('home')
    document.querySelector('.objective').textContent = renderer
      ? 'Не удалось загрузить карту. Попробуй ещё раз.'
      : 'Для игры нужен WebGL 2.'
  } finally {
    if (task === loadTask) $('start').disabled = false
  }
}
function capture() {
  $('lock').hidden = true
  if (cfg.touch) return
  const hint = $('lock')
  hint.textContent = 'Нажми на экран для захвата мыши'
  if (!renderer.domElement.requestPointerLock) {
    fallbackMouse()
    return
  }
  try {
    renderer.domElement.requestPointerLock()?.catch(fallbackMouse)
  } catch {
    fallbackMouse()
  }
}
function fallbackMouse() {
  if (cfg.touch || document.pointerLockElement) return
  freeMouse = true
  $('lock').hidden = false
  $('lock').textContent =
    'Браузер ограничил захват мыши. Веди курсором для обзора или включи экранные кнопки.'
}
document.onpointerlockerror = fallbackMouse
document.onpointerlockchange = () => {
  if (document.pointerLockElement && state !== 'play' && state !== 'loading') {
    document.exitPointerLock()
    return
  }
  if (!document.pointerLockElement && locked && !cfg.touch) pause()
  locked = !!document.pointerLockElement
  if (locked) {
    $('lock').hidden = true
    freeMouse = false
  }
}
window.onblur = pause
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
window.onkeydown = (e) => {
  if ($('panel').open || $('lobby').open) return
  if (state === 'loading' && e.code === 'Escape' && partner) {
    e.preventDefault()
    $('cancelLoad').click()
    return
  }
  if (state === 'home' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
    e.preventDefault()
    advance(e.code === 'ArrowLeft' ? -1 : 1)
    return
  }
  if (state === 'pause' && e.code === 'KeyP' && !e.repeat) {
    e.preventDefault()
    $('start').click()
    return
  }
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
  if (state === 'play' && !cfg.touch && (locked || freeMouse))
    sim.look(e.movementX, e.movementY)
}
window.onmousedown = (e) => {
  if (state !== 'play' || cfg.touch) return
  if (!locked && !freeMouse) {
    capture()
    return
  }
  if (freeMouse) $('lock').hidden = true
  sim.button(e.button, true)
}
window.onmouseup = (e) => !cfg.touch && sim?.button(e.button, false)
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
  ctx.globalAlpha = cfg.snow / (cfg.village ? 112 : 170)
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
