import { clientEntry, ref, type Handle } from 'remix/component'

import { createSolarTideField, type HeroVariant } from './solar-tide/field.ts'
import {
  createWebGLRenderer,
  MAX_PULSES,
  type RenderState,
  type SolarTideRenderer,
} from './solar-tide/renderer.ts'
import { createSoftwareRenderer } from './solar-tide/software.ts'

export interface SolarTideHeroProps {
  variant?: HeroVariant
  workerHref?: string
}

const OPENING_SECONDS = 1.3

export const SolarTideHero = clientEntry(
  import.meta.url,
  function SolarTideHero(handle: Handle<SolarTideHeroProps>) {
    return () => {
      let variant: HeroVariant = handle.props.variant ?? 'home'
      let workerHref = handle.props.workerHref

      return (
        <canvas
          aria-hidden="true"
          className="solar-tide-canvas"
          mix={ref((canvas, signal) => {
            if (!(canvas instanceof HTMLCanvasElement)) return

            let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
            let targetCamera = { yaw: 0, pitch: 0, dolly: 0 }
            let pulses = new Float32Array(MAX_PULSES * 4)
            for (let i = 0; i < MAX_PULSES; i++) pulses[i * 4 + 2] = 3

            let state: RenderState = {
              yaw: 0,
              pitch: 0,
              dolly: 0,
              time: 0,
              opening: reducedMotion.matches ? 1 : 0,
              radius: 1,
              typeMix: 1,
              pulses,
              variant,
            }

            let scene: SolarTideRenderer | null = null
            let pendingField: Float32Array | null = null
            let rafId = 0
            let last = 0
            let firstFrame = true
            let dirty = true
            let sampleTime = 0
            let sampleFrames = 0
            let lastAspect = -1
            let worker: Worker | null = null
            let workerFailed = false

            function invalidate() {
              dirty = true
              if (!signal.aborted && rafId === 0) {
                rafId = window.requestAnimationFrame(frame)
              }
            }

            function applyField(field: Float32Array) {
              if (signal.aborted) return
              if (scene) {
                scene.upload(field)
                invalidate()
              } else {
                pendingField = field
              }
            }

            function requestField(aspect: number) {
              if (Math.abs(aspect - lastAspect) < 0.05 && (scene?.count || pendingField)) return
              lastAspect = aspect

              if (workerFailed) {
                queueMicrotask(() => {
                  if (!signal.aborted && aspect === lastAspect) {
                    applyField(createSolarTideField(aspect, variant))
                  }
                })
                return
              }

              worker?.terminate()
              try {
                let workerUrl = workerHref ?? new URL('./solar-tide/field.worker.ts', import.meta.url)
                let nextWorker = new Worker(workerUrl, { type: 'module' })
                worker = nextWorker
                nextWorker.onmessage = (event: MessageEvent<{ aspect: number; field: Float32Array }>) => {
                  if (worker === nextWorker) {
                    nextWorker.terminate()
                    worker = null
                  }
                  if (event.data.aspect === lastAspect) {
                    applyField(event.data.field)
                  }
                }
                nextWorker.onerror = () => {
                  nextWorker.terminate()
                  if (worker === nextWorker) worker = null
                  workerFailed = true
                  applyField(createSolarTideField(lastAspect, variant))
                }
                nextWorker.postMessage({ aspect, variant })
              } catch {
                workerFailed = true
                queueMicrotask(() => {
                  if (!signal.aborted) applyField(createSolarTideField(aspect, variant))
                })
              }
            }

            function triggerPulse(clientX: number, clientY: number, intensity = 1) {
              let w = canvas.clientWidth
              let h = canvas.clientHeight
              if (!h) return
              let rect = canvas.getBoundingClientRect()
              let x = clientX - rect.left
              let y = clientY - rect.top

              // Pick an inactive slot, or recycle the oldest active ripple so ripples stack additively
              let slot = 0
              let oldestAge = -1
              for (let i = 0; i < MAX_PULSES; i++) {
                let age = state.pulses[i * 4 + 2]
                if (age >= 2.4) {
                  slot = i
                  break
                }
                if (age > oldestAge) {
                  oldestAge = age
                  slot = i
                }
              }

              let base = slot * 4
              state.pulses[base] = (x - w / 2) / h
              state.pulses[base + 1] = 0.5 - y / h
              state.pulses[base + 2] = 0
              state.pulses[base + 3] = intensity
              invalidate()
            }

            function frame(now: number) {
              rafId = 0
              if (signal.aborted || !scene?.count) return

              let dt = last ? Math.min((now - last) * 0.001, 0.075) : 0.016
              last = now

              let paused = reducedMotion.matches || document.hidden
              if (reducedMotion.matches) state.opening = 1

              if (!paused) {
                if (!firstFrame && state.opening < 1) {
                  state.opening = Math.min(1, state.opening + dt / OPENING_SECONDS)
                }
                state.time += dt
                dirty = true

                sampleTime += dt
                sampleFrames++
                if (sampleTime > 1.6) {
                  if (sampleTime / sampleFrames > 0.04) scene.easeLoad?.()
                  sampleTime = 0
                  sampleFrames = 0
                }
              }

              let anyPulseActive = false
              for (let i = 0; i < MAX_PULSES; i++) {
                let ageIndex = i * 4 + 2
                if (state.pulses[ageIndex] < 2.4) {
                  state.pulses[ageIndex] += dt
                  dirty = true
                  if (state.pulses[ageIndex] < 2.4) anyPulseActive = true
                }
              }

              let inertia = reducedMotion.matches ? 1 : 1 - Math.exp(-dt * 3.8)
              for (let key of ['yaw', 'pitch', 'dolly'] as const) {
                let diff = targetCamera[key] - state[key]
                if (!diff) continue
                state[key] =
                  Math.abs(diff) < 0.00005 ? targetCamera[key] : state[key] + diff * inertia
                dirty = true
              }

              if (dirty) {
                scene.draw(state)
                dirty = false
                if (firstFrame) {
                  firstFrame = false
                  canvas.classList.add('is-ready')
                }
              }

              let cameraMoving =
                state.yaw !== targetCamera.yaw ||
                state.pitch !== targetCamera.pitch ||
                state.dolly !== targetCamera.dolly

              if (!paused || anyPulseActive || cameraMoving) {
                rafId = window.requestAnimationFrame(frame)
              }
            }

            // Generate 3D splat geometry off the main thread concurrently with WebGL2 setup.
            let initialAspect = Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight)
            requestField(initialAspect)

            let gl = canvas.getContext('webgl2', {
              alpha: false,
              antialias: false,
              depth: false,
              powerPreference: 'high-performance',
            })

            try {
              scene = gl ? createWebGLRenderer(gl) : createSoftwareRenderer(canvas)
            } catch {
              scene = createSoftwareRenderer(canvas)
            }
            scene.resize()

            if (pendingField) {
              scene.upload(pendingField)
              pendingField = null
              invalidate()
            }

            // Subtle pointer parallax across the hero
            window.addEventListener(
              'pointermove',
              (event) => {
                if (reducedMotion.matches) return
                let nx = event.clientX / Math.max(1, window.innerWidth) - 0.5
                let ny = event.clientY / Math.max(1, window.innerHeight) - 0.5
                targetCamera.yaw = -nx * 0.06
                targetCamera.pitch = ny * 0.035
                invalidate()
              },
              { passive: true, signal },
            )

            // 1:1 Solar Tide click/tap pulse effect (fires on clean click/tap outside links/buttons)
            let downPointer: { id: number; x: number; y: number } | null = null
            window.addEventListener(
              'pointerdown',
              (event) => {
                if (event.button !== 0) return
                let target = event.target as HTMLElement | null
                if (target?.closest('a, button, input, nav')) {
                  downPointer = null
                  return
                }
                downPointer = { id: event.pointerId, x: event.clientX, y: event.clientY }
              },
              { passive: true, signal },
            )

            window.addEventListener(
              'pointerup',
              (event) => {
                if (!downPointer || downPointer.id !== event.pointerId) return
                let travel = Math.hypot(event.clientX - downPointer.x, event.clientY - downPointer.y)
                downPointer = null
                if (travel < 6) {
                  triggerPulse(event.clientX, event.clientY)
                }
              },
              { passive: true, signal },
            )

            window.addEventListener(
              'keydown',
              (event) => {
                if (event.key !== 'Enter' || event.ctrlKey || event.altKey || event.metaKey) return
                let target = event.target as HTMLElement | null
                if (target?.closest('a, button, input, textarea')) return
                triggerPulse(window.innerWidth * 0.5, window.innerHeight * 0.5)
              },
              { signal },
            )

            window.addEventListener(
              'solar-tide:pulse',
              (event) => {
                let detail = (
                  event as CustomEvent<{ x: number; y: number; intensity?: number }>
                ).detail
                if (!detail) return
                triggerPulse(detail.x, detail.y, detail.intensity ?? 0.32)
              },
              { signal },
            )

            let resizeTimer: number | undefined
            window.addEventListener(
              'resize',
              () => {
                window.clearTimeout(resizeTimer)
                resizeTimer = window.setTimeout(() => {
                  if (signal.aborted || !scene) return
                  scene.resize()
                  let aspect = Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight)
                  requestField(aspect)
                  invalidate()
                }, 95)
              },
              { signal },
            )

            document.addEventListener(
              'visibilitychange',
              () => {
                if (!document.hidden) {
                  last = 0
                  invalidate()
                }
              },
              { signal },
            )

            reducedMotion.addEventListener(
              'change',
              () => {
                if (reducedMotion.matches) state.opening = 1
                last = 0
                invalidate()
              },
              { signal },
            )

            canvas.addEventListener('webglcontextrestored', () => window.location.reload(), { signal })

            signal.addEventListener('abort', () => {
              window.clearTimeout(resizeTimer)
              if (rafId) window.cancelAnimationFrame(rafId)
              worker?.terminate()
              worker = null
              scene?.dispose()
              scene = null
            })
          })}
        />
      )
    }
  },
)
