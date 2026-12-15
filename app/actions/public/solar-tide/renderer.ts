// WebGL2 batched Gaussian splat renderer for Solar Tide (ported from ascii-splats).

import { getSunConfig, sunDrop, type HeroVariant } from './field.ts'
import { createGalleryBuffer } from './gallery-buffer.ts'
import { letterCount, smoothAtlas, smoothEm, splatAtlas } from './glyphs.ts'
import { createPulseTarget, PICK_FRAG, PULSE_VERT } from './pulse.ts'
import { FULLSCREEN_VERT, PRINT_FRAG, SKY_FRAG, SPLAT_FRAG, SPLAT_VERT } from './shaders.ts'

export const MAX_PULSES = 6

export interface RenderState {
  yaw: number
  pitch: number
  dolly: number
  time: number
  opening: number
  radius: number
  typeMix: number
  pulses: Float32Array
  pulseVersions: Uint32Array
  variant: HeroVariant
}

export interface SolarTideRenderer {
  resize(): void
  upload(data: Float32Array): void
  draw(state: RenderState): void
  easeLoad?(): void
  dispose(): void
  readonly count: number
}

interface ProgramBundle {
  handle: WebGLProgram
  uniforms: Record<string, WebGLUniformLocation | null>
}

function createProgram(gl: WebGL2RenderingContext, vs: string, fs: string): ProgramBundle {
  let handle = gl.createProgram()
  if (!handle) throw new Error('Unable to create WebGL2 program')

  for (let [type, source] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ] as const) {
    let shader = gl.createShader(type)
    if (!shader) throw new Error('Unable to create WebGL2 shader')
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(handle, shader)
    gl.deleteShader(shader)
  }

  gl.linkProgram(handle)
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
    let attached = gl.getAttachedShaders(handle) ?? []
    let logs = attached.map((shader) => gl.getShaderInfoLog(shader))
    throw new Error([gl.getProgramInfoLog(handle), ...logs].join('\n'))
  }

  let uniforms: Record<string, WebGLUniformLocation | null> = {}
  let count = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number
  for (let i = 0; i < count; i++) {
    let info = gl.getActiveUniform(handle, i)
    if (info) uniforms[info.name] = gl.getUniformLocation(handle, info.name)
  }

  return { handle, uniforms }
}

function uploadFontTexture(
  gl: WebGL2RenderingContext,
  data: Uint8Array,
  size: number,
  smooth: boolean,
): WebGLTexture | null {
  let tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex)
  gl.texImage3D(
    gl.TEXTURE_2D_ARRAY,
    0,
    gl.R8,
    size,
    size,
    data.length / (size * size),
    0,
    gl.RED,
    gl.UNSIGNED_BYTE,
    data,
  )
  if (smooth) gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
  gl.texParameteri(
    gl.TEXTURE_2D_ARRAY,
    gl.TEXTURE_MIN_FILTER,
    smooth ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR,
  )
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return tex
}

export function createWebGLRenderer(gl: WebGL2RenderingContext): SolarTideRenderer {
  let fieldVs = SPLAT_VERT.replace('// @pulse', PULSE_VERT)
  let field = createProgram(gl, fieldVs, SPLAT_FRAG)
  let sky = createProgram(gl, FULLSCREEN_VERT, SKY_FRAG)
  let print = createProgram(gl, FULLSCREEN_VERT, PRINT_FRAG)
  let picker: ProgramBundle | null = null

  function getPickProgram(): ProgramBundle {
    if (!picker) {
      let pickVs = fieldVs.replace('#version 300 es', '#version 300 es\n#define PICK')
      picker = createProgram(gl, pickVs, PICK_FRAG)
    }
    return picker
  }

  let pulseTarget = createPulseTarget(gl, MAX_PULSES)
  let emptyHit = new Uint32Array(4)
  let lastPulseVersions = new Uint32Array(MAX_PULSES)
  let lastPulseAges = new Float32Array(MAX_PULSES).fill(Infinity)
  let lastPulseX = new Float32Array(MAX_PULSES).fill(Number.NaN)
  let lastPulseY = new Float32Array(MAX_PULSES).fill(Number.NaN)

  let target = gl.createFramebuffer()
  let image = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, image)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.bindFramebuffer(gl.FRAMEBUFFER, target)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0)

  let bitmapTex = uploadFontTexture(gl, splatAtlas(), 8, false)
  gl.activeTexture(gl.TEXTURE1)
  let smoothTex = uploadFontTexture(gl, smoothAtlas(), smoothEm, true)
  gl.activeTexture(gl.TEXTURE0)

  gl.useProgram(field.handle)
  gl.uniform1i(field.uniforms.lettering, 1)
  gl.uniform1i(field.uniforms.pulseHits, 5)

  let vao = gl.createVertexArray()
  gl.bindVertexArray(vao)
  let gallery = createGalleryBuffer(gl)
  gl.bindVertexArray(null)

  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  let total = 0
  let current: Float32Array | null = null
  let pixelBudget = Infinity
  let resolutionScale = 1

  function easeLoad() {
    if (gl.canvas.width * gl.canvas.height <= 1000000) return
    pixelBudget = Math.max(950000, gl.canvas.width * gl.canvas.height * 0.73)
    resize()
  }

  function resize() {
    let canvas = gl.canvas as HTMLCanvasElement
    let w = Math.max(1, canvas.clientWidth)
    let h = Math.max(1, canvas.clientHeight)
    let budget = Math.min(pixelBudget, 3800000)
    let dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(budget / (w * h)))
    resolutionScale = Math.max(1, dpr / Math.sqrt(1700000 / (w * h)))
    let nextW = Math.max(1, Math.round(w * dpr))
    let nextH = Math.max(1, Math.round(h * dpr))
    if (canvas.width === nextW && canvas.height === nextH && total) return
    canvas.width = nextW
    canvas.height = nextH
    gl.viewport(0, 0, nextW, nextH)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, image)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, nextW, nextH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  }

  function upload(data: Float32Array) {
    if (current === data) return
    current = data
    total = data.length / 16
    lastPulseVersions.fill(0)
    lastPulseAges.fill(Infinity)
    gallery.upload(data)
  }

  function draw({
    yaw,
    pitch,
    dolly,
    time,
    opening,
    radius,
    typeMix,
    pulses,
    pulseVersions,
    variant,
  }: RenderState) {
    let a = Math.cos(yaw)
    let b = Math.sin(yaw)
    let c = Math.cos(pitch)
    let d = Math.sin(pitch)
    let view = [a, -b * d, b * c, 0, c, d, -b, -a * d, a * c]
    let dist = (13 - dolly) * 0.74
    let eye = [-dist * b * c, -dist * d, dolly + dist * (1 - a * c)]
    let aspect = gl.canvas.width / Math.max(1, gl.canvas.height)
    let sun = getSunConfig(aspect, variant)
    let drop = sunDrop(opening, sun.y)
    let isLost = variant === 'lost' ? 1 : 0

    function use(p: ProgramBundle) {
      gl.useProgram(p.handle)
      let u = p.uniforms
      gl.uniform2f(u.screen, gl.canvas.width, gl.canvas.height)
      gl.uniformMatrix3fv(u.view, false, view)
      gl.uniform3fv(u.eye, eye)
      gl.uniform1f(u.focal, 1 + dolly * 0.043)
      return u
    }

    function drawField(pass: ProgramBundle, pickX?: number, pickY?: number) {
      gl.bindVertexArray(vao)
      let u = use(pass)
      gl.uniform3f(u.sun, sun.x, sun.y - drop, sun.z)
      gl.uniform1i(u.letterCount, letterCount)
      gl.uniform1i(u.isLost, isLost)
      if (pickX !== undefined && pickY !== undefined) {
        gl.uniform2f(u.pickPulse, pickX, pickY)
      } else {
        gl.uniform4fv(u['pulses[0]'] ?? u.pulses, pulses)
      }
      gl.uniform1f(u.time, time)
      gl.uniform1f(u.opening, opening)
      gl.uniform1f(u.sunDrop, drop)
      gl.uniform1f(u.radius, radius)
      gl.uniform1f(u.typeMix, typeMix)
      gallery.draw(u, total)
    }

    gl.disable(gl.BLEND)

    // Re-pick on the GPU only when a pulse slot newly starts, keeping each
    // click/hover anchored in 3D space across camera parallax and animation.
    let pickedAny = false
    for (let i = 0; i < MAX_PULSES; i++) {
      let base = i * 4
      let px = pulses[base]
      let py = pulses[base + 1]
      let age = pulses[base + 2]
      let version = pulseVersions[i]
      let needsPick =
        age >= 0 &&
        age < 2.4 &&
        (version !== lastPulseVersions[i] ||
          age < lastPulseAges[i] ||
          px !== lastPulseX[i] ||
          py !== lastPulseY[i])
      if (needsPick) {
        if (!pickedAny) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, pulseTarget.framebuffer)
          gl.enable(gl.SCISSOR_TEST)
          pickedAny = true
        }
        gl.viewport(i, 0, 1, 1)
        gl.scissor(i, 0, 1, 1)
        gl.clearBufferuiv(gl.COLOR, 0, emptyHit)
        drawField(getPickProgram(), px, py)
      }
      lastPulseVersions[i] = version
      lastPulseX[i] = px
      lastPulseY[i] = py
      lastPulseAges[i] = age >= 0 ? age : Infinity
    }
    if (pickedAny) {
      gl.disable(gl.SCISSOR_TEST)
      gl.viewport(0, 0, gl.canvas.width, gl.canvas.height)
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, target)
    gl.bindVertexArray(null)

    let bg = use(sky)
    gl.uniform3f(bg.sun, sun.x, sun.y - drop, sun.z)
    gl.uniform1i(bg.isLost, isLost)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.enable(gl.BLEND)
    drawField(field)

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.disable(gl.BLEND)
    gl.bindVertexArray(null)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, image)
    gl.generateMipmap(gl.TEXTURE_2D)

    let composite = use(print)
    gl.uniform1f(composite.mipBias, Math.log2(resolutionScale))
    gl.uniform1i(composite.isLost, isLost)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  function dispose() {
    gl.deleteProgram(field.handle)
    if (picker) gl.deleteProgram(picker.handle)
    gl.deleteProgram(sky.handle)
    gl.deleteProgram(print.handle)
    gl.deleteFramebuffer(target)
    gl.deleteTexture(image)
    gl.deleteTexture(bitmapTex)
    gl.deleteTexture(smoothTex)
    gallery.dispose()
    pulseTarget.dispose()
    gl.deleteVertexArray(vao)
  }

  return {
    resize,
    upload,
    draw,
    easeLoad,
    dispose,
    get count() {
      return total
    },
  }
}
