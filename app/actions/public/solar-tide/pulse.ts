// 3D depth-anchored click/tap ripple picking ported from ascii-splats (MIT License).
//
// Replays the animated splats into a 1-pixel viewport per pulse slot in normal
// back-to-front order. Solid splat cores overwrite earlier background hits while
// faint Gaussian tails discard, keeping the hit purely on the GPU (RGBA32UI)
// with zero CPU readback and full WebGL2 compatibility even without float RT support.

export interface PulseTarget {
  framebuffer: WebGLFramebuffer
  texture: WebGLTexture
  dispose(): void
}

export function createPulseTarget(gl: WebGL2RenderingContext, maxPulses: number): PulseTarget {
  let framebuffer = gl.createFramebuffer()
  if (!framebuffer) throw new Error('Unable to create WebGL2 pulse framebuffer')

  let texture = gl.createTexture()
  if (!texture) throw new Error('Unable to create WebGL2 pulse texture')

  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
  gl.activeTexture(gl.TEXTURE5)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, maxPulses, 1)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
  gl.activeTexture(gl.TEXTURE0)

  function dispose() {
    gl.deleteFramebuffer(framebuffer)
    gl.deleteTexture(texture)
  }

  return { framebuffer, texture, dispose }
}

export const PICK_FRAG = `#version 300 es
precision highp float;
precision highp int;

uniform mat3 view;
uniform vec3 eye;
uniform vec2 pickPulse;
uniform float focal;

in vec2 local;
flat in float hitDepth, kind;
flat in vec4 tint;

out uvec4 hit;

void main() {
  float coverage = (1.096 * exp(-.52 * dot(local, local)) - .096) * tint.a;
  if (coverage < .16) discard;
  vec3 origin = eye + transpose(view) * vec3(pickPulse / focal, 1.) * hitDepth;
  hit = uvec4(floatBitsToUint(origin), packHalf2x16(vec2(focal / hitDepth, kind)));
}`

export const PULSE_VERT = `
#ifdef PICK
uniform vec2 pickPulse;
flat out float hitDepth;
#else
uniform highp usampler2D pulseHits;
float pulseRadius(int slot, vec3 point, vec2 nd, vec2 pulseXY, out vec2 offset) {
  highp uvec4 hit = texelFetch(pulseHits, ivec2(slot, 0), 0);
  vec2 info = unpackHalf2x16(hit.w);
  offset = nd * focal - pulseXY;
  if (info.x == 0.) return length(offset); // sky: preserve the original screen-space pulse
  vec3 origin = uintBitsToFloat(hit.xyz);
  vec3 fromEye = view * (origin - eye);
  offset = (nd - fromEye.xy / max(.28, fromEye.z)) * focal;
  float travel = distance(point, origin);
  // Freeze the click's world-to-screen scale. At equal depth the 3D and 2D
  // speeds agree, and camera parallax can't restart or accelerate the wave.
  return travel * info.x;
}
#endif`
