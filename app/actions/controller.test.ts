import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { router } from '../router.tsx'
import { routes } from '../routes.ts'

describe('portfolio router', () => {
  it('GET / returns the home page with Solar Tide hero hydration', async () => {
    let response = await router.fetch(new URL(routes.home.href(), 'http://localhost'))

    assert.equal(response.status, 200)
    assert.match(response.headers.get('Content-Type') ?? '', /text\/html/)

    let html = await response.text()
    assert.match(html, /Josh/)
    assert.match(html, /Sanger/)
    assert.match(html, /Staff Engineer/)
    assert.match(html, /solar-tide-canvas/)
    assert.match(html, /<script[^>]+type="importmap"/)
    assert.match(html, /SolarTideHero/)
  })

  it('GET / with curl user-agent returns the ANSI ASCII banner', async () => {
    let response = await router.fetch(
      new Request(new URL(routes.home.href(), 'http://localhost'), {
        headers: { 'User-Agent': 'curl/8.7.1' },
      }),
    )

    assert.equal(response.status, 200)
    assert.match(response.headers.get('Content-Type') ?? '', /text\/plain/)

    let text = await response.text()
    assert.match(text, /JJJJJJJJJJJ/)
    assert.match(text, /Staff Engineer/)
  })

  it('GET /unknown returns the 404 lost-at-sea hero page', async () => {
    let response = await router.fetch(new URL('/off-the-map', 'http://localhost'))

    assert.equal(response.status, 404)
    assert.match(response.headers.get('Content-Type') ?? '', /text\/html/)

    let html = await response.text()
    assert.match(html, /404/)
    assert.match(html, /lost at sea/)
    assert.match(html, /solar-tide-canvas/)
    assert.match(html, /"variant":"lost"/)
  })

  it('GET /assets/* compiles and serves browser entries and styles', async () => {
    for (let assetPath of [
      '/assets/app/actions/public/entry.ts',
      '/assets/app/actions/public/solar-tide-hero.tsx',
      '/assets/app/actions/public/solar-tide/field.worker.ts',
      '/assets/app/actions/public/solar-tide/gallery-buffer.ts',
      '/assets/app/actions/public/solar-tide/pulse.ts',
      '/assets/app/actions/public/word-scramble.tsx',
      '/assets/app/actions/public/hover-glitch.tsx',
      '/assets/app/actions/public/magnetic-pill.tsx',
      '/assets/app/actions/public/app.css',
    ]) {
      let response = await router.fetch(new URL(assetPath, 'http://localhost'))
      assert.equal(response.status, 200, `Expected 200 for ${assetPath}`)
      assert.ok((await response.text()).length > 0, `Expected non-empty body for ${assetPath}`)
    }
  })
})
