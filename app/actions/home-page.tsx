import { fieldWorkerHref } from '../assets.ts'
import { Document } from './document.tsx'
import { CodepenIcon, EmailIcon, GithubIcon, LinkedinIcon, XIcon } from './icons.tsx'
import { MagneticPill } from './public/magnetic-pill.tsx'
import { SolarTideHero } from './public/solar-tide-hero.tsx'

export function HomePage() {
  return () => (
    <Document>
      <main className="main-shell">
        <section className="hero-section">
          <div className="container hero-grid">
            <div>
              <h1 className="hero-title">
                <span className="hero-title-line">Josh</span>
                <span className="hero-title-line">Sanger</span>
              </h1>
              <p className="hero-role">Staff Engineer</p>
              <p className="hero-bio">
                I create beautiful online experiences with baked-in moments of awe and delight.
              </p>
              <p className="social-row">
                <MagneticPill>
                  <a
                    href="https://www.linkedin.com/in/jsanger"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="LinkedIn"
                    className="social-pill"
                    style={{ animationDelay: '0.75s' }}
                  >
                    <LinkedinIcon />
                  </a>
                </MagneticPill>
                <MagneticPill>
                  <a
                    href="https://codepen.io/joshsanger-the-looper"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="CodePen"
                    className="social-pill"
                    style={{ animationDelay: '0.85s' }}
                  >
                    <CodepenIcon />
                  </a>
                </MagneticPill>
                <MagneticPill>
                  <a
                    href="https://github.com/joshsanger"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="GitHub"
                    className="social-pill"
                    style={{ animationDelay: '0.95s' }}
                  >
                    <GithubIcon />
                  </a>
                </MagneticPill>
                <MagneticPill>
                  <a
                    href="mailto:joshsanger88@gmail.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Email"
                    className="social-pill"
                    style={{ animationDelay: '1.05s' }}
                  >
                    <EmailIcon />
                  </a>
                </MagneticPill>
                <MagneticPill>
                  <a
                    href="https://x.com/JoshSanger_eth"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="X"
                    className="social-pill"
                    style={{ animationDelay: '1.15s' }}
                  >
                    <XIcon />
                  </a>
                </MagneticPill>
              </p>
            </div>
          </div>
        </section>
        <SolarTideHero variant="home" workerHref={fieldWorkerHref} />
      </main>
    </Document>
  )
}
