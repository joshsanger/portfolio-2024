// WebGL2 instanced Gaussian splat renderer for Solar Tide (adapted from living-ascii).

import { getSunConfig, sunDrop, type HeroVariant } from './field.ts'
import { letterCount, smoothAtlas, smoothEm, splatAtlas } from './glyphs.ts'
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
  let field = createProgram(gl, SPLAT_VERT, SPLAT_FRAG)
  let sky = createProgram(gl, FULLSCREEN_VERT, SKY_FRAG)
  let print = createProgram(gl, FULLSCREEN_VERT, PRINT_FRAG)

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

  let vao = gl.createVertexArray()
  gl.bindVertexArray(vao)
  let buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  for (let i = 0; i < 4; i++) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, i * 16)
    gl.vertexAttribDivisor(i, 1)
  }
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
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, nextW, nextH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  }

  function upload(data: Float32Array) {
    if (current === data) return
    current = data
    total = data.length / 16
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  }

  function draw({ yaw, pitch, dolly, time, opening, radius, typeMix, pulses, variant }: RenderState) {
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

    gl.bindFramebuffer(gl.FRAMEBUFFER, target)
    gl.disable(gl.BLEND)
    gl.bindVertexArray(null)

    let bg = use(sky)
    gl.uniform3f(bg.sun, sun.x, sun.y - drop, sun.z)
    gl.uniform1i(bg.isLost, isLost)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.enable(gl.BLEND)
    gl.bindVertexArray(vao)
    let u = use(field)
    gl.uniform3f(u.sun, sun.x, sun.y - drop, sun.z)
    gl.uniform1i(u.letterCount, letterCount)
    gl.uniform1i(u.isLost, isLost)
    gl.uniform4fv(u['pulses[0]'] ?? u.pulses, pulses)
    gl.uniform1f(u.time, time)
    gl.uniform1f(u.opening, opening)
    gl.uniform1f(u.sunDrop, drop)
    gl.uniform1f(u.radius, radius)
    gl.uniform1f(u.typeMix, typeMix)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, total)

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.disable(gl.BLEND)
    gl.bindVertexArray(null)
    gl.generateMipmap(gl.TEXTURE_2D)

    let composite = use(print)
    gl.uniform1f(composite.mipBias, Math.log2(resolutionScale))
    gl.uniform1i(composite.isLost, isLost)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  function dispose() {
    gl.deleteProgram(field.handle)
    gl.deleteProgram(sky.handle)
    gl.deleteProgram(print.handle)
    gl.deleteFramebuffer(target)
    gl.deleteTexture(image)
    gl.deleteTexture(bitmapTex)
    gl.deleteTexture(smoothTex)
    gl.deleteBuffer(buffer)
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
