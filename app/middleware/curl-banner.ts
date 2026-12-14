import type { Middleware } from 'remix/router'

const WHITE = '\x1b[38;2;255;255;255m'
const TEAL = '\x1b[38;2;118;205;188m'
const PINK = '\x1b[38;2;208;3;208m'
const RESET = '\x1b[0m'
const LINK_END = '\x1b]8;;\x1b\\'

function link(url: string, label: string) {
  return `\x1b]8;;${url}\x1b\\${label}${LINK_END}`
}

const CURL_BANNER = `
    ${WHITE}
          JJJJJJJJJJJ                               hhhhhhh
          J:::::::::J                               h:::::h
          J:::::::::J                               h:::::h
          JJ:::::::JJ                               h:::::h
            J:::::J   ooooooooooo       ssssssssss   h::::h hhhhh
            J:::::J oo:::::::::::oo   ss::::::::::s  h::::hh:::::hhh
            J:::::Jo:::::::::::::::oss:::::::::::::s h::::::::::::::hh
            J:::::jo:::::ooooo:::::os::::::ssss:::::sh:::::::hhh::::::h
            J:::::Jo::::o     o::::o s:::::s  ssssss h::::::h   h::::::h
JJJJJJJ     J:::::Jo::::o     o::::o   s::::::s      h:::::h     h:::::h
J:::::J     J:::::Jo::::o     o::::o      s:::::s   h:::::h     h:::::h
J::::::J   J::::::Jo::::o     o::::ossssss   s:::::s h:::::h     h:::::h
J:::::::JJJ:::::::Jo:::::ooooo:::::os:::::ssss::::::sh:::::h     h:::::h
 JJ:::::::::::::JJ o:::::::::::::::os::::::::::::::s h:::::h     h:::::h
   JJ:::::::::JJ    oo:::::::::::oo  s:::::::::::ss  h:::::h     h:::::h
     JJJJJJJJJ        ooooooooooo     sssssssssss    hhhhhhh     hhhhhhh

  ${RESET}
  ${TEAL}Staff Engineer${RESET}
  ${RESET}
  ${WHITE}I create beautiful online experiences with baked-in moments of awe and delight.${RESET}
  ${RESET}
  -------------------
  ${RESET}
  ${PINK}*${RESET} ${link('https://joshsanger.ca', 'Portfolio')}
  ${PINK}*${RESET} ${link('https://www.linkedin.com/in/jsanger', 'LinkedIn')}
  ${PINK}*${RESET} ${link('https://codepen.io/joshsanger-the-looper', 'Playground (Codepen)')}
  ${PINK}*${RESET} ${link('https://github.com/joshsanger', 'Github')}
  ${PINK}*${RESET} ${link('https://medium.com/@joshua.v.sanger', 'Articles')}
  ${PINK}*${RESET} ${link('https://www.shopify.com/editions/fall2026', 'Latest project')}
`

export function curlBanner(): Middleware {
  return (context, next) => {
    let accept = context.request.headers.get('accept') ?? ''
    let userAgent = context.request.headers.get('user-agent') ?? ''
    if (
      context.request.method === 'GET' &&
      context.url.pathname === '/' &&
      userAgent.startsWith('curl') &&
      !accept.includes('text/html')
    ) {
      return new Response(CURL_BANNER, {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      })
    }
    return next()
  }
}
