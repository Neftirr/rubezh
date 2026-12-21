let ctx, master, buffer, rain, ambient, reverb, send
export function audio(volume, inside = true) {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -10
    limiter.ratio.value = 8
    limiter.attack.value = 0.002
    limiter.release.value = 0.14
    master.connect(limiter).connect(ctx.destination)
    reverb = ctx.createConvolver()
    const impulse = ctx.createBuffer(
      2,
      Math.round(ctx.sampleRate * 1.65),
      ctx.sampleRate,
    )
    for (let i = 0; i < 2; i++) {
      const channel = impulse.getChannelData(i)
      for (let j = 0; j < channel.length; j++) {
        const s = j / ctx.sampleRate
        channel[j] =
          s < 0.022 ? 0 : (Math.random() * 2 - 1) * Math.exp(-4.7 * s)
      }
    }
    reverb.buffer = impulse
    send = ctx.createGain()
    send.connect(reverb).connect(master)
    buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
    let a = buffer.getChannelData(0)
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1
    rain = ctx.createBufferSource()
    rain.buffer = buffer
    rain.loop = true
    let f = ctx.createBiquadFilter()
    f.frequency.value = 1300
    ambient = ctx.createGain()

    rain.connect(f).connect(ambient).connect(master)
    rain.start()
  }
  ambient.gain.value = inside ? 0.026 : 0.086
  send.gain.value = inside ? 0.68 : 0.16
  ctx.resume()
  master.gain.value = volume * 0.01
}
export function noise(freq, len, volume, delay = 0, pan = 0) {
  if (!ctx) return
  const t = ctx.currentTime + delay,
    s = ctx.createBufferSource(),
    g = ctx.createGain(),
    f = ctx.createBiquadFilter(),
    p = ctx.createStereoPanner()
  s.buffer = buffer
  f.type = 'lowpass'
  f.frequency.value = freq
  f.Q.value = 1.5
  f.frequency.exponentialRampToValueAtTime(freq * 0.34, t + len)
  p.pan.value = pan
  g.gain.setValueAtTime(volume, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  s.connect(f).connect(g).connect(p).connect(master)
  p.connect(send)
  s.start(t, Math.random())
  s.stop(t + len)
}
export function bang(v = 1, pan = 0, pistol = false) {
  if (ctx) {
    const t = ctx.currentTime,
      osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      p = ctx.createStereoPanner()
    p.pan.value = pan
    osc.frequency.setValueAtTime(pistol ? 218 : 178, t)
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.11)
    gain.gain.setValueAtTime(0.72 * v, t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19)
    osc.connect(gain).connect(p).connect(master)
    osc.start(t)
    osc.stop(t + 0.2)
  }
  const tone = 0.95 + 0.1 * Math.random()
  noise(10800 * tone, 0.043, 1.14 * v, 0, pan)
  noise(4300 * tone, 0.078, 0.36 * v, 0.027, pan)
  noise(2550 * tone, 0.046, 0.2 * v, pistol ? 0.083 : 0.064, pan)
  if (v === 1) {
    noise(750, 0.46, 0.21, 0.057, -0.62)
    noise(1420, 0.31, 0.16, 0.089, 0.51)
  }
  noise(pistol ? 3200 : 1850, 0.22, 0.73 * v, 0.013, pan)
  noise(6900, 0.135, 0.82 * v, 0, pan)
  noise(490, 0.39, 2.4 * v, 0.006, pan)
  noise(155, 0.43, 3.8 * v, 0, pan)
  noise(1900, 0.56, 0.37 * v, 0.048, -pan)
  noise(1000, 1.3, 0.28 * v, 0.13, pan)
  noise(6400, 0.075, 0.13 * v, 0.115, 0.6)
}

export function growl(volume, pan) {
  if (!ctx) return
  const now = ctx.currentTime,
    f = ctx.createBiquadFilter(),
    amp = ctx.createGain(),
    lr = ctx.createStereoPanner()
  f.type = 'bandpass'
  f.frequency.setValueAtTime(630, now)
  f.frequency.exponentialRampToValueAtTime(240, now + 0.84)
  lr.pan.value = pan
  amp.gain.setValueAtTime(0.0001, now)
  amp.gain.exponentialRampToValueAtTime(volume, now + 0.16)
  amp.gain.exponentialRampToValueAtTime(0.0001, now + 1.16)
  f.connect(amp).connect(lr).connect(master)
  lr.connect(send)
  for (const hz of [74, 79, 107]) {
    const o = ctx.createOscillator()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(hz + Math.random() * 20, now)
    o.frequency.linearRampToValueAtTime(hz * 0.65, now + 1.16)
    o.connect(f)
    o.start(now)
    o.stop(now + 1.2)
  }
  noise(920, 0.72, volume, 0.1, pan)
}
