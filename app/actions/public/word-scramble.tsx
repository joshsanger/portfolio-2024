import { clientEntry, on, type Handle } from 'remix/component'

const ASCII_CHARS =
  '!"#$%&\'()*+,-./0123456789:;<=>?@[\\]^_`{|}~'

export interface WordScrambleProps {
  word: string
  className?: string
}

export const WordScramble = clientEntry(
  import.meta.url,
  function WordScramble(handle: Handle<WordScrambleProps>) {
    let scrambled = handle.props.word
    let intervalId: number | undefined

    function stopScramble() {
      if (intervalId !== undefined) {
        window.clearInterval(intervalId)
        intervalId = undefined
      }
    }

    handle.signal.addEventListener('abort', stopScramble)

    return () => {
      let { word, className } = handle.props
      let classes = className ? `word-scramble ${className}` : 'word-scramble'

      return (
        <span
          className={classes}
          aria-label={word}
          mix={[
            on('mouseenter', () => {
              if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
              stopScramble()

              let counter = 0
              let maxTicks = Math.min(word.length * 4, 12)
              intervalId = window.setInterval(() => {
                if (handle.signal.aborted) {
                  stopScramble()
                  return
                }

                if (counter >= maxTicks) {
                  stopScramble()
                  scrambled = word
                  handle.update()
                  return
                }

                let next = ''
                for (let char of word) {
                  if (char !== ' ' && Math.random() < 0.25) {
                    next += ASCII_CHARS[Math.floor(Math.random() * ASCII_CHARS.length)]
                  } else {
                    next += char
                  }
                }
                scrambled = next
                counter++
                handle.update()
              }, 50)
            }),
            on('mouseleave', () => {
              stopScramble()
              scrambled = word
              handle.update()
            }),
          ]}
        >
          <span className="word-scramble-placeholder">{word}</span>
          <span aria-hidden="true" className="word-scramble-live">
            {scrambled}
          </span>
        </span>
      )
    }
  },
)
