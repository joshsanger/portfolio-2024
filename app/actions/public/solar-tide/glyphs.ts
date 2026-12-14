// Adapted from Living ASCII / Afterglow (MIT License, Yusen / living-ascii).
// 5x6 bitmap lettering + 64x64 smooth Bezier curve outlines + 8-direction strokes.

const letters: number[][] = [
  [0, 0, 0, 0, 4, 0], // .
  [0, 4, 0, 0, 4, 0], // :
  [0, 0, 14, 0, 0, 0], // -
  [4, 0, 12, 4, 4, 14], // i
  [0, 15, 0, 15, 0, 0], // =
  [0, 14, 16, 16, 14, 0], // c
  [0, 10, 4, 31, 4, 10], // *
  [17, 25, 21, 19, 17, 0], // N
  [12, 18, 12, 21, 18, 13], // &
  [4, 10, 17, 17, 10, 4],
  [0, 8, 31, 8, 4, 4],
  [25, 26, 4, 11, 19, 0],
  [17, 10, 4, 10, 17, 0],
  [4, 4, 31, 4, 4, 0],
  [14, 17, 19, 21, 25, 14],
  [10, 31, 10, 31, 10, 0],
  [14, 17, 6, 8, 17, 14],
  [14, 17, 2, 4, 0, 4],
  [31, 2, 4, 8, 16, 31],
  [4, 12, 4, 4, 4, 14],
  [17, 17, 31, 17, 17, 17],
  [14, 17, 19, 21, 18, 12],
  [31, 1, 2, 4, 8, 8],
  [17, 10, 4, 4, 4, 4],
  [4, 15, 20, 14, 5, 30],
  [0, 8, 21, 2, 0, 0],
  [16, 8, 4, 2, 1, 0],
]

const smoothPaths: string[] = [
  'M3.5 5.4v.2',
  'M3.5 2.5v.2 M3.5 5.4v.2',
  'M2 4h3',
  'M3.5 1.4v.1 M2.6 3h1v3.3 M2.3 6.3h2.6',
  'M2 3h3.4 M2 5h3.4',
  'M5.2 2.8C1 1.1 1 7.2 5.2 5.6',
  'M3.5 2v4 M1.75 3l3.5 2 M1.75 5l3.5-2',
  'M1.8 6.25v-4.5l3.7 4.5v-4.5',
  'M5.8 6.4C2.3 3 .95 1.6 3.4 1.6C6.3 1.6 .2 5 2.4 6.1Q4.6 7.3 5.7 3.8',
  'M3.6 1.35L5.7 4 3.6 6.65 1.5 4Z',
  'M1.7 3.5h4 M2.6 2q0 3.9 2.3 4.2',
  'M1.8 6.1l3.9-4.2 M2 2.2a.55 .55 0 1 1 0 .01 M5.3 5.4a.55 .55 0 1 1 0 .01',
  'M1.8 1.9l3.7 4.2 M5.5 1.9L1.8 6.1',
  'M1.6 4h4 M3.6 2v4',
  'M3.6 1.5C6.4 1.5 6.4 6.5 3.6 6.5S.8 1.5 3.6 1.5Z M2.2 5.8L5 2.2',
  'M1.6 3.1H6 M1.3 4.9h4.4 M3.3 1.8l-1 4.4 M5.1 1.8l-1 4.4',
  'M5.3 2.1C1.5 .1 .6 3.8 3.6 4S5.8 7.7 1.8 5.9',
  'M1.9 2.6C2.2 .8 5.4 1 5.4 2.6C5.4 4 3.6 3.6 3.6 4.7 M3.6 6.25v.1',
  'M1.8 1.8h3.7L1.8 6.2h3.7',
  'M2.3 2.6l1.4-1v4.8 M2.2 6.4h3.1',
  'M1.8 1.6v4.8 M5.5 1.6v4.8 M1.8 4h3.7',
  'M5 5.8C1.5 8.3 0 2.1 3.4 1.7C6.7 1.3 6.6 5.6 4.6 5.2V3.4C2.2 2.5 2.2 6 4.6 4.8',
  'M1.8 1.7h3.9L3 6.4',
  'M1.6 1.7l2 2.5 2-2.5 M3.6 4.2v2.1',
  'M5.2 2.4C1.6 1 1 3.7 3.6 4S5.7 6.8 2 5.7 M3.6 1.2v5.6',
  'M1.6 4.3C3 1.6 4.4 6.4 5.8 3.7',
  'M1.8 1.8l3.8 4.4',
]

export const letterCount = letters.length
export const smoothEm = 64

export function splatAtlas(): Uint8Array {
  let pixels = new Uint8Array((letterCount + 16) * 64)
  letters.forEach((rows, layer) => {
    rows.forEach((row, y) => {
      for (let x = 0; x < 5; x++) {
        if (row & (16 >> x)) pixels[layer * 64 + (6 - y) * 8 + x + 1] = 255
      }
    })
  })

  for (let bin = 0; bin < 8; bin++) {
    let angle = (bin * Math.PI) / 8
    let dx = Math.cos(angle)
    let dy = Math.sin(angle)
    let length = Math.max(Math.abs(dx), Math.abs(dy))
    for (let step = -2; step <= 2; step++) {
      let x = 3 + Math.round((step * dx) / length)
      let y = 3 + Math.round((step * dy) / length)
      let index = (letterCount + bin) * 64 + y * 8 + x
      pixels[index] = pixels[index + 512] = 255
      pixels[index + 512 + (Math.abs(dx) >= Math.abs(dy) ? 8 : 1)] = 255
    }
  }
  return pixels
}

export function smoothAtlas(): Uint8Array {
  let sheet = document.createElement('canvas')
  sheet.width = smoothEm
  sheet.height = smoothEm * (letterCount + 16)
  let ctx = sheet.getContext('2d')
  if (!ctx) return new Uint8Array(smoothEm * smoothEm * (letterCount + 16))

  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  for (let i = 0; i < letterCount + 16; i++) {
    ctx.setTransform(smoothEm / 8, 0, 0, -smoothEm / 8, 0, (i + 1) * smoothEm)
    ctx.lineWidth = 0.82
    if (i < letterCount) {
      ctx.stroke(new Path2D(smoothPaths[i]))
    } else {
      ctx.translate(3.6, 4)
      ctx.rotate((-((i - letterCount) % 8) * Math.PI) / 8)
      ctx.lineWidth = i >= letterCount + 8 ? 1.23 : 0.75
      ctx.stroke(new Path2D('M-2 0H2'))
    }
  }

  let rgba = ctx.getImageData(0, 0, sheet.width, sheet.height).data
  let mask = new Uint8Array(rgba.length / 4)
  for (let i = 0; i < mask.length; i++) mask[i] = rgba[i * 4 + 3]
  return mask
}
