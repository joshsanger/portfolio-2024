import { clientEntry, ref, type Handle, type RemixNode } from 'remix/component'

export interface MagneticPillProps {
  children?: RemixNode
}

export const MagneticPill = clientEntry(
  import.meta.url,
  function MagneticPill(handle: Handle<MagneticPillProps>) {
    return () => (
      <span
        className="magnetic-pill"
        mix={ref((wrap, signal) => {
          if (!(wrap instanceof HTMLElement)) return
          let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
          let coarsePointer = window.matchMedia('(pointer: coarse)')

          function setTransform(tx: number, ty: number, scale: number, springBack: boolean) {
            wrap.style.transition = springBack
              ? 'transform 420ms var(--ease-bounce-back)'
              : 'transform 90ms ease-out'
            wrap.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${scale})`

            let icon = wrap.querySelector('svg') as SVGElement | null
            if (icon) {
              icon.style.transition = springBack
                ? 'transform 420ms var(--ease-bounce-back)'
                : 'transform 90ms ease-out'
              icon.style.transform = `translate3d(${(tx * 0.35).toFixed(2)}px, ${(ty * 0.35).toFixed(2)}px, 0)`
            }
          }

          wrap.addEventListener(
            'pointerenter',
            () => {
              let rect = wrap.getBoundingClientRect()
              window.dispatchEvent(
                new CustomEvent('solar-tide:pulse', {
                  detail: {
                    x: rect.left + rect.width * 0.5,
                    y: rect.top + rect.height * 0.5,
                    intensity: 0.32,
                  },
                }),
              )
              if (reducedMotion.matches || coarsePointer.matches) return
              setTransform(0, -1, 1.07, false)
            },
            { passive: true, signal },
          )

          wrap.addEventListener(
            'pointermove',
            (event) => {
              if (reducedMotion.matches || coarsePointer.matches) return
              let rect = wrap.getBoundingClientRect()
              let dx = event.clientX - (rect.left + rect.width * 0.5)
              let dy = event.clientY - (rect.top + rect.height * 0.5)
              let maxPull = 9
              let tx = Math.max(-maxPull, Math.min(maxPull, dx * 0.34))
              let ty = Math.max(-maxPull, Math.min(maxPull, dy * 0.34))
              setTransform(tx, ty, 1.08, false)
            },
            { passive: true, signal },
          )

          wrap.addEventListener(
            'pointerleave',
            () => {
              setTransform(0, 0, 1, true)
            },
            { passive: true, signal },
          )
        })}
      >
        {handle.props.children}
      </span>
    )
  },
)
