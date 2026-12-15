// Batched WebGL2 quad buffer ported from ascii-splats (MIT License).
// Packs 512 splat records per RGBA32F texture row and draws one instanced
// batch per row instead of one instance per splat.

export const GALLERY_BATCH = 512

export interface GalleryBuffer {
  upload(data: Float32Array): void
  draw(uniforms: Record<string, WebGLUniformLocation | null>, count: number): void
  dispose(): void
}

export function createGalleryBuffer(gl: WebGL2RenderingContext): GalleryBuffer {
  let corners = new Uint16Array(GALLERY_BATCH * 6)
  for (let i = 0; i < GALLERY_BATCH; i++) {
    let v = i * 4
    corners.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i * 6)
  }

  let indexBuffer = gl.createBuffer()
  if (!indexBuffer) throw new Error('Unable to create WebGL2 index buffer')
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, corners, gl.STATIC_DRAW)

  let recordsTexture = gl.createTexture()
  if (!recordsTexture) throw new Error('Unable to create WebGL2 records texture')
  gl.activeTexture(gl.TEXTURE2)
  gl.bindTexture(gl.TEXTURE_2D, recordsTexture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.activeTexture(gl.TEXTURE0)

  let width = GALLERY_BATCH * 4
  let stride = GALLERY_BATCH * 16
  let capacity = 0

  function upload(data: Float32Array) {
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, recordsTexture)
    let rows = Math.ceil(data.length / stride)
    if (rows > capacity) {
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA32F,
        width,
        Math.max(1, rows),
        0,
        gl.RGBA,
        gl.FLOAT,
        null,
      )
      capacity = Math.max(1, rows)
    }
    let full = Math.floor(data.length / stride)
    if (full > 0) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, full, gl.RGBA, gl.FLOAT, data)
    }
    if (rows > full) {
      let remainder = ((data.length % stride) * width) / stride
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        full,
        remainder,
        1,
        gl.RGBA,
        gl.FLOAT,
        data,
        full * stride,
      )
    }
    gl.activeTexture(gl.TEXTURE0)
  }

  function draw(uniforms: Record<string, WebGLUniformLocation | null>, count: number) {
    if (count <= 0) return
    gl.uniform1i(uniforms.worldRecords, 2)
    gl.uniform1i(uniforms.total, count)
    gl.drawElementsInstanced(
      gl.TRIANGLES,
      GALLERY_BATCH * 6,
      gl.UNSIGNED_SHORT,
      0,
      Math.ceil(count / GALLERY_BATCH),
    )
  }

  function dispose() {
    gl.deleteBuffer(indexBuffer)
    gl.deleteTexture(recordsTexture)
  }

  return { upload, draw, dispose }
}
