import { clientEntry, ref, type Handle, type RemixNode } from 'remix/component'

export interface HoverGlitchProps {
  children?: RemixNode
  className?: string
  count?: number
}

interface GlitchLayer {
  steps: Keyframe[]
  timing: KeyframeAnimationOptions
}

function buildGlitchLayers(sliceCount: number): GlitchLayer[] {
  let duration = 260
  let shakeSteps = 5
  let shakeFrames: Keyframe[] = []
  for (let i = 0; i < shakeSteps; i++) {
    let pct = i / (shakeSteps - 1)
    let factor = pct < 0.5 ? pct * 2 : (1 - pct) * 2
    let x = ((Math.random() - 0.5) * 10 * factor).toFixed(2)
    let y = ((Math.random() - 0.5) * 10 * factor).toFixed(2)
    shakeFrames.push({ transform: `translate3d(${x}%, ${y}%, 0)` })
  }
  shakeFrames.push({ transform: 'none' })

  let layers: GlitchLayer[] = [
    {
      steps: shakeFrames,
      timing: { duration, iterations: 1, easing: `steps(${shakeSteps}, jump-start)` },
    },
  ]

  let sliceSteps = 5
  for (let s = 0; s < sliceCount; s++) {
    let frames: Keyframe[] = []
    for (let i = 0; i < sliceSteps; i++) {
      let pct = i / sliceSteps
      let factor = pct < 0.5 ? pct * 2 : (1 - pct) * 2
      let height = Math.floor(Math.random() * 14) + 3
      let top = Math.floor(Math.random() * (100 - height))
      let tx = ((Math.random() - 0.5) * 56 * factor).toFixed(1)
      frames.push({
        opacity: '1',
        transform: `translate3d(${tx}%, 0, 0)`,
        clipPath: `polygon(100% ${top}%, 100% ${top + height}%, 0% ${top + height}%, 0% ${top}%)`,
      })
    }
    frames.push({ opacity: '0', transform: 'none', clipPath: 'unset' })
    layers.push({
      steps: frames,
      timing: { duration, iterations: 1, easing: `steps(${sliceSteps}, jump-start)` },
    })
  }

  return layers
}

export const HoverGlitch = clientEntry(
  import.meta.url,
  function HoverGlitch(handle: Handle<HoverGlitchProps>) {
    return () => {
      let { children, className, count = 4 } = handle.props
      let classes = className ? `hover-glitch ${className}` : 'hover-glitch'

      return (
        <span
          className={classes}
          mix={ref((container, signal) => {
            if (!(container instanceof HTMLElement)) return
            let source = container.firstElementChild as HTMLElement | null
            if (!source) return

            let clones: HTMLElement[] = []

            function clearClones() {
              for (let clone of clones) {
                clone.getAnimations().forEach((anim) => anim.cancel())
                clone.remove()
              }
              clones = []
              source?.getAnimations().forEach((anim) => anim.cancel())
            }

            function startGlitch() {
              if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
              if (!source) return
              clearClones()

              let layers = buildGlitchLayers(count)
              source.animate(layers[0].steps, layers[0].timing)

              for (let i = 1; i < layers.length; i++) {
                let clone = source.cloneNode(true) as HTMLElement
                clone.setAttribute('aria-hidden', 'true')
                clone.classList.add('hover-glitch-layer')
                clone.style.animation = 'none'
                clone.style.opacity = '0'
                container.appendChild(clone)
                clones.push(clone)
                clone.animate(layers[i].steps, layers[i].timing)
              }
            }

            container.addEventListener('mouseenter', startGlitch, { signal })
            container.addEventListener('mouseleave', clearClones, { signal })
            signal.addEventListener('abort', clearClones)
          })}
        >
          <span className="hover-glitch-base">{children}</span>
        </span>
      )
    }
  },
)
