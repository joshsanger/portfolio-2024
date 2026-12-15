// Procedural 3D ASCII Gaussian splat field — portfolio spin on Solar Tide
// from living-ascii (Afterglow, MIT License).
//
// Two bespoke variants:
//   - "home": Bioluminescent Teal & Solar Gold horizon framed asymmetrically
//             to the right on wide viewports so left-aligned hero typography pops.
//   - "lost": Stormy Moonlit Teal & Abyssal Cobalt tide for the 404 "lost at sea" hero.

export type HeroVariant = 'home' | 'lost'

export interface SunConfig {
  x: number
  y: number
  z: number
  radiusScale: number
}

const { sin, cos, exp, PI } = Math
const tau = PI * 2
const clamp = (x: number) => Math.max(0, Math.min(1, x))
const hill = (x: number) => exp(-x * x)

export function getSunConfig(aspect: number, variant: HeroVariant): SunConfig {
  if (variant === 'lost') {
    return { x: 0, y: 7.4, z: 51, radiusScale: 0.125 }
  }
  // Frame the rising solar disc to the right on widescreen desktops so it balances
  // the left-aligned "Josh Sanger" hero headline.
  let offsetX = aspect > 1.05 ? Math.min(13.5, (aspect - 0.85) * 14.5) : 0
  return { x: offsetX, y: 8.8, z: 51, radiusScale: 0.135 }
}

export function sunDrop(opening: number, sunY: number): number {
  return sunY * (1 - opening) ** 2 * (1 + 2 * opening)
}

function randomStream(seed: number) {
  let state = seed
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
}

type FoldDef = [
  depth: number,
  knots: number[],
  drop: number,
  shear: number,
  spacing: number,
  warm: number,
]

// Seven rolling ridges with slightly refined spacing for fast hero boot + 60fps.
const HOME_FOLDS: FoldDef[] = [
  [36, [0.46, 0.4, 0.43, 0.46, 0.44, 0.39, 0.36, 0.4, 0.33], 0.27, 0.17, 4.8, 0.78],
  [26, [0.39, 0.36, 0.42, 0.49, 0.51, 0.44, 0.38, 0.3, 0.24], 0.32, -0.25, 5.6, 0.46],
  [18, [0.37, 0.38, 0.49, 0.53, 0.54, 0.46, 0.35, 0.28, 0.36], 0.38, -0.22, 6.5, 0.22],
  [12, [0.47, 0.48, 0.46, 0.5, 0.59, 0.61, 0.5, 0.43, 0.44], 0.43, 0.31, 7.6, 0.58],
  [8, [0.69, 0.7, 0.71, 0.68, 0.61, 0.54, 0.47, 0.46, 0.49], 0.51, -0.42, 9.4, 0.3],
  [5.25, [0.63, 0.59, 0.63, 0.73, 0.78, 0.81, 0.75, 0.62, 0.58], 0.53, 0.28, 11.4, 0.12],
  [3.1, [0.92, 0.83, 0.89, 1.02, 0.91, 0.78, 0.72, 0.71, 0.81], 0.57, -0.45, 14.6, 0.22],
]

const LOST_FOLDS: FoldDef[] = [
  [36, [0.38, 0.34, 0.44, 0.49, 0.45, 0.41, 0.35, 0.43, 0.36], 0.28, 0.21, 4.9, 0.25],
  [26, [0.34, 0.31, 0.42, 0.52, 0.54, 0.47, 0.4, 0.32, 0.26], 0.33, -0.29, 5.8, 0.18],
  [18, [0.32, 0.36, 0.5, 0.56, 0.58, 0.49, 0.36, 0.29, 0.39], 0.39, -0.24, 6.7, 0.14],
  [12, [0.42, 0.45, 0.44, 0.51, 0.64, 0.66, 0.52, 0.44, 0.46], 0.44, 0.34, 7.8, 0.22],
  [8, [0.66, 0.68, 0.72, 0.69, 0.62, 0.55, 0.48, 0.47, 0.52], 0.52, -0.46, 9.6, 0.12],
  [5.25, [0.58, 0.55, 0.62, 0.74, 0.81, 0.85, 0.78, 0.64, 0.6], 0.54, 0.31, 11.6, 0.08],
  [3.1, [0.89, 0.8, 0.88, 1.04, 0.93, 0.78, 0.73, 0.72, 0.83], 0.58, -0.48, 14.8, 0.1],
]

function profile(knots: number[], u: number): number {
  let x = 4 + 4.75 * u
  let i = Math.floor(x)
  let f = x - i
  let k = (n: number) => knots[Math.max(0, Math.min(knots.length - 1, i + n))]
  let a = k(-1)
  let b = k(0)
  let c = k(1)
  let d = k(2)
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
}

// Stable radix sort of finite Float32 depths (ported from ascii-splats).
// Flip positive bits for descending order; negatives already sort by magnitude.
function depthIndices(depth: Float32Array, count: number, stride: number, offset: number): Uint32Array {
  let bits = new Uint32Array(depth.buffer, depth.byteOffset, depth.length)
  let keys = new Uint32Array(count)
  let src = new Uint32Array(count)
  let dst = new Uint32Array(count)
  for (let i = 0, j = offset; i < count; i++, j += stride) {
    let word = depth[j] === 0 ? 0 : bits[j] // +0 and -0 tie
    keys[i] = word ^ (word >>> 31 ? 0 : 0x7fffffff)
    src[i] = i
  }
  let bins = new Uint32Array(2048)
  for (let shift = 0; shift < 32; shift += 11) {
    bins.fill(0)
    for (let i = 0; i < count; i++) bins[(keys[i] >>> shift) & 2047]++
    let cursor = 0
    for (let i = 0; i < bins.length; i++) {
      let size = bins[i]
      bins[i] = cursor
      cursor += size
    }
    for (let i = 0; i < count; i++) {
      let id = src[i]
      dst[bins[(keys[id] >>> shift) & 2047]++] = id
    }
    ;[src, dst] = [dst, src]
  }
  return src
}

export function depthOrder(data: Float32Array | Float64Array, count: number): Float32Array {
  let indices: Uint32Array
  if (data instanceof Float32Array) {
    indices = depthIndices(data, count, 16, 2)
  } else {
    // Solar Tide's near-coincident flecks require double precision.
    indices = new Uint32Array(count)
    for (let i = 0; i < count; i++) indices[i] = i
    indices.sort((a, b) => data[b * 16 + 2] - data[a * 16 + 2])
  }
  let result = new Float32Array(count * 16)
  for (let i = 0; i < count; i++) {
    let src = indices[i] * 16
    let dst = i * 16
    for (let j = 0; j < 16; j++) result[dst + j] = data[src + j]
  }
  return result
}

export function createSolarTideField(aspect: number, variant: HeroVariant): Float32Array {
  let rand = randomStream(variant === 'home' ? 467 : 913)
  let sun = getSunConfig(aspect, variant)
  let sunU = sun.x / sun.z
  let span = Math.max(0.54, Math.min(1.32, aspect / 1.6))
  let extent = aspect * 0.64 + 0.62
  let folds = variant === 'home' ? HOME_FOLDS : LOST_FOLDS

  let data = new Float64Array(16 * 104000)
  let cursor = 0

  function add(
    x: number,
    y: number,
    z: number,
    kind: number,
    slope: number,
    radius: number,
    r: number,
    g: number,
    b: number,
    alpha: number,
    t: number,
    sheet: number,
    ellipsoidAspect: number,
  ) {
    if (cursor === data.length) {
      let next = new Float64Array(data.length * 2)
      next.set(data)
      data = next
    }
    data[cursor++] = x
    data[cursor++] = y
    data[cursor++] = z
    data[cursor++] = kind
    data[cursor++] = 1
    data[cursor++] = slope
    data[cursor++] = 0
    data[cursor++] = radius
    data[cursor++] = r
    data[cursor++] = g
    data[cursor++] = b
    data[cursor++] = alpha
    data[cursor++] = t
    data[cursor++] = sheet
    data[cursor++] = rand()
    data[cursor++] = ellipsoidAspect
  }

  // Particulate solar / lunar disc with sparse escaping flecks.
  let discRadius = sun.radiusScale * Math.min(1, aspect * 1.6)
  let discCount = variant === 'home' ? 2100 : 1650
  for (let i = 0; i < discCount; i++) {
    let a = rand() * tau
    let r = Math.sqrt(rand()) + (i < 240 ? rand() ** 4 * 0.24 : 0)
    let x = cos(a) * r
    let y = sin(a) * r
    let f = clamp(0.5 - y * 0.5)
    let s = ((2.1 + rand() * 1.95) * discRadius) / 100

    let cr: number
    let cg: number
    let cb: number
    if (variant === 'home') {
      // Warm peach-gold top melting into rose-coral near the horizon
      cr = 1.54 - 0.08 * f
      cg = 0.98 - 0.56 * f
      cb = 0.72 - 0.16 * f
    } else {
      // Pale lavender-rose moon disc for the 404 "lost at sea" horizon
      cr = 1.18 - 0.2 * f
      cg = 0.86 - 0.28 * f
      cb = 1.48 - 0.18 * f
    }

    add(
      sun.x + x * discRadius * sun.z,
      sun.y + y * discRadius * sun.z,
      sun.z - 0.7 * Math.sqrt(Math.max(0, 1 - r * r)),
      1,
      0.07 * sin(x * 6),
      s * sun.z,
      cr,
      cg,
      cb,
      r <= 1 ? 0.94 : 0.24,
      r,
      0,
      1.25,
    )
  }

  // Seven rolling ASCII wave sheets
  for (let layer = 0; layer < folds.length; layer++) {
    let [depth, knots, drop, shear, spacing, warm] = folds[layer]
    let gap = spacing / 795
    let rows = Math.ceil((drop / gap) * 0.86)

    let altitude = (u: number, t: number) => {
      let k = u / span
      let v = k - t * shear + sin(k * 7 + layer) * t * 0.06
      return (
        profile(knots, v) +
        drop * t ** 1.46 +
        (0.016 * sin(11 * v + layer * 2 + t * 6) +
          0.007 * sin(v * 22 + t * 13 + layer) +
          0.003 * sin(v * 60 + t * 8)) *
          (0.5 + t) +
        t * 0.043 * cos(6 * k + layer + t * 5)
      )
    }

    for (let j = 0; j < rows; j++) {
      let t = j / rows
      let z = depth * (1 - 0.31 * t)
      for (let k = -extent; k < extent; k += gap) {
        let u = k + (rand() - 0.5) * gap * 0.42 + gap * 1.35 * sin(j * 0.33 + k * 5)
        let p = t + ((rand() - 0.5) * 0.21) / rows
        let v = altitude(u, Math.max(0, p)) + (rand() - 0.5) * 0.15 * gap
        let slope = (altitude(u - 0.002, t) - altitude(u + 0.002, t)) / 0.004
        let bend = (u - sunU) / span - shear * t
        let ripple = sin(48 * t + 6 * sin(7 * bend + layer) + bend * 9) * 0.5 + 0.5
        let seam = sin(115 * t + sin(13 * bend) * 5 + layer * 4) * 0.5 + 0.5
        let ridge = exp(-t * (6.4 + 2.8 * sin(6 * bend)))
        let silk = 0.42 * hill((t - 0.48 - 0.15 * sin(6 * bend + layer)) / 0.102)
        let shine = (ridge + 0.085 + 0.147 * ripple ** 6 + 0.09 * seam ** 5 + silk) * (1 - t * 0.9)
        let sunlit = hill((bend + 0.06 * sin(layer * 4 + t * 9)) / (0.39 + 0.15 * sin(layer)))
        let brightness = shine * (0.7 + rand() * 0.57)
        let glint = rand() ** 20 * 1.2 * shine
        let shadow = 0.011 + 0.028 * (1 - layer / 6)

        let red: number
        let green: number
        let blue: number

        if (variant === 'home') {
          // Complementary dusk palette so the mint-teal (#76CDBC) UI pops:
          // Deep twilight indigo-plum troughs -> rose-pink & magenta ridges -> warm coral-peach sun path.
          let solar = clamp(
            warm * 0.26 + sunlit * (1.16 - layer * 0.09) + 0.19 * sin(bend * 6 + layer * 1.23),
          )
          let roseBand = clamp(
            0.35 + 0.45 * sin(bend * 4.2 + layer * 1.7 + t * 3.1) + 0.35 * (1 - layer / 6),
          )
          red = shadow * 1.65 + brightness * (0.42 + roseBand * 0.44 + solar * 0.68) + glint * 1.1
          green = shadow * 0.62 + brightness * (0.14 + solar * 0.48 + roseBand * 0.08) + glint * 0.72
          blue = shadow * 2.5 + brightness * (0.94 + roseBand * 0.24 - solar * 0.42) + glint * 0.88
        } else {
          // Deep midnight indigo & violet-rose lunar swells for the 404 hero
          let moonlit = clamp(
            warm * 0.22 + sunlit * (1.06 - layer * 0.08) + 0.18 * sin(bend * 5 + layer * 1.4),
          )
          red = shadow * 1.45 + brightness * (0.34 + moonlit * 0.58) + glint * 0.98
          green = shadow * 0.75 + brightness * (0.18 + moonlit * 0.34) + glint * 0.82
          blue = shadow * 3.2 + brightness * (1.04 + moonlit * 0.36) + glint * 1.12
        }

        let rad = gap * z * (0.43 + rand() * 0.116)
        add(u * z, (0.5 - v) * z, z, 0, slope, rad, red, green, blue, 0.94, t, layer, 1.2 + rand() * 0.45)

        if (j < 4 && rand() < 0.34) {
          let height = rand() ** 3 * (0.054 + layer * 0.01)
          add(
            u * z,
            (0.5 - v + height) * z,
            z,
            2,
            slope,
            rad * (0.3 + rand() * 0.58),
            red + 0.26,
            green + (variant === 'home' ? 0.1 : 0.08),
            blue + 0.16,
            0.32 + rand() * 0.5,
            t,
            layer,
            1.15,
          )
        }
      }
    }
  }

  // Free drifting ASCII motes between surfaces
  for (let i = 0; i < 3200; i++) {
    let z = 2.5 + rand() ** 0.65 * 60
    let u = (rand() - 0.5) * extent * 2
    let v = rand() * 1.5 - 0.25
    let s = (0.00048 + rand() ** 5 * 0.0028) * (1 + 2 / z)
    let sunlit = hill((u - sunU) / span / 0.56)

    let mr = variant === 'home' ? 0.86 + 0.38 * sunlit : 0.68 + 0.34 * sunlit
    let mg = variant === 'home' ? 0.38 + 0.36 * sunlit : 0.42 + 0.28 * sunlit
    let mb = variant === 'home' ? 0.84 - 0.2 * sunlit : 1.04 + 0.14 * sunlit

    add(u * z, (0.5 - v) * z, z, 3, 0, s * z, mr, mg, mb, 0.13 + rand() ** 2 * 0.64, rand(), 0, 1.04)
  }

  // Occasional distant flock of 4 tiny ASCII seabirds gliding & flapping past the sun.
  // Depth z = 47.5 sits cleanly in front of the sun (z = 51) and well behind the
  // farthest wave ridge (z = 36), so waves naturally occlude birds that dip low.
  // params.y encodes birdId (0..3) and wingSide (-1, 0, +1) as birdId * 4 + (side + 1).
  let birdDepth = 47.5
  let birdR = variant === 'home' ? 0.52 : 0.44
  let birdG = variant === 'home' ? 0.27 : 0.36
  let birdB = variant === 'home' ? 0.46 : 0.72

  for (let birdId = 0; birdId < 4; birdId++) {
    let baseZ = birdDepth + (birdId - 1.5) * 0.22

    // Slender tapered body built from wing-aligned Living ASCII strokes (tail to beak)
    for (let i = 0; i < 8; i++) {
      let u = i / 7 // 0 = tail, 1 = beak
      let bx = (u - 0.5) * 1.35
      let arch = sin(u * PI) * 0.05
      let radius = 0.068 + sin(u * PI) * 0.032
      add(
        bx,
        arch,
        baseZ,
        4,
        (0.5 - u) * 0.2,
        radius,
        birdR,
        birdG,
        birdB,
        0.97,
        0,
        birdId * 4 + 1,
        1.75,
      )
    }

    // Swept gull wings built from clean, feather-aligned Living ASCII directional strokes
    for (let side of [-1, 1]) {
      for (let i = 0; i < 18; i++) {
        let t = (i + 0.5) / 18 // 0 = shoulder root, 1 = pointed wingtip
        let bx = 0.24 * sin(t * PI * 0.9) - 1.15 * t * t
        let by = 0.34 * sin(t * PI * 0.85) - 0.14 * t * t
        let bz = side * t * 2.95
        let radius = 0.095 - t * 0.045
        let slope = (0.5 - t * 0.9) * side
        add(
          bx,
          by,
          baseZ + bz * 0.08,
          4,
          slope,
          radius,
          birdR,
          birdG,
          birdB,
          0.97,
          t,
          birdId * 4 + (side + 1),
          2.0 + t * 0.3,
        )
      }
    }
  }

  return depthOrder(data, cursor / 16)
}
