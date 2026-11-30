export const MOOD_VERTEX_SHADER = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`

// Unified photo-palette + mood-shader fragment shader (Direction B from poesiapics.pen):
// Modes match the 8 mood shaders in shaders/mood-*.glsl:
// 0 = Nostalgic (Cloud Wash — mood-field.glsl)
// 1 = Romantic  (Silk Bloom — mood-romantic.glsl)
// 2 = Erotic    (Liquid Velvet — mood-erotic.glsl)
// 3 = Sad       (Rain Veil — mood-sad.glsl)
// 4 = Tender    (Soft Halo — mood-tender.glsl)
// 5 = Restless  (Kinetic Ripples — mood-restless.glsl)
// 6 = Hopeful   (Dawn Sun-Shafts — mood-hopeful.glsl)
// 7 = Wry       (Offset Riso — mood-wry.glsl)
export const MOOD_FRAGMENT_SHADER = `
precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;
uniform vec3 u_colorA;
uniform vec3 u_colorB;
uniform vec3 u_colorC;
uniform float u_scale;
uniform float u_grain;
uniform float u_seed;
uniform float u_prevMode;
uniform float u_nextMode;
uniform float u_modeMix;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p, float lac, vec2 shift) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    v += amp * noise(p);
    p = p * lac + shift;
    amp *= 0.5;
  }
  return v;
}

float softHalo(vec2 p, vec2 center, float radius) {
  float d = length(p - center) / radius;
  return exp(-d * d * 1.9);
}

vec3 renderTexture(float mode, vec2 uv, float aspect, float t) {
  // 0: Nostalgic — Cloud Wash (mood-field.glsl)
  if (mode < 0.5) {
    vec2 p = vec2(uv.x * aspect, uv.y) * u_scale + u_seed;
    vec2 q = vec2(
      fbm(p + vec2(t, -t), 2.03, vec2(17.1, 9.3)),
      fbm(p + vec2(5.2, 1.3) - t, 2.03, vec2(17.1, 9.3))
    );
    float f = fbm(p + 2.2 * q, 2.03, vec2(17.1, 9.3));
    vec3 col = mix(u_colorA, u_colorB, smoothstep(0.25, 0.75, f));
    col = mix(col, u_colorC, smoothstep(0.35, 0.85, q.x) * 0.75);
    float g = hash(gl_FragCoord.xy + 3.7) - 0.5;
    return col + g * u_grain;
  }

  // 1: Romantic — Silk Bloom (mood-romantic.glsl)
  if (mode < 1.5) {
    vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
    float tr = t + u_seed * 0.17;
    vec2 c1 = vec2(0.18 * cos(tr * 0.9), 0.22 * sin(tr * 0.7));
    vec2 c2 = vec2(-0.22 * sin(tr * 0.6), -0.16 * cos(tr * 0.8));

    float b1 = exp(-dot(p - c1, p - c1) * (3.2 * u_scale));
    float b2 = exp(-dot(p - c2, p - c2) * (2.4 * u_scale));

    float n = noise(p * u_scale * 2.2 + vec2(tr, -tr * 0.6));
    float fold = 0.5 + 0.5 * sin((p.x * 2.6 + p.y * 3.8 + n * 2.4) * u_scale - tr);
    float ribbon = smoothstep(0.15, 0.88, fold);
    float caustic = pow(max(smoothstep(0.55, 1.0, fold), 0.0001), 2.2);

    vec3 col = mix(u_colorC, u_colorA, smoothstep(0.0, 0.9, b1 * 0.9 + ribbon * 0.48));
    col = mix(col, u_colorB, clamp(b2 * 0.75 + caustic * 0.42, 0.0, 1.0));

    float halation = exp(-dot(p, p) * 1.4) * 0.12;
    col += u_colorB * halation;

    float g = hash(gl_FragCoord.xy + 5.1) - 0.5;
    return col + g * u_grain;
  }

  // 2: Erotic — Liquid Velvet (mood-erotic.glsl)
  if (mode < 2.5) {
    vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5) * u_scale + u_seed * 0.25;
    float n1 = fbm(p + vec2(t * 0.7, -t * 0.5), 1.95, vec2(9.2, 5.4));
    float n2 = fbm(p * 1.15 + vec2(n1 * 2.1, -n1 * 1.7) - vec2(t * 0.4, t * 0.6), 1.95, vec2(9.2, 5.4));

    float fold = sin(p.x * 2.1 + p.y * 1.4 + n2 * 4.4);
    float velvet = smoothstep(-0.35, 0.92, fold);
    float sheen = pow(max(smoothstep(0.35, 0.98, 1.0 - abs(fold)), 0.0001), 2.4);

    vec2 vp = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
    float vignette = smoothstep(1.05, 0.12, length(vp));

    vec3 col = mix(u_colorC, u_colorA, velvet * (0.52 + 0.48 * vignette));
    col = mix(col, u_colorB, clamp(sheen * 0.72 * (0.4 + 0.6 * vignette), 0.0, 1.0));

    float g = hash(gl_FragCoord.xy + 6.4) - 0.5;
    return col + g * u_grain;
  }

  // 3: Sad — Rain Veil (mood-sad.glsl)
  if (mode < 3.5) {
    vec2 mistP = vec2(uv.x * aspect, uv.y) * u_scale * 0.7 + u_seed;
    float mist = fbm(mistP + vec2(0.0, t * 0.4), 2.02, vec2(11.3, 4.7));

    vec2 rainP1 = vec2(uv.x * aspect * 13.0 * (u_scale * 0.5), uv.y * 1.45 + t * 1.8) + u_seed;
    vec2 rainP2 = vec2(uv.x * aspect * 28.0 * (u_scale * 0.5), uv.y * 2.1 + t * 2.6) + u_seed * 1.7;
    float veil = fbm(rainP1, 2.02, vec2(11.3, 4.7));
    float streak = smoothstep(0.56, 0.88, noise(rainP2)) * smoothstep(0.2, 0.9, veil);

    float horizon = smoothstep(0.0, 1.0, uv.y * 0.85 + mist * 0.3);

    vec3 col = mix(u_colorC, u_colorA, smoothstep(0.18, 0.82, mist * 0.75 + horizon * 0.35));
    col = mix(col, u_colorB, clamp(veil * 0.42 + streak * 0.52, 0.0, 1.0));

    float g = hash(gl_FragCoord.xy + 2.9) - 0.5;
    return col + g * u_grain;
  }

  // 4: Tender — Soft Halo (mood-tender.glsl)
  if (mode < 4.5) {
    vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
    float tt = t + u_seed * 0.21;
    float invSqrtScale = 1.0 / sqrt(max(u_scale, 0.01));

    float h1 = softHalo(p, vec2(-0.18 + 0.06 * sin(tt), 0.24 + 0.05 * cos(tt * 0.8)), 0.52 * invSqrtScale);
    float h2 = softHalo(p, vec2(0.22 + 0.05 * cos(tt * 0.7), -0.18 + 0.06 * sin(tt * 0.9)), 0.58 * invSqrtScale);
    float h3 = softHalo(p, vec2(0.02 + 0.04 * sin(tt * 1.1), 0.04 - 0.04 * cos(tt * 0.6)), 0.42 * invSqrtScale);
    float h4 = softHalo(p, vec2(-0.26, -0.28 + 0.04 * sin(tt)), 0.46 * invSqrtScale);
    float h5 = softHalo(p, vec2(0.24, 0.28 - 0.04 * cos(tt)), 0.44 * invSqrtScale);

    float warm = clamp(h1 * 0.78 + h3 * 0.65 + h5 * 0.55, 0.0, 1.0);
    float airy = clamp(h2 * 0.82 + h4 * 0.6, 0.0, 1.0);

    vec3 col = mix(u_colorC, u_colorA, smoothstep(0.05, 0.92, warm * 0.85 + (1.0 - uv.y) * 0.22));
    col = mix(col, u_colorB, smoothstep(0.08, 0.95, airy * 0.82));

    float breath = 0.06 * (h3 + h1 * 0.5);
    col += vec3(breath);

    float g = hash(gl_FragCoord.xy + 1.7) - 0.5;
    return col + g * u_grain;
  }

  // 5: Restless — Kinetic Ripples (mood-restless.glsl)
  if (mode < 5.5) {
    vec2 p = vec2(uv.x * aspect, uv.y) * u_scale + u_seed;
    float w1 = fbm(p + vec2(t * 1.4, -t * 0.9), 2.05, vec2(19.3, 7.1));
    float w2 = fbm(p * 1.4 + vec2(-t, t * 1.2) + 2.0 * w1, 2.05, vec2(19.3, 7.1));

    float waveA = sin((p.x * 2.8 - p.y * 1.9 + w2 * 3.8) * 3.2 - t * 2.0);
    float waveB = sin((p.x * 1.6 + p.y * 3.1 + w1 * 3.2) * 2.4 + t * 1.5);
    float contour = smoothstep(-0.25, 0.75, waveA * 0.65 + waveB * 0.35);
    float ridge = smoothstep(0.68, 0.98, abs(waveA));

    vec3 col = mix(u_colorC, u_colorB, smoothstep(0.15, 0.85, w2));
    col = mix(col, u_colorA, clamp(contour * 0.55 + ridge * 0.38, 0.0, 1.0));

    float g = hash(gl_FragCoord.xy + 8.3) - 0.5;
    return col + g * u_grain;
  }

  // 6: Hopeful — Dawn Sun-Shafts (mood-hopeful.glsl)
  if (mode < 6.5) {
    vec2 origin = vec2(0.95 * aspect, 1.25);
    vec2 d = vec2(uv.x * aspect, uv.y) - origin;
    float angle = atan(d.y, d.x);
    float dist = length(d);

    float ray1 = fbm(vec2(angle * 4.5 * (u_scale * 0.5) + u_seed, dist * 0.55 - t * 0.4), 2.0, vec2(13.1, 6.7));
    float ray2 = noise(vec2(angle * 9.0 * (u_scale * 0.5) - t * 0.3 + u_seed, dist * 0.25));
    float shafts = smoothstep(0.26, 0.9, ray1 * 0.78 + ray2 * 0.28) * smoothstep(1.85, 0.15, dist);

    float mist = fbm(vec2(uv.x * aspect, uv.y) * 1.4 + vec2(u_seed, -t * 0.3), 2.0, vec2(13.1, 6.7));
    float skyLift = smoothstep(0.0, 1.0, uv.y * 0.72 + mist * 0.32);

    vec3 col = mix(u_colorC, u_colorB, smoothstep(0.08, 0.9, skyLift));
    col = mix(col, u_colorA, clamp(shafts * 0.56 + pow(max(skyLift, 0.0001), 1.8) * 0.24, 0.0, 1.0));
    col += u_colorA * pow(max(shafts, 0.0001), 2.4) * 0.12;

    float g = hash(gl_FragCoord.xy + 4.2) - 0.5;
    return col + g * u_grain;
  }

  // 7: Wry — Offset Riso (mood-wry.glsl)
  vec2 p = vec2(uv.x * aspect, uv.y);
  float ang = -0.18;
  mat2 rot = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
  vec2 rp = rot * (p - vec2(0.5 * aspect, 0.5));

  float stepY = rp.y * (1.8 * u_scale) + t * 0.35;
  float drift = fbm(rp * 2.0 + u_seed, 2.01, vec2(14.7, 8.3));
  float blind = smoothstep(-0.18, 0.35, sin((stepY + drift * 0.45) * 3.14159));

  float edgeSplit = smoothstep(-0.04, 0.16, rp.x + (drift - 0.5) * 0.55);
  float glassRefract = fbm(vec2(rp.x * 2.6 + edgeSplit * 0.8, rp.y * 1.4) * u_scale + u_seed, 2.01, vec2(14.7, 8.3));

  float micro = 0.5 + 0.5 * sin(gl_FragCoord.y * 0.7 + gl_FragCoord.x * 0.15);
  float paper = (micro - 0.5) * 0.035;

  vec3 col = mix(u_colorC, u_colorB, smoothstep(0.15, 0.85, glassRefract * 0.72 + (1.0 - blind) * 0.35));
  col = mix(col, u_colorA, clamp(blind * (0.42 + 0.48 * edgeSplit) + (1.0 - edgeSplit) * glassRefract * 0.28, 0.0, 1.0));
  col += paper;

  float g = hash(gl_FragCoord.xy + 9.1) - 0.5;
  return col + g * u_grain;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  float t = u_time;

  vec3 col;
  if (u_modeMix >= 0.999 || abs(u_prevMode - u_nextMode) < 0.01) {
    col = renderTexture(u_nextMode, uv, aspect, t);
  } else {
    vec3 a = renderTexture(u_prevMode, uv, aspect, t);
    vec3 b = renderTexture(u_nextMode, uv, aspect, t);
    col = mix(a, b, u_modeMix);
  }

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`

export function hexToVec3(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  const value = Number.parseInt(clean, 16)
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255]
}

export function createMoodProgram(gl: WebGLRenderingContext): WebGLProgram | null {
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader)
      return null
    }
    return shader
  }

  const vs = compile(gl.VERTEX_SHADER, MOOD_VERTEX_SHADER)
  const fs = compile(gl.FRAGMENT_SHADER, MOOD_FRAGMENT_SHADER)
  if (!vs || !fs) return null

  const program = gl.createProgram()
  if (!program) return null
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)

  gl.deleteShader(vs)
  gl.deleteShader(fs)

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return null
  }
  return program
}

export interface MoodUniformLocations {
  resolution: WebGLUniformLocation | null
  time: WebGLUniformLocation | null
  colorA: WebGLUniformLocation | null
  colorB: WebGLUniformLocation | null
  colorC: WebGLUniformLocation | null
  scale: WebGLUniformLocation | null
  grain: WebGLUniformLocation | null
  seed: WebGLUniformLocation | null
  prevMode: WebGLUniformLocation | null
  nextMode: WebGLUniformLocation | null
  modeMix: WebGLUniformLocation | null
}

export interface MoodWebGLResources {
  program: WebGLProgram
  buffer: WebGLBuffer | null
  uniforms: MoodUniformLocations
}

export function initMoodWebGL(gl: WebGLRenderingContext): MoodWebGLResources | null {
  const program = createMoodProgram(gl)
  if (!program) return null

  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  )

  const posLoc = gl.getAttribLocation(program, 'a_position')
  gl.enableVertexAttribArray(posLoc)
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)

  return {
    program,
    buffer,
    uniforms: {
      resolution: gl.getUniformLocation(program, 'u_resolution'),
      time: gl.getUniformLocation(program, 'u_time'),
      colorA: gl.getUniformLocation(program, 'u_colorA'),
      colorB: gl.getUniformLocation(program, 'u_colorB'),
      colorC: gl.getUniformLocation(program, 'u_colorC'),
      scale: gl.getUniformLocation(program, 'u_scale'),
      grain: gl.getUniformLocation(program, 'u_grain'),
      seed: gl.getUniformLocation(program, 'u_seed'),
      prevMode: gl.getUniformLocation(program, 'u_prevMode'),
      nextMode: gl.getUniformLocation(program, 'u_nextMode'),
      modeMix: gl.getUniformLocation(program, 'u_modeMix'),
    },
  }
}

interface SwatchRenderer extends MoodWebGLResources {
  canvas: HTMLCanvasElement
  gl: WebGLRenderingContext
}

let sharedSwatchRenderer: SwatchRenderer | null = null
const swatchCache = new Map<string, string>()

function getSwatchRenderer(): SwatchRenderer | null {
  if (typeof document === 'undefined') return null
  if (sharedSwatchRenderer) return sharedSwatchRenderer

  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const gl = canvas.getContext('webgl', {
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: true,
  })
  if (!gl) return null

  const resources = initMoodWebGL(gl)
  if (!resources) return null

  sharedSwatchRenderer = { canvas, gl, ...resources }
  return sharedSwatchRenderer
}

export function renderMoodSwatchDataUrl(params: {
  colorA: string
  colorB: string
  colorC: string
  scale: number
  seed: number
  grain?: number
  textureMode?: number
}): string | null {
  const mode = params.textureMode ?? 0
  const key = `${params.colorA}|${params.colorB}|${params.colorC}|${params.scale}|${params.seed}|${params.grain ?? 0.06}|${mode}`
  const cached = swatchCache.get(key)
  if (cached) return cached

  const renderer = getSwatchRenderer()
  if (!renderer) return null

  const { gl, canvas, program, uniforms } = renderer
  gl.viewport(0, 0, canvas.width, canvas.height)
  gl.useProgram(program)
  gl.uniform2f(uniforms.resolution, canvas.width, canvas.height)
  gl.uniform1f(uniforms.time, 0)
  gl.uniform3fv(uniforms.colorA, hexToVec3(params.colorA))
  gl.uniform3fv(uniforms.colorB, hexToVec3(params.colorB))
  gl.uniform3fv(uniforms.colorC, hexToVec3(params.colorC))
  gl.uniform1f(uniforms.scale, params.scale)
  gl.uniform1f(uniforms.grain, params.grain ?? 0.06)
  gl.uniform1f(uniforms.seed, params.seed)
  gl.uniform1f(uniforms.prevMode, mode)
  gl.uniform1f(uniforms.nextMode, mode)
  gl.uniform1f(uniforms.modeMix, 1.0)
  gl.drawArrays(gl.TRIANGLES, 0, 6)

  const url = canvas.toDataURL('image/png')
  if (swatchCache.size >= 128) {
    const oldestKey = swatchCache.keys().next().value
    if (oldestKey) swatchCache.delete(oldestKey)
  }
  swatchCache.set(key, url)
  return url
}
