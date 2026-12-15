// Canvas 2D software fallback for browsers without WebGL2 (ported from ascii-splats).
// Supports 3D depth-anchored click/tap picking across all concurrent pulse slots.

import { getSunConfig, sunDrop } from './field.ts'
import { letterCount, splatAtlas } from './glyphs.ts'
import { MAX_PULSES, type RenderState, type SolarTideRenderer } from './renderer.ts'

interface PulseHit {
  x: number
  y: number
  z: number
  scale: number
}

function smoothstep(start: number, end: number, value: number): number {
  let u = Math.max(0, Math.min(1, (value - start) / (end - start)))
  return u * u * (3 - 2 * u)
}

const side = 24
const colors = [
  // Deep indigo-violet to dusk rose-lavender (0..7)
  '#0d081a',
  '#1d1035',
  '#341957',
  '#55247a',
  '#82349e',
  '#b64eb8',
  '#e37ad1',
  '#ffd6f2',
  // Deep plum to coral-pink & warm peach-gold (8..15)
  '#240917',
  '#4d132c',
  '#851e48',
  '#bf2f62',
  '#eb4f7a',
  '#ff7a8a',
  '#ffae9c',
  '#ffe5cf',
]

function buildSprites(mix: number, glyphs: Uint8Array): HTMLCanvasElement {
  let page = document.createElement('canvas')
  page.width = colors.length * side
  page.height = (glyphs.length / 64) * side
  let ctx = page.getContext('2d')
  if (!ctx) return page
  let frame = ctx.createImageData(page.width, page.height)

  colors.forEach((color, i) => {
    let matches = color.slice(1).match(/../g) ?? ['00', '00', '00']
    let rgb = matches.map((hex) => parseInt(hex, 16))
    for (let j = 0; j < glyphs.length / 64; j++) {
      for (let y = 0; y < side; y++) {
        for (let x = 0; x < side; x++) {
          let u = (x + 0.5) / side - 0.5
          let v = (y + 0.5) / side - 0.5
          let k = ((j * side + y) * page.width + i * side + x) * 4
          let alpha = Math.exp(-9 * (u * u + v * v))
          let col = Math.floor(u * 14 + 3.5)
          let row = 7 - Math.floor(v * 12 + 4)
          let ink =
            col >= 0 && col < 8 && row >= 0 && row < 8 && glyphs[j * 64 + row * 8 + col] ? mix : 0
          for (let c = 0; c < 3; c++) frame.data[k + c] = rgb[c] * (1 - 0.19 * mix + ink * 1.75)
          frame.data[k + 3] = 255 * (alpha * (1 - 0.48 * mix) + ink * Math.sqrt(alpha))
        }
      }
    }
  })

  ctx.putImageData(frame, 0, 0)
  return page
}

export function createSoftwareRenderer(canvas: HTMLCanvasElement): SolarTideRenderer {
  let ctx = canvas.getContext('2d', { alpha: false })
  let glyphs = splatAtlas()
  let width = 1
  let height = 1
  let data: Float32Array = new Float32Array(0)
  let texture: HTMLCanvasElement | null = null
  let lastMix = -1

  let hits: (PulseHit | null)[] = Array.from({ length: MAX_PULSES }, () => null)
  let lastPulseVersions = new Uint32Array(MAX_PULSES)
  let lastPulseAges = new Float32Array(MAX_PULSES).fill(Infinity)
  let lastPulseX = new Float32Array(MAX_PULSES).fill(Number.NaN)
  let lastPulseY = new Float32Array(MAX_PULSES).fill(Number.NaN)

  function resize() {
    let cw = Math.max(1, canvas.clientWidth)
    let ch = Math.max(1, canvas.clientHeight)
    let ratio = Math.min(1, Math.sqrt(900000 / (cw * ch)))
    width = canvas.width = Math.max(1, Math.round(cw * ratio))
    height = canvas.height = Math.max(1, Math.round(ch * ratio))
  }

  function draw(state: RenderState) {
    let { pulses, pulseVersions } = state
    for (let i = 0; i < MAX_PULSES; i++) {
      let base = i * 4
      let px = pulses[base]
      let py = pulses[base + 1]
      let age = pulses[base + 2]
      let version = pulseVersions[i]
      if (
        age >= 0 &&
        age < 2.4 &&
        (version !== lastPulseVersions[i] ||
          age < lastPulseAges[i] ||
          px !== lastPulseX[i] ||
          py !== lastPulseY[i])
      ) {
        hits[i] = project(state, i)
      }
      lastPulseVersions[i] = version
      lastPulseX[i] = px
      lastPulseY[i] = py
      lastPulseAges[i] = age >= 0 ? age : Infinity
    }
    project(state, -1)
  }

  function project(state: RenderState, pickingSlot: number): PulseHit | null {
    if (!ctx) return null
    let { yaw, pitch, dolly, time, opening, radius, typeMix, pulses, variant } = state
    let picking = pickingSlot >= 0

    if (!picking && (typeMix !== lastMix || !texture)) {
      lastMix = typeMix
      texture = buildSprites(typeMix, glyphs)
    }

    let a = Math.cos(yaw)
    let b = Math.sin(yaw)
    let c = Math.cos(pitch)
    let d = Math.sin(pitch)
    let dist = (13 - dolly) * 0.74
    let pivot = dist + dolly
    let focal = height * (1 + dolly * 0.043)
    let aspect = width / Math.max(1, height)
    let sun = getSunConfig(aspect, variant)
    let drop = sunDrop(opening, sun.y)

    if (!picking) {
      let sd = a * c * (sun.z - pivot) + (sun.y - drop) * d + dist
      let sx = width / 2 + ((a * sun.x - b * (sun.z - pivot)) * focal) / sd
      let sy = height / 2 - (((sun.y - drop) * c - a * d * (sun.z - pivot)) * focal) / sd

      let sky = ctx.createRadialGradient(sx, sy, 0, sx, sy, focal * 0.72)
      let stops =
        variant === 'home'
          ? ['#ffc2a8', '#f05a7e', '#4d1a3d', '#1c0e29', '#090612']
          : ['#d4b8ff', '#7d52b8', '#2a164a', '#120c29', '#060512']
      stops.forEach((color, idx) => sky.addColorStop([0, 0.17, 0.34, 0.62, 1][idx], color))
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, width, height)
    }

    let count = data.length / 16
    let pickX = picking ? pulses[pickingSlot * 4] : 0
    let pickY = picking ? pulses[pickingSlot * 4 + 1] : 0

    for (let k = 0; k < count; k++) {
      let idx = picking ? count - 1 - k : k
      let i = idx * 16
      let kind = data[i + 3]
      // Stride slightly on software fallback for smooth frame rate (keep bird splats intact)
      if (kind !== 4 && (idx & 1) === 1) continue

      let x = data[i]
      let y = data[i + 1]
      let z = data[i + 2]
      let seed = data[i + 14]
      let layer = data[i + 13]
      let t = data[i + 12]
      let phase = (x / z) * 8 + layer * 2.3 + t * 5
      let reveal = 1

      if (kind === 4) {
        let period = 24
        let flightDur = 11
        let clock = time + 20.5
        let cycle = Math.floor(clock / period)
        let elapsed = clock % period
        if (elapsed > flightDur || opening < 0.55) continue
        let birdId = Math.floor(layer / 4)
        let wingSide = (layer % 4) - 1
        let baseZ = 47.5 + (birdId - 1.5) * 0.22
        let progress = elapsed / flightDur
        let h1 = Math.abs(Math.sin(cycle * 127.1 + 3.1) * 43758.5453) % 1
        let h2 = Math.abs(Math.sin(cycle * 311.7 + 7.7) * 43758.5453) % 1
        let dir = h1 > 0.38 ? 1 : -1
        let offsets: [number, number, number, number][] = [
          [0, 0, 0, 0.48],
          [-2.4, 0.95, 0.35, 0.43],
          [-3.9, -0.65, -0.25, 0.4],
          [-5.8, 0.42, 0.65, 0.36],
        ]
        let [ox, oy, oz, birdScale] = offsets[birdId] ?? offsets[0]
        let glideWave = Math.sin(progress * 6.8 + h1 * 5 + birdId * 1.9) * 0.5 + 0.5
        let flapAmp = smoothstep(0.2, 0.6, glideWave)
        let baseBeat = time * (4.7 + birdId * 0.28) + birdId * 2.1
        let flap = Math.sin(baseBeat - t * 1.1) * flapAmp
        let torsoBob = -0.06 * Math.sin(baseBeat + 0.45) * flapAmp
        let lx = x
        let ly = y + torsoBob
        let lz = (z - baseZ) / 0.08
        if (wingSide !== 0) {
          ly +=
            t *
            (flap * (0.35 + 1.25 * t) +
              (1 - flapAmp) * (0.22 * Math.sin(t * Math.PI * 0.85) - 0.14 * t))
          lz *= 1 - 0.16 * Math.abs(flap) * t
        }
        let bank = 0.54
        let cb = Math.cos(bank)
        let sb = Math.sin(bank)
        let halfSpan = 0.56 * aspect * 47.5
        let sunXAtBird = sun.x * (47.5 / 51)
        let sunYAtBird = sun.y * (47.5 / 51)
        let birdX = sunXAtBird + (-halfSpan + 2 * halfSpan * progress) * dir + ox * dir
        let birdY =
          sunYAtBird -
          0.35 +
          (h2 - 0.45) * 2.1 +
          oy +
          Math.sin(progress * Math.PI) * 1.35 +
          Math.sin(time * 0.8 + birdId * 2.3) * 0.22
        x = birdX + lx * dir * birdScale
        y = birdY + (ly * cb + lz * sb) * birdScale
        z = baseZ + oz + (lz * cb - ly * sb) * birdScale
        reveal =
          smoothstep(0, 0.1, progress) *
          (1 - smoothstep(0.9, 1, progress)) *
          smoothstep(0.55, 1, opening)
      }

      if (opening < 1) {
        if (kind === 1) y -= drop
        else if (kind === 0 || kind === 2) {
          y -= z * 0.064 * (1 - smoothstep(0.05 * layer, 0.69 + 0.05 * layer, opening))
        }
      }

      if (kind === 0 || kind === 2) {
        let wave = Math.sin(phase + time * 0.55) + 0.46 * Math.sin(phase * 2.27 - time * 0.38)
        y += z * (0.015 * wave + 0.009 * Math.cos(time * 0.35 + layer * 2 + t * 7))
        x += z * 0.021 * Math.sin(time * 0.36 + layer + t * 4 + phase * 0.26)
      }

      let px = x
      let py = y
      let pz = z

      let dz = z - pivot
      let cz = b * c * x + d * y + a * c * dz + dist
      if (cz < 0.35) continue

      let cx = a * x - b * dz
      let cy = -b * d * x + c * y - a * d * dz
      let u = (cx / cz) * focal
      let v = (cy / cz) * focal
      let w = ((data[i + 7] * radius * focal) / cz) * 3.4
      if (w < 1.2 || Math.abs(u) > width * 0.56 || Math.abs(v) > height * 0.56) continue
      let h = w / data[i + 15]

      if (picking) {
        let dx = (u - pickX * height) / w
        let dy = (v - pickY * height) / h
        if (reveal * data[i + 11] * Math.exp(-9 * (dx * dx + dy * dy)) >= 0.16) {
          return { x: px, y: py, z: pz, scale: focal / (height * cz) }
        }
        continue
      }

      for (let slot = 0; slot < MAX_PULSES; slot++) {
        let p = slot * 4
        let age = pulses[p + 2]
        if (age < 0 || age >= 2.4) continue
        let strength = Math.max(0, Math.min(1, pulses[p + 3]))
        let spread = 0.24 + (0.52 - 0.24) * strength
        let tighten = 28 + (17 - 28) * strength
        let decay = 3.6 + (1.48 - 3.6) * strength
        let origin = hits[slot]
        let r = origin
          ? Math.hypot(px - origin.x, py - origin.y, pz - origin.z) * origin.scale
          : Math.hypot(u / height - pulses[p], v / height - pulses[p + 1])
        let amount =
          height * Math.exp(-(((r - age * spread) * tighten) ** 2) - age * decay) * strength
        u += amount * (seed - 0.5) * 0.11
        v += amount * seed * 0.12
      }

      let red = data[i + 8]
      let green = data[i + 9]
      let blue = data[i + 10]
      let warmBank = variant === 'home' && red > blue * 1.08 ? 8 : 0
      let light = Math.min(7, Math.floor(Math.max(red, green, blue) * 6.5))
      let ch =
        seed < 0.15
          ? letterCount + Math.floor((16 * seed) / 0.15)
          : Math.floor(((seed * 354.3) % 1) * letterCount)

      ctx.globalAlpha = Math.min(1, reveal * data[i + 11])
      if (texture) {
        ctx.drawImage(
          texture,
          (warmBank + light) * side,
          ch * side,
          side,
          side,
          width / 2 + u - w / 2,
          height / 2 - v - h / 2,
          w,
          h,
        )
      }
    }

    if (!picking) ctx.globalAlpha = 1
    return null
  }

  return {
    resize,
    upload(field) {
      lastPulseVersions.fill(0)
      lastPulseAges.fill(Infinity)
      hits.fill(null)
      data = field
    },
    draw,
    dispose() {
      data = new Float32Array(0)
      texture = null
      hits.fill(null)
    },
    get count() {
      return data.length / 16
    },
  }
}
