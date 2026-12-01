<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { hexToVec3, initMoodWebGL, type MoodUniformLocations } from '~/utils/mood_shader'

const props = withDefaults(
  defineProps<{
    colorA: string
    colorB: string
    colorC: string
    scale?: number
    seed?: number
    grain?: number
    speed?: number
    textureMode?: number
    animate?: boolean
  }>(),
  {
    scale: 2.4,
    seed: 3,
    grain: 0.06,
    speed: 0.03,
    textureMode: 0,
    animate: true,
  }
)

const canvasRef = ref<HTMLCanvasElement | null>(null)
const webglReady = ref(false)

defineExpose({
  getCanvas: () => {
    if (isMounted && !gl) {
      initWebGL()
    }
    if (!gl) {
      return null
    }
    renderNow()
    return canvasRef.value
  },
})

const fallbackStyle = computed(() => ({
  background: `radial-gradient(circle at 22% 24%, ${props.colorA}, transparent 60%), radial-gradient(circle at 78% 72%, ${props.colorB}, transparent 62%), linear-gradient(135deg, ${props.colorA}, ${props.colorC})`,
}))

let gl: WebGLRenderingContext | null = null
let program: WebGLProgram | null = null
let buffer: WebGLBuffer | null = null
let uniforms: MoodUniformLocations | null = null
let rafId = 0
let resizeObserver: ResizeObserver | null = null
let intersectionObserver: IntersectionObserver | null = null
let reducedMotionMedia: MediaQueryList | null = null
let cancelScheduledInit: (() => void) | null = null
let isIntersecting = true
let isMounted = false
let lastFrame = 0
let accumulatedTime = 0

const AMBIENT_FRAME_INTERVAL_MS = 33

const current = {
  colorA: hexToVec3(props.colorA),
  colorB: hexToVec3(props.colorB),
  colorC: hexToVec3(props.colorC),
  scale: props.scale,
  seed: props.seed,
  grain: props.grain,
  speed: props.speed,
  prevMode: props.textureMode,
  nextMode: props.textureMode,
  modeMix: 1.0,
}

const target = {
  colorA: hexToVec3(props.colorA),
  colorB: hexToVec3(props.colorB),
  colorC: hexToVec3(props.colorC),
  scale: props.scale,
  seed: props.seed,
  grain: props.grain,
  speed: props.speed,
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

function lerpVec3(cur: [number, number, number], tgt: [number, number, number], t: number) {
  cur[0] = lerp(cur[0], tgt[0], t)
  cur[1] = lerp(cur[1], tgt[1], t)
  cur[2] = lerp(cur[2], tgt[2], t)
}

function isTransitioning(): boolean {
  const eps = 0.002
  const diffVec = (a: [number, number, number], b: [number, number, number]) =>
    Math.abs(a[0] - b[0]) > eps || Math.abs(a[1] - b[1]) > eps || Math.abs(a[2] - b[2]) > eps

  return (
    current.modeMix < 1.0 ||
    diffVec(current.colorA, target.colorA) ||
    diffVec(current.colorB, target.colorB) ||
    diffVec(current.colorC, target.colorC) ||
    Math.abs(current.scale - target.scale) > eps ||
    Math.abs(current.seed - target.seed) > eps ||
    Math.abs(current.grain - target.grain) > eps
  )
}

function shouldKeepAnimating(): boolean {
  if (typeof document !== 'undefined' && document.hidden) return false
  if (!isIntersecting) return false
  if (isTransitioning()) return true
  return props.animate && !(reducedMotionMedia?.matches ?? false)
}

function cancelPendingInit() {
  if (!cancelScheduledInit) return
  cancelScheduledInit()
  cancelScheduledInit = null
}

function cancelFrame() {
  if (!rafId) return
  cancelAnimationFrame(rafId)
  rafId = 0
}

function scheduleDraw() {
  if (rafId || !gl) return
  if (typeof document !== 'undefined' && document.hidden) return
  if (!isIntersecting && !isTransitioning()) return
  lastFrame = performance.now()
  rafId = requestAnimationFrame(draw)
}

function renderNow() {
  if (!gl || !program || !uniforms || !canvasRef.value) return

  const m = current.modeMix
  const easedMix = m * m * (3 - 2 * m)

  gl.viewport(0, 0, canvasRef.value.width, canvasRef.value.height)
  gl.useProgram(program)
  gl.uniform2f(uniforms.resolution, canvasRef.value.width, canvasRef.value.height)
  gl.uniform1f(uniforms.time, accumulatedTime)
  gl.uniform3fv(uniforms.colorA, current.colorA)
  gl.uniform3fv(uniforms.colorB, current.colorB)
  gl.uniform3fv(uniforms.colorC, current.colorC)
  gl.uniform1f(uniforms.scale, current.scale)
  gl.uniform1f(uniforms.grain, current.grain)
  gl.uniform1f(uniforms.seed, current.seed)
  gl.uniform1f(uniforms.prevMode, current.prevMode)
  gl.uniform1f(uniforms.nextMode, current.nextMode)
  gl.uniform1f(uniforms.modeMix, easedMix)
  gl.drawArrays(gl.TRIANGLES, 0, 6)
}

function draw(now: number) {
  rafId = 0
  if (!gl || !program || !uniforms || !canvasRef.value) return

  const transitioning = isTransitioning()
  if (!transitioning && shouldKeepAnimating() && now - lastFrame < AMBIENT_FRAME_INTERVAL_MS) {
    rafId = requestAnimationFrame(draw)
    return
  }

  const dt = Math.min(Math.max((now - lastFrame) / 1000, 0), 0.05)
  lastFrame = now

  const reduced = reducedMotionMedia?.matches ?? false
  const blend = reduced ? 1 : 1 - Math.exp(-dt * 6.5)

  lerpVec3(current.colorA, target.colorA, blend)
  lerpVec3(current.colorB, target.colorB, blend)
  lerpVec3(current.colorC, target.colorC, blend)
  current.scale = lerp(current.scale, target.scale, blend)
  current.seed = lerp(current.seed, target.seed, blend)
  current.grain = lerp(current.grain, target.grain, blend)
  current.speed = lerp(current.speed, target.speed, blend)

  if (current.modeMix < 1.0) {
    current.modeMix = reduced ? 1.0 : Math.min(1.0, current.modeMix + dt * 2.1)
  }

  if (props.animate && !reduced) {
    accumulatedTime += dt * current.speed
  }

  renderNow()

  if (shouldKeepAnimating()) {
    rafId = requestAnimationFrame(draw)
  }
}

function initWebGL() {
  cancelPendingInit()
  if (!isMounted || gl) return

  const canvas = canvasRef.value
  if (!canvas) return

  const context = canvas.getContext('webgl', {
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: 'low-power',
  })
  if (!context) return

  const resources = initMoodWebGL(context)
  if (!resources) return

  gl = context
  program = resources.program
  buffer = resources.buffer
  uniforms = resources.uniforms

  reducedMotionMedia = window.matchMedia('(prefers-reduced-motion: reduce)')
  reducedMotionMedia.addEventListener('change', onReducedMotionChange)
  document.addEventListener('visibilitychange', onVisibilityChange)

  if (typeof IntersectionObserver !== 'undefined') {
    intersectionObserver = new IntersectionObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      isIntersecting = entry.isIntersecting
      if (!isIntersecting) {
        cancelFrame()
        return
      }
      if (shouldKeepAnimating()) {
        scheduleDraw()
      }
    })
    intersectionObserver.observe(canvas)
  }

  syncCanvasSize()
  renderNow()
  resizeObserver = new ResizeObserver(() => resizeCanvas())
  resizeObserver.observe(canvas)
  webglReady.value = true

  if (shouldKeepAnimating()) {
    scheduleDraw()
  }
}

function scheduleWebGLInit() {
  if (gl || cancelScheduledInit) return

  if (props.animate) {
    const frameId = requestAnimationFrame(initWebGL)
    cancelScheduledInit = () => cancelAnimationFrame(frameId)
    return
  }

  if (typeof window.requestIdleCallback === 'function') {
    const idleId = window.requestIdleCallback(initWebGL, { timeout: 250 })
    cancelScheduledInit = () => window.cancelIdleCallback(idleId)
    return
  }

  const timerId = window.setTimeout(initWebGL, 100)
  cancelScheduledInit = () => window.clearTimeout(timerId)
}

watch(
  () =>
    [
      props.colorA,
      props.colorB,
      props.colorC,
      props.scale,
      props.seed,
      props.grain,
      props.speed,
      props.animate,
    ] as const,
  ([colorA, colorB, colorC, scale, seed, grain, speed, animate]) => {
    target.colorA = hexToVec3(colorA)
    target.colorB = hexToVec3(colorB)
    target.colorC = hexToVec3(colorC)
    target.scale = scale
    target.seed = seed
    target.grain = grain
    target.speed = speed
    if (isMounted && !gl && animate) {
      initWebGL()
      return
    }
    scheduleDraw()
  }
)

watch(
  () => props.textureMode,
  (nextMode) => {
    if (nextMode === current.nextMode) return
    current.prevMode = current.modeMix > 0.5 ? current.nextMode : current.prevMode
    current.nextMode = nextMode
    current.modeMix = 0.0
    if (isMounted && !gl) {
      initWebGL()
      return
    }
    scheduleDraw()
  }
)

function syncCanvasSize(): boolean {
  const canvas = canvasRef.value
  if (!canvas || !gl) return false
  const rect = canvas.getBoundingClientRect()
  if (rect.width === 0 || rect.height === 0) return false
  const dpr = Math.min(window.devicePixelRatio || 1, 1)
  const w = Math.max(1, Math.round(rect.width * dpr))
  const h = Math.max(1, Math.round(rect.height * dpr))
  if (canvas.width === w && canvas.height === h) {
    return false
  }

  canvas.width = w
  canvas.height = h
  return true
}

function resizeCanvas() {
  if (!syncCanvasSize()) return
  renderNow()
  if (shouldKeepAnimating()) {
    scheduleDraw()
  }
}

function onVisibilityChange() {
  if (document.hidden) {
    cancelFrame()
    return
  }
  if (shouldKeepAnimating()) {
    scheduleDraw()
  }
}

function onReducedMotionChange() {
  if (reducedMotionMedia?.matches && !isTransitioning()) {
    cancelFrame()
    return
  }
  scheduleDraw()
}

onMounted(() => {
  isMounted = true
  scheduleWebGLInit()
})

onBeforeUnmount(() => {
  isMounted = false
  cancelPendingInit()
  cancelFrame()
  resizeObserver?.disconnect()
  intersectionObserver?.disconnect()
  reducedMotionMedia?.removeEventListener('change', onReducedMotionChange)
  document.removeEventListener('visibilitychange', onVisibilityChange)

  if (gl) {
    if (buffer) gl.deleteBuffer(buffer)
    if (program) gl.deleteProgram(program)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
  gl = null
  program = null
  buffer = null
  uniforms = null
})
</script>

<template>
  <div class="mood-field-canvas-wrap" :style="fallbackStyle" aria-hidden="true">
    <canvas ref="canvasRef" class="mood-field-canvas" :class="{ 'is-ready': webglReady }" />
  </div>
</template>

<style scoped>
.mood-field-canvas-wrap {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  pointer-events: none;
}

.mood-field-canvas {
  display: block;
  width: 100%;
  height: 100%;
  opacity: 0;
  transition: opacity 240ms ease;
}

.mood-field-canvas.is-ready {
  opacity: 1;
}
</style>
