// WebGL2 GLSL shaders adapted from ascii-splats (MIT License)
// Ported with batched RGBA32F quad fetching, 3D depth-anchored click ripples,
// enhanced solar crest reflections, and portfolio Solar Tide variants + seabirds.

export const FULLSCREEN_VERT = `#version 300 es
void main() {
  gl_Position = vec4(float(gl_VertexID % 2) * 4. - 1., float(gl_VertexID / 2) * 4. - 1., 0., 1.);
}`

export const SPLAT_VERT = `#version 300 es
precision highp float;

uniform highp sampler2D worldRecords;
uniform int total;

uniform mat3 view;
uniform vec3 eye;
uniform vec3 sun;
uniform vec2 screen;
uniform float time, focal, radius, opening, sunDrop;
uniform int letterCount, isLost;
uniform vec4 pulses[6];

out vec2 local;
flat out float stretch, texelScale;
flat out vec2 letterLOD;
flat out vec4 tint;
flat out float blur, kind;
flat out int glyph;

const float PI = 3.14159265;
// @pulse

void main() {
  int col = gl_VertexID / 4;
  int id = gl_InstanceID * 512 + col;
  if (id >= total) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }

  ivec2 base = ivec2((id % 512) * 4, id / 512);
  vec4 mean = texelFetch(worldRecords, base, 0);
  vec4 axis = texelFetchOffset(worldRecords, base, 0, ivec2(1, 0));
  vec4 albedo = texelFetchOffset(worldRecords, base, 0, ivec2(2, 0));
  vec4 params = texelFetchOffset(worldRecords, base, 0, ivec2(3, 0));

  vec3 point = mean.xyz;
  kind = mean.w;
  float t = params.x, layer = params.y, seed = params.z;
  float phase = point.x / point.z * 8. + layer * 2.3 + t * 5.;
  float speedMul = isLost == 1 ? 1.18 : 1.0;
  float wave = sin(phase + time * .55 * speedMul) + .46 * sin(phase * 2.27 - time * .38 * speedMul);
  float shimmer = sin(seed * 76.5 + time + phase);
  vec3 tangent = axis.xyz;
  float reveal = 1.;

  if (opening < 1.) {
    if (kind == 1.) {
      point.y -= sunDrop;
    } else if (kind == 0. || kind == 2.) {
      point.y -= point.z * .064 * (1. - smoothstep(.05 * layer, .69 + .05 * layer, opening));
    }
  }

  if (kind == 0. || kind == 2.) {
    float chop = isLost == 1 ? 1.25 : 1.0;
    point.y += point.z * chop * (.015 * wave + .009 * cos(time * .35 + layer * 2. + t * 7.));
    point.x += point.z * .021 * sin(time * .36 + layer + t * 4. + phase * .26);
    tangent.y += .12 * cos(phase + time * .55) + .12 * cos(phase * 2.27 - time * .38);
  }
  if (kind == 2. || kind == 3.) {
    point.xy += point.z * vec2(.012 * cos(phase + time * .32 + seed * 13.), .013 * sin(phase + time * .42 + seed * 23.));
  }

  float birdRim = 0.;
  if (kind == 4.) {
    // Occasional distant flock of 4 tiny seabirds gliding & flapping past the sun
    float period = 24.;
    float flightDur = 11.;
    float clock = time + 20.5;
    float cycle = floor(clock / period);
    float elapsed = mod(clock, period);
    if (elapsed > flightDur || opening < .55) {
      gl_Position = vec4(2., 2., 2., 1.);
      return;
    }

    float birdId = floor(layer / 4.);
    float wingSide = mod(layer, 4.) - 1.; // -1 far wing, 0 body, +1 near wing
    float baseZ = 47.5 + (birdId - 1.5) * .22;

    float progress = elapsed / flightDur;
    float h1 = fract(sin(cycle * 127.1 + 3.1) * 43758.5453);
    float h2 = fract(sin(cycle * 311.7 + 7.7) * 43758.5453);
    float dir = h1 > .38 ? 1. : -1.;

    // Loose natural coastal flock offsets (leader in front, wingmen trailing behind)
    vec3 flockOff = vec3(0.);
    float birdScale = .48;
    if (birdId > .5 && birdId < 1.5) {
      flockOff = vec3(-2.4, .95, .35);
      birdScale = .43;
    } else if (birdId >= 1.5 && birdId < 2.5) {
      flockOff = vec3(-3.9, -.65, -.25);
      birdScale = .4;
    } else if (birdId >= 2.5) {
      flockOff = vec3(-5.8, .42, .65);
      birdScale = .36;
    }

    // Independent flap-and-glide cadence per bird so they don't flap in robotic unison
    float glideWave = sin(progress * 6.8 + h1 * 5. + birdId * 1.9) * .5 + .5;
    float flapAmp = smoothstep(.2, .6, glideWave);
    float baseBeat = time * (4.7 + birdId * .28) + birdId * 2.1;
    float flap = sin(baseBeat - t * 1.1) * flapAmp;

    // Shared torso bob keeps wings seamlessly attached to the body at t = 0
    float torsoBob = -.06 * sin(baseBeat + .45) * flapAmp;
    vec3 localPt = vec3(point.x, point.y + torsoBob, (point.z - baseZ) / .08);

    if (wingSide != 0.) {
      // Multiply by t so wing root (t = 0) stays locked to the body shoulder
      float wingLift = t * (flap * (.35 + 1.25 * t) + (1. - flapAmp) * (.22 * sin(t * PI * .85) - .14 * t));
      localPt.y += wingLift;
      localPt.z *= 1. - .16 * abs(flap) * t;
      tangent = normalize(vec3(dir * (.65 - .35 * t), wingLift * .65 + .22 * wingSide, 0.));
    } else {
      tangent = vec3(dir, .08 * cos(progress * PI), 0.);
    }

    // 3/4 oblique soaring tilt so both swept wings read gracefully in the distance
    float bank = .54 + .08 * sin(progress * PI * 2. + birdId * 1.3);
    float cb = cos(bank), sb = sin(bank);
    vec3 tilted = vec3(
      localPt.x * dir,
      localPt.y * cb + localPt.z * sb,
      localPt.z * cb - localPt.y * sb
    );
    float yawTilt = .3 * dir;
    float cy = cos(yawTilt), sy = sin(yawTilt);
    vec3 oriented = vec3(
      tilted.x * cy - tilted.z * sy,
      tilted.y,
      tilted.x * sy + tilted.z * cy
    );

    // Sweeping arc far across the horizon behind the waves and in front of the sun
    float halfSpan = .56 * (screen.x / screen.y) * 47.5;
    float sunXAtBird = sun.x * (47.5 / 51.);
    float sunYAtBird = sun.y * (47.5 / 51.);
    float birdX = sunXAtBird + mix(-halfSpan, halfSpan, progress) * dir + flockOff.x * dir;
    float baseAlt = sunYAtBird - .35 + (h2 - .45) * 2.1 + flockOff.y;
    float arcY = sin(progress * PI) * 1.35 + sin(time * .8 + birdId * 2.3) * .22;
    float birdZ = baseZ + flockOff.z;

    point = vec3(birdX, baseAlt + arcY, birdZ) + oriented * birdScale;
    reveal = smoothstep(0., .1, progress) * (1. - smoothstep(.9, 1., progress)) * smoothstep(.55, 1., opening);

    // How close this bird is to crossing in front of the glowing solar disc
    vec2 toSun = point.xy / point.z - sun.xy / sun.z;
    birdRim = exp(-30. * dot(toSun, toSun));
  }

  vec3 c = view * (point - eye);
  if (c.z < .28) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }

  float f = screen.y * focal / c.z;
  vec2 nd = c.xy / c.z;

  float ring = 0.;
#ifndef PICK
  vec2 pulseShift = vec2(0.);
  for (int i = 0; i < 6; i++) {
    vec4 p = pulses[i];
    if (p.z >= 0. && p.z < 2.4) {
      float strength = clamp(p.w, 0., 1.);
      float spread = mix(.24, .52, strength);
      float tighten = mix(28., 17., strength);
      float decay = mix(3.6, 1.48, strength);
      vec2 offset;
      float r = pulseRadius(i, point, nd, p.xy, offset);
      float w = (r - p.z * spread) * tighten;
      float waveRing = exp(-w * w - p.z * decay) * smoothstep(0., .12, p.z) * strength;
      ring += waveRing;
      pulseShift += waveRing * (offset / max(.01, length(offset)) * .054 + vec2(seed - .5, seed * .8) * .115) / focal;
    }
  }
  nd += pulseShift;
#endif

  // Tightly bound projected splat before covariance projection to cull offscreen splats early.
  float birdRadiusMul = kind == 4. ? .62 : 1.;
  float sigma = axis.w * radius * birdRadiusMul * f;
  float coc = .42 + max(0., (.24 / c.z - .069) * screen.y * .037);
  vec2 bound = 2.68 * (sigma * params.w * (1. + abs(nd)) + coc);
#ifdef PICK
  if (any(greaterThan(abs(nd * focal - pickPulse) * screen.y, bound + 1.))) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }
#else
  if (any(greaterThan(abs(nd) * (screen.y * focal), screen * .5 + bound))) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }
#endif

  vec3 tv = view * normalize(tangent);
  vec2 ju = tv.xy - nd * tv.z;
  float k = params.w * params.w - 1.;
  float a = 1. + nd.x * nd.x + k * ju.x * ju.x;
  float b = nd.x * nd.y + k * ju.x * ju.y;
  float d = 1. + nd.y * nd.y + k * ju.y * ju.y;
  float mid = .5 * (a + d);
  float diff = length(vec2(.5 * (a - d), b));
  vec2 variances = vec2(mid + diff, mid - diff) * sigma * sigma;
  vec2 major = normalize(vec2(diff + .5 * (a - d) + 1e-6, b));
  vec2 minor = vec2(-major.y, major.x);
  vec2 radii = sqrt(variances + coc * coc);

  blur = clamp((coc - .43) * .21 + 1. - smoothstep(.55, 1.63, radii.y), 0., 1.);
  if (kind == 4.) blur = 0.;
  stretch = radii.x / radii.y;
  texelScale = clamp(radii.y * .245, 1., 5.5);
  // Activate smooth 64x64 Bezier vector lettering directly by glyph size (even at default zoom)
  letterLOD = vec2(smoothstep(2., 4.8, radii.y), max(0., log2(24. / radii.y)));
  local = (vec2(gl_VertexID % 2, (gl_VertexID % 4) / 2) * 2. - 1.) * 1.89;
  vec2 pos = nd * screen.y * focal + mat2(major, minor) * (radii * local);
#ifdef PICK
  hitDepth = c.z;
  gl_Position = vec4(2. * (pos - pickPulse * screen.y), 0., 1.);
#else
  gl_Position = vec4(2. * pos / screen, 0., 1.);
#endif

  glyph = int(fract(seed * 354.3) * float(letterCount));
  if (seed < .15) {
    float facing = atan(major.y, major.x);
    int bin = int(mod(floor(facing * 8. / PI + .5), 8.));
    int weight = albedo.b * 1.28 + seed * .4 >= 1.06 ? 1 : 0;
    glyph = letterCount + 8 * weight + bin;
  }

  if (kind == 4.) {
    // Pure wing-aligned Living ASCII directional strokes so distant birds stay
    // razor-clean and graceful while matching the typographic stroke language.
    float facing = atan(major.y, major.x);
    int bin = int(mod(floor(facing * 8. / PI + .5), 8.));
    glyph = letterCount + 8 + bin;
  }

  float energy = sqrt(variances.x * variances.y) / (radii.x * radii.y);
  tint = albedo;
  vec3 pulseTint = isLost == 1 ? vec3(.68, .44, .96) : vec3(.98, .42, .68);
  tint.rgb += min(ring, 1.6) * pulseTint;
  tint.a *= reveal * energy * smoothstep(.28, 1.6, c.z);

  if (kind == 0.) {
    tint.rgb *= 1. + .08 * wave + .06 * shimmer;
    vec2 skyPos = point.xy / point.z - sun.xy / sun.z;
    float haze = exp(-5.2 * length(skyPos)) * smoothstep(3., 26., point.z);
    tint.rgb += (isLost == 1 ? vec3(.52, .32, .82) : vec3(1., .36, .52)) * haze;
    // Traveling solar/lunar reflection across the wave crests (from ascii-splats)
    float crestGlint = pow(.5 + .5 * cos(phase * 2.2 - time * 1.17 * speedMul + layer), 8.);
    float sunPath = skyPos.x + .08 * sin(time * .65 + layer + 9. * t);
    vec3 glintCol = isLost == 1 ? vec3(.48, .36, .76) : vec3(.78, .38, .32);
    tint.rgb += glintCol * exp(-16. * sunPath * sunPath - 8. * t) * crestGlint * smoothstep(0., 1.7, time);
  }
  if (kind == 2. || kind == 3.) {
    tint.a *= .75 + .25 * shimmer;
  }
  if (kind == 4.) {
    // Soft twilight-lit ASCII in open sky; deepens into a dramatic dark-plum silhouette
    // with warm rose-gold wingtip rim as it crosses in front of the solar disc.
    vec3 silhouette = isLost == 1 ? vec3(.04, .03, .09) : vec3(.06, .025, .07);
    vec3 rimColor = isLost == 1 ? vec3(.72, .58, 1.) : vec3(1., .64, .54);
    tint.rgb = mix(tint.rgb, silhouette, birdRim * .88);
    tint.rgb += rimColor * birdRim * .32 * t * t;
  }
}`

export const SPLAT_FRAG = `#version 300 es
precision highp float;
precision highp int;

uniform highp sampler2DArray atlas, lettering;
uniform float typeMix;

in vec2 local;
flat in vec2 letterLOD;
flat in vec4 tint;
flat in float blur, kind, stretch, texelScale;
flat in int glyph;

out vec4 outColor;

void main() {
  float r2 = dot(local, local);
  float gaussian = max(0., 1.096 * exp(-.52 * r2) - .096);
  vec2 uv = local * vec2(.424 * stretch, .419) + .5;

  float ink = 0.;
  if (letterLOD.x < 1.) {
    vec2 offset = fract(uv * 8.) - .5;
    vec2 pixel = uv + (clamp(offset * texelScale, -.5, .5) - offset) * .125;
    ink = smoothstep(.22, .71, textureLod(atlas, vec3(pixel, float(glyph)), 0.).r);
  }
  if (letterLOD.x > 0.) {
    float coverage = textureLod(lettering, vec3(uv, float(glyph)), letterLOD.y).r;
    ink = mix(ink, coverage, letterLOD.x);
  }

  float detail = typeMix * (1. - blur);
  float alpha = mix(gaussian, gaussian * .52 + ink * sqrt(gaussian), detail);
  vec3 rgb = tint.rgb * (1. + detail * (ink * 1.75 - .24));

  if (kind == 1.) {
    rgb = tint.rgb * (.91 + ink * detail * .63);
    alpha = gaussian * (.55 + .5 * ink * detail);
  }
  if (kind == 2. || kind == 3.) {
    rgb *= 1.4;
    alpha = mix(gaussian, ink * .85 + .15 * gaussian, detail);
  }
  if (kind == 4.) {
    // Crisp directional-stroke silhouette with subtle Gaussian continuity along the wing curve
    alpha = clamp(ink * detail * 1.15 + gaussian * .42, 0., 1.);
    rgb = tint.rgb * (.82 + detail * ink * .45);
  }

  outColor = vec4(rgb, clamp(alpha * tint.a, 0., 1.));
}`

export const SKY_FRAG = `#version 300 es
precision highp float;

uniform vec2 screen;
uniform vec3 sun, eye;
uniform mat3 view;
uniform float focal;
uniform int isLost;

out vec4 outColor;

void main() {
  vec2 uv = gl_FragCoord.xy / screen;
  vec2 p = (gl_FragCoord.xy - .5 * screen) / screen.y;
  vec3 v = view * (sun - eye);
  vec2 q = (p - v.xy * focal / v.z) / focal;
  float radius = length(q);
  float haze = exp(-3.4 * abs(q.y + .14));

  vec3 col;
  if (isLost == 1) {
    // Deep nocturnal indigo-plum abyss with lavender-rose lunar glow
    col = vec3(.014, .012, .034) + vec3(.14, .07, .24) * haze;
    col += vec3(.22, .11, .34) * exp(-3.4 * radius);
    col += vec3(.62, .44, .88) * exp(-12.5 * max(0., radius - .1));
  } else {
    // Obsidian-plum twilight rising into rose-magenta haze & warm peach-pink solar corona
    col = vec3(.016, .01, .026) + vec3(.2, .068, .17) * haze;
    col += vec3(.34, .095, .18) * exp(-3.5 * radius);
    col += vec3(.94, .34, .42) * exp(-12.5 * max(0., radius - .112));
    col += vec3(.24, .095, .12) * exp(-2.8 * abs(q.x) - 14. * abs(q.y + .125));
  }

  col *= mix(.22, 1., smoothstep(.08, .52, uv.y));
  col *= 1. - .34 * dot(uv - .5, uv - .5);
  float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
  outColor = vec4(col + (grain - .5) * .022, 0.);
}`

export const PRINT_FRAG = `#version 300 es
precision highp float;

uniform sampler2D image;
uniform vec2 screen;
uniform float mipBias;
uniform int isLost;

out vec4 outColor;

void main() {
  vec2 uv = gl_FragCoord.xy / screen;
  vec4 pixel = textureLod(image, uv, 0.);
  vec4 close = textureLod(image, uv, 2.1 + mipBias);
  vec4 bloom = textureLod(image, uv, 4.4 + mipBias);
  vec4 mist = textureLod(image, uv, 6.3 + mipBias);

  vec3 c = pixel.rgb;
  vec3 halo = close.rgb * close.rgb * .26 + bloom.rgb * bloom.rgb * .34 + mist.rgb * mist.rgb * .28;
  c += halo * (1. - c);

  float vignette = 1. - .46 * dot(uv - .5, uv - .5);
  vignette *= mix(.42, 1., smoothstep(0., .2, uv.y));

  // Gently soften the shader behind the hero copy without hard mask seams:
  // left-side fade on wide screens, bottom-up fade on portrait/mobile screens.
  if (isLost == 0) {
    if (screen.x > screen.y * 1.05) {
      float leftReadability = mix(.38, 1., smoothstep(.02, .48, uv.x));
      vignette *= leftReadability;
    } else {
      float bottomReadability = mix(.28, 1., smoothstep(.1, .6, uv.y));
      vignette *= bottomReadability;
    }
  }

  outColor = vec4(c * vignette, 1.);
}`
