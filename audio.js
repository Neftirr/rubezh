import { cues } from './foley.js'
import * as T from './assets/three.module.min.js'

// All timings are in seconds. A voice is one spatial emitter even when a
// sound comprises several overlapping mechanical transients.
const V = T.Vector3,
  rand = Math.random
const listenerPos = new V(),
  forward = new V(),
  up = new V(),
  probe = new T.Ray(),
  hit = new V()
const voices = new Set(),
  bank = new Map()
let ctx,
  master,
  mix,
  environment,
  wind,
  whistle,
  returns,
  volume = 0,
  running = false
let echoes = [],
  sleepTimer,
  loading
let walls = [],
  breath = 0,
  creak = 0,
  nextProbe = 0,
  cloth = 0,
  room = 0
function gain(value = 1) {
  const n = ctx.createGain()
  n.gain.value = value
  return n
}
function buffer(duration, channels = 1) {
  return ctx.createBuffer(
    channels,
    Math.ceil(duration * ctx.sampleRate),
    ctx.sampleRate,
  )
}
const white = () => rand() * 2 - 1
// A short early-reflection pattern followed by a dense, progressively
// darker stereo tail. Decay is the approximate time to -60 dB.
function impulse(decay, early) {
  const out = buffer(decay + 0.06, 2)
  for (let channel = 0; channel < 2; channel++) {
    const a = out.getChannelData(channel)
    let low = 0
    for (let i = 0; i < a.length; i++) {
      const t = i / ctx.sampleRate
      if (t < early[0]) continue
      const w = white()
      low += (w - low) * (0.087 + 0.39 * Math.exp(-t * 7))
      a[i] =
        (low + 0.15 * w) *
        Math.exp((-6.9 * t) / decay) *
        Math.min(1, (t - early[0]) * 29)
    }
    early.forEach((tap, j) => {
      const k = Math.floor(
        (tap + channel * (0.0007 + j * 0.00029)) * ctx.sampleRate,
      )
      a[k] = ((j % 2 ? -1 : 1) * 1.76) / (j + 1)
    })
  }
  return out
}
// A small bank of fixed delays avoids the pitch bends of changing delayTime
// while moving. Trace the horizontal cardinal axes every acoustic tick and
// crossfade the first returns into the closest delay taps.
const axes = [new V(1, 0, 0), new V(-1, 0, 0), new V(0, 0, 1), new V(0, 0, -1)]
const right = new V()
function makeEchoes() {
  const mono = gain()
  mono.channelCountMode = 'explicit'
  mono.channelCount = 1
  mix.connect(mono)
  return [0.004, 0.011, 0.021, 0.036, 0.059, 0.093, 0.142].map((seconds) => {
    const delay = ctx.createDelay(0.16),
      level = gain(0),
      pan = ctx.createStereoPanner()
    const tone = ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.frequency.value = 6800 / (1 + seconds * 22)
    delay.delayTime.value = seconds
    mono
      .connect(delay)
      .connect(tone)
      .connect(level)
      .connect(pan)
      .connect(master)
    return { seconds, level, pan, amplitude: 0, side: 0 }
  })
}
function updateEchoes(hall, inside, now) {
  for (const e of echoes) e.amplitude = e.side = 0
  right.crossVectors(forward, up).normalize()
  probe.origin.copy(listenerPos)
  for (const dir of axes) {
    let d = 25
    probe.direction.copy(dir)
    for (const box of walls) {
      if (
        box.max.y < 0.85 ||
        box.containsPoint(listenerPos) ||
        !probe.intersectBox(box, hit)
      )
        continue
      const dist = hit.distanceTo(listenerPos)
      if (dist > 0.08 && dist < d) d = dist
    }
    if (d >= 24) continue
    const time = Math.max(0.004, (2 * d) / 343)
    const amount = (hall ? 0.147 : inside ? 0.11 : 0.069) / (1 + d * 0.21)
    const pan = 0.86 * dir.dot(right)
    for (let i = 1; i < echoes.length; i++) {
      const a = echoes[i - 1],
        b = echoes[i]
      if (time > b.seconds) continue
      const t = (time - a.seconds) / (b.seconds - a.seconds)
      const w = amount * (1 - t)
      a.amplitude += w
      a.side += w * pan
      b.amplitude += amount - w
      b.side += (amount - w) * pan
      break
    }
  }
  for (const e of echoes) {
    e.level.gain.setTargetAtTime(e.amplitude, now, 0.057)
    e.pan.pan.setTargetAtTime(
      e.side / Math.max(0.0001, e.amplitude),
      now,
      0.057,
    )
  }
}
function startContext() {
  ctx = new AudioContext()
  master = gain(0)
  mix = gain()
  environment = gain()
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -12
  limiter.ratio.value = 8
  limiter.attack.value = 0.003
  limiter.release.value = 0.16
  master.connect(limiter).connect(ctx.destination)
  environment.connect(master)
  mix.connect(master)
  echoes = makeEchoes()
  returns = [
    [1.97, [0.022, 0.038, 0.071, 0.113, 0.171]],
    [0.58, [0.008, 0.014, 0.026, 0.043]],
    [1.16, [0.086, 0.16, 0.29]],
  ].map(([time, taps]) => {
    const reverb = ctx.createConvolver(),
      send = gain(0)
    reverb.buffer = impulse(time, taps)
    mix.connect(send).connect(reverb).connect(master)
    return send
  })

  wind = gain(0.036)
  whistle = gain(0.019)
  wind.connect(environment)
  whistle.connect(environment)
  loading = Promise.allSettled([loadActions(), loadWind()]).then((result) => {
    if (result.some((entry) => entry.status === 'rejected'))
      console.info('Не все звуки удалось загрузить')
  })
}
// A single decode per file, resampled to the device rate by Web Audio.
// Use seconds from the cue sheet so the same offsets work at 44.1 and 48 kHz.
async function recording(name) {
  const response = await fetch(
    new URL('./assets/' + name + '.wav', import.meta.url),
  )
  if (!response.ok) throw Error('Sound ' + name + ' HTTP ' + response.status)
  return ctx.decodeAudioData(await response.arrayBuffer())
}
async function loadActions() {
  const actions = await recording('actions')
  const pcm = actions.getChannelData(0),
    rate = actions.sampleRate
  for (const [name, ranges] of Object.entries(cues)) {
    bank.set(
      name,
      ranges.map(([start, duration]) => {
        const k = Math.round(start * rate),
          length = Math.round(duration * rate)
        const clip = ctx.createBuffer(1, length, rate)
        clip.copyToChannel(pcm.subarray(k, k + length), 0)
        return clip
      }),
    )
  }
}
async function loadWind() {
  const air = await recording('wind')
  const loop = ctx.createBufferSource(),
    tone = ctx.createBiquadFilter()
  loop.buffer = air
  loop.loop = true
  tone.type = 'bandpass'
  tone.frequency.value = 871
  tone.Q.value = 3
  tone.connect(whistle)
  const fade = gain(0)
  // Smooth loop entry, including slow loads mid-round.
  loop.connect(fade)
  fade.connect(wind)
  fade.connect(tone)
  fade.gain.setTargetAtTime(1, ctx.currentTime, 0.25)
  loop.start()
}
export function audio(level) {
  if (!ctx) {
    if (!window.AudioContext) return
    try {
      startContext()
    } catch {
      ctx = null
      return
    }
  }
  volume = level * 0.01
  if (running) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.016)
  return loading
}
export function activeAudio(active) {
  if (!ctx) return
  running = active
  clearTimeout(sleepTimer)
  if (active) {
    ctx.resume().catch(() => {})
    master.gain.setTargetAtTime(volume, ctx.currentTime, 0.024)
    breath = 1.2
    creak = 4 + rand() * 4
    nextProbe = cloth = 0
  } else {
    master.gain.cancelScheduledValues(ctx.currentTime)
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.013)
    for (const voice of voices) voice.stop()
    voices.clear()
    if (!ctx.startRendering)
      sleepTimer = setTimeout(() => {
        if (!running && ctx.state === 'running') ctx.suspend().catch(() => {})
      }, 450)
  }
}
// Re-sample obstructions for long sounds as the listener rounds a corner.
// Exclude the surfaces at the source and listener themselves.
function occlusion(pos) {
  const distance = listenerPos.distanceTo(pos)
  if (distance < 0.53) return 0
  probe.origin.copy(listenerPos)
  probe.direction.subVectors(pos, listenerPos).normalize()
  let count = 0
  for (const b of walls) {
    if (b.max.y < 0.28 || !probe.intersectBox(b, hit)) continue
    const d = hit.distanceTo(listenerPos)
    if (d > 0.095 && d < distance - 0.17 && ++count >= 2) break
  }
  return count
}
function filterVoice(voice, initial = false) {
  const count = occlusion(voice.pos)
  if (voice.occluded === count) return
  voice.occluded = count
  const freq = count === 0 ? 19200 : count === 1 ? 1160 : 536
  const level = voice.volume * (count === 0 ? 1 : count === 1 ? 0.49 : 0.27)
  if (initial) {
    voice.low.frequency.value = freq
    voice.level.gain.value = level
  } else {
    voice.low.frequency.setTargetAtTime(freq, ctx.currentTime, 0.065)
    voice.level.gain.setTargetAtTime(level, ctx.currentTime, 0.063)
  }
}
function cue(
  clip,
  loudness,
  position = null,
  pan = 0,
  delay = 0,
  rate = 1,
  priority = 1,
) {
  if (!ctx || !running || !volume || loudness < 0.001) return
  const family = bank.get(clip)
  if (!family?.length) return
  if (voices.size >= 30) {
    let oldest = null
    for (const v of voices)
      if (!oldest || v.priority < oldest.priority) oldest = v
    if (oldest.priority > priority) return
    oldest.stop()
    voices.delete(oldest)
  }
  const last = family.last
  const pick =
    last === undefined
      ? Math.floor(rand() * family.length)
      : (last + 1 + Math.floor(rand() * (family.length - 1))) % family.length
  family.last = pick
  const sample = family[pick]
  const source = ctx.createBufferSource(),
    level = gain(loudness)
  const plane = position ? ctx.createPanner() : ctx.createStereoPanner()
  const voice = {
    priority,
    level,
    volume: loudness,
    pos: position ? new V().copy(position) : null,
    stop() {
      level.gain.setTargetAtTime(0, ctx.currentTime, 0.006)
      source.stop(ctx.currentTime + 0.026)
    },
  }
  source.buffer = sample
  source.playbackRate.value = rate
  if (position) {
    plane.panningModel = 'HRTF'
    plane.distanceModel = 'inverse'
    plane.refDistance = 2.1
    plane.maxDistance = 64
    plane.rolloffFactor = 0.67
    plane.positionX.value = position.x
    plane.positionY.value = position.y
    plane.positionZ.value = position.z
    voice.low = ctx.createBiquadFilter()
    voice.low.Q.value = -0.36
    filterVoice(voice, true)
    source.connect(voice.low).connect(plane)
  } else {
    plane.pan.value = Math.max(-1, Math.min(1, pan))
    source.connect(plane)
  }
  plane.connect(level).connect(mix)
  source.onended = () => {
    voices.delete(voice)
    level.disconnect()
    plane.disconnect()
    source.disconnect()
    voice.low?.disconnect()
  }
  voices.add(voice)
  source.start(ctx.currentTime + delay)
}
export function effect(name, loudness, position = null, delay = 0, speed = 1) {
  cue(name, loudness, position, 0, delay, speed * (0.96 + rand() * 0.08))
}
export function bang(v = 1, pan = 0, pistol = false, position = null) {
  const speed = 0.962 + rand() * 0.067
  cue(pistol ? 'short' : 'long', v, position, pan, 0, speed, 3)
  if (!pistol) cue('short', v * 0.315, position, pan, 0.005, 1.08 * speed, 2)
  if (!position) cue('click', 0.124, null, 0.45, 0.048, speed * 1.27, 1)
}
export function growl(volume, position) {
  cue('groan', volume, position, 0, 0, 0.83 + rand() * 0.36, 2)
}
export function footstep(material, volume, position, side = 1) {
  cue(
    material,
    volume *
      (material === 'wood' ? 0.885 : material === 'concrete' ? 0.52 : 0.64),
    position,
    side * 0.12,
    0,
    0.917 + rand() * 0.163,
    position ? 0 : 1,
  )
  if (!position && running)
    cue(
      'cloth',
      volume * 0.125,
      null,
      0.24 * side,
      0.064,
      1.6 + rand() * 0.33,
      0,
    )
}
export function rustle(level = 0.3) {
  if (!running || cloth > 0) return
  cloth = 0.26
  cue('cloth', level * 0.63, null, -0.21, 0, 1.16 + rand() * 0.26, 0)
}
export function hear(camera, yard, cfg, time, dt, run, hp) {
  if (!running || !ctx) return
  const listener = ctx.listener
  listenerPos.copy(camera.position)
  camera.getWorldDirection(forward)
  up.set(0, 1, 0).applyQuaternion(camera.quaternion)
  if (listener.positionX) {
    listener.positionX.value = listenerPos.x
    listener.positionY.value = listenerPos.y
    listener.positionZ.value = listenerPos.z
    listener.forwardX.value = forward.x
    listener.forwardY.value = forward.y
    listener.forwardZ.value = forward.z
    listener.upX.value = up.x
    listener.upY.value = up.y
    listener.upZ.value = up.z
  } else {
    listener.setPosition(...listenerPos.toArray())
    listener.setOrientation(...forward.toArray(), ...up.toArray())
  }
  walls = yard.bounds
  cloth -= dt
  breath -= dt
  creak -= dt
  nextProbe -= dt
  if (nextProbe <= 0) {
    nextProbe = 0.102
    for (const v of voices) if (v.pos) filterVoice(v)
    const inside = cfg.hall || yard.room?.(listenerPos.x, listenerPos.z)
    room = inside ? 1 : 0
    const now = ctx.currentTime
    updateEchoes(cfg.hall, inside, now)
    returns[0].gain.setTargetAtTime(cfg.hall ? 0.66 : 0, now, 0.18)
    returns[1].gain.setTargetAtTime(!cfg.hall && room ? 0.57 : 0, now, 0.126)
    returns[2].gain.setTargetAtTime(
      room ? 0.028 : cfg.woods ? 0.19 : 0.36,
      now,
      0.197,
    )
    const gust =
      0.95 +
      0.26 * Math.sin(time * 0.49) +
      0.23 * Math.sin(time * 0.14) +
      0.13 * Math.sin(time * 1.83)
    wind.gain.setTargetAtTime((room ? 0.011 : 0.066) * gust, now, 0.17)
    whistle.gain.setTargetAtTime(
      (room ? 0.004 : 0.026) * gust * gust,
      now,
      0.32,
    )
  }
  if (breath <= 0 && hp > 0) {
    const stress = Math.min(1.47, run + 0.6 * (1 - hp / 100))
    cue(
      'breath',
      0.118 + 0.183 * stress,
      null,
      0.03,
      0,
      0.85 + 0.34 * stress,
      0,
    )
    breath = 3.83 - stress * 1.48 + rand() * 0.47
  }
  if (creak <= 0) {
    const pool = yard.creaks ?? []
    const near = pool.filter((p) => listenerPos.distanceToSquared(p) < 169)
    const pos = near.length
      ? near[Math.floor(rand() * near.length)]
      : listenerPos.clone().add(new V(white() * 5, rand() * 2, white() * 6))
    cue('hinge', cfg.woods ? 0.264 : 0.19, pos, 0, 0, 0.63 + rand() * 0.69, 0)
    creak = 5.1 + rand() * 11
  }
}
