import type { Handle } from 'remix/component'

import { fieldWorkerHref } from '../assets.ts'
import { routes } from '../routes.ts'
import { Document } from './document.tsx'
import { SolarTideHero } from './public/solar-tide-hero.tsx'

export interface NotFoundPageProps {
  status?: number
}

export function NotFoundPage(handle: Handle<NotFoundPageProps>) {
  return () => {
    let status = handle.props.status ?? 404

    return (
      <Document title={`${status} | Joshua Sanger`}>
        <main className="main-shell">
          <section className="lost-section">
            <div className="container lost-inner">
              <h1 className="lost-code">{status}</h1>
              <p className="lost-copy">
                Ye be off the map! The page ye be seekin’ be lost at sea, swallowed by the briny
                deep.
              </p>
              <p className="lost-cta">
                <a
                  href={routes.home.href()}
                  aria-label="Get me out of here!"
                  className="pill-btn pill-btn--home"
                >
                  <span className="pill-btn-face pill-btn-face--front">Back to the home port</span>
                  <span className="pill-btn-face pill-btn-face--back" aria-hidden="true">
                    <span className="pill-emoji pill-emoji--leave">👈</span>
                  </span>
                </a>
              </p>
            </div>
          </section>
          <SolarTideHero variant="lost" workerHref={fieldWorkerHref} />
        </main>
      </Document>
    )
  }
}
