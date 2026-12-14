import { HoverGlitch } from './public/hover-glitch.tsx'
import { WordScramble } from './public/word-scramble.tsx'

export function Header() {
  return () => (
    <header className="site-header">
      <div className="container header-inner">
        <nav className="site-nav" aria-label="Primary">
          <ul className="nav-links">
            <li>
              <a
                href="https://www.shopify.com/editions/fall2026"
                target="_blank"
                rel="noopener noreferrer"
                className="nav-link"
              >
                <WordScramble word="Latest project" className="nav-word" />
              </a>
            </li>
            <li>
              <a
                href="https://medium.com/@joshua.v.sanger"
                target="_blank"
                rel="noopener noreferrer"
                className="nav-link"
              >
                <WordScramble word="Articles" className="nav-word" />
              </a>
            </li>
            <li>
              <a
                href="https://codepen.io/joshsanger-the-looper"
                target="_blank"
                rel="noopener noreferrer"
                className="nav-link"
              >
                <WordScramble word="Playground" className="nav-word" />
              </a>
            </li>
          </ul>

          <a
            href="mailto:joshsanger88@gmail.com"
            aria-label="Contact"
            className="pill-btn pill-btn--contact"
          >
            <span className="pill-btn-face pill-btn-face--front">Contact</span>
            <span className="pill-btn-face pill-btn-face--back" aria-hidden="true">
              <span className="pill-emoji pill-emoji--wave">👋</span>
            </span>
          </a>

          <a
            href="https://www.linkedin.com/in/jsanger"
            target="_blank"
            rel="noopener noreferrer"
            className="avatar-link"
          >
            <HoverGlitch>
              <img src="/josh.jpg" alt="Josh Sanger" className="avatar-img" />
            </HoverGlitch>
          </a>
        </nav>
      </div>
    </header>
  )
}
