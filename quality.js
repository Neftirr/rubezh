// Pixel budget and visual work are separate. A drop in resolution never
// changes collision geometry, encounter size or the simulation rate.
export const presets = {
  low: {
    rank: 0,
    cap: 720,
    shadow: 1024,
    ao: 0,
    steps: 0,
    rays: 0,
    scale: 0.4,
    bloom: 2,
    lod: 0.62,
    hd: false,
  },
  medium: {
    rank: 1,
    cap: 900,
    shadow: 1536,
    ao: 8,
    steps: 0,
    rays: 7,
    scale: 0.44,
    bloom: 3,
    lod: 0.82,
    hd: false,
  },
  high: {
    rank: 2,
    cap: 1080,
    shadow: 2048,
    ao: 13,
    steps: 19,
    rays: 13,
    scale: 0.56,
    bloom: 4,
    lod: 1,
    hd: true,
  },
  ultra: {
    rank: 3,
    cap: 1440,
    shadow: 3072,
    ao: 20,
    steps: 32,
    rays: 22,
    scale: 0.72,
    bloom: 5,
    lod: 1.28,
    hd: true,
  },
}
export const qualityFor = (cfg) => presets[cfg.preset] ?? presets.high

export function adaptiveResolution() {
  let last = 0,
    mean = 16.7,
    samples = 0,
    elapsed = 0,
    scale = 1,
    good = 0
  function reset() {
    samples = elapsed = good = last = 0
    mean = 16.7
    scale = 1
  }
  function sample(now, enabled) {
    const ms = now - last
    last = now
    if (!enabled) return (scale = 1)
    // Ignore loading, resizing and tab changes. Require sustained load
    // before reallocating targets, then give the GPU time to settle.
    if (ms <= 0 || ms > 240) {
      elapsed = samples = good = 0
      mean = 16.7
      return scale
    }
    if (samples++ < 9) return scale
    mean += (ms - mean) * 0.085
    elapsed += ms
    if (elapsed < 1060 || samples < 20) return scale
    elapsed = 0
    if (mean > 22.4 && scale > 0.59) {
      scale = Math.max(0.59, scale - (mean > 32 ? 0.13 : 0.07))
      good = samples = 0
    } else if (mean < 17.5 && scale < 1) {
      if (++good >= 3) {
        scale = Math.min(1, scale + 0.05)
        good = samples = 0
      }
    } else good = 0
    return scale
  }
  return { reset, sample }
}
