// Ensure Vercel's Node File Tracer bundles Remix runtime & native asset compilers
import 'remix/assets'
import 'remix/component'
import 'remix/component/server'
import 'remix/middleware/render'
import 'remix/middleware/static'
import 'remix/router'
import 'remix/routes'
import { loadModule } from 'remix/node-tsx/load-module'
import type { router as AppRouter } from '../app/router.tsx'

let routerPromise: Promise<typeof AppRouter> | undefined

function getRouter() {
  routerPromise ??= loadModule('../app/router.tsx', import.meta.url).then(
    (mod) => (mod as { router: typeof AppRouter }).router,
  )
  return routerPromise
}

export default {
  async fetch(request: Request): Promise<Response> {
    let router = await getRouter()
    return router.fetch(request)
  },
}
