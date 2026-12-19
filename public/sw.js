/* Service worker do Designa: shell offline + notificações push.
   Em desenvolvimento (localhost) não intercepta nada, o Vite serve os módulos. */
const CACHE = 'designa-v2.1.17'
/* `?v=` nas URLs do manifesto/ícones: quebra cache de navegador e de CDN em
   cada versão — o Android só mostra o check no atalho se conseguir ler um
   ícone novo (cache velho vira o ladrilho com a letra "D"). */
const V = '2.1.17'
const SHELL = [
  '/',
  `/manifest.webmanifest?v=${V}`,
  '/favicon.svg',
  `/icon-192.png?v=${V}`,
  `/icon-512.png?v=${V}`,
  `/apple-touch-icon.png?v=${V}`,
  '/img/LOGOTIPO.png',
  `/img/favicon.png?v=${V}`,
]

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  )
})

/** true quando a resposta é HTML (só a navegação pode guardá-la, em `/`). */
function eHtml(resposta) {
  return (resposta.headers.get('content-type') || '').includes('text/html')
}

/** Remove do cache os assets com hash que a página atual já não referencia. */
async function podarAssets(html) {
  const atuais = new Set()
  for (const trecho of html.matchAll(/assets\/[\w.-]+/g)) atuais.add(`/${trecho[0]}`)
  const cache = await caches.open(CACHE)
  for (const requisicao of await cache.keys()) {
    const caminho = new URL(requisicao.url).pathname
    if (caminho.startsWith('/assets/') && !atuais.has(caminho)) await cache.delete(requisicao)
  }
}

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      const chaves = await caches.keys()
      await Promise.all(
        chaves
          .filter((c) => c !== CACHE && (c.startsWith('dirigentes-') || c.startsWith('designa-')))
          .map((c) => caches.delete(c)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (evento) => {
  const requisicao = evento.request
  if (requisicao.method !== 'GET') return
  const url = new URL(requisicao.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return
  if (self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1') return

  if (requisicao.mode === 'navigate') {
    evento.respondWith(
      (async () => {
        try {
          const res = await fetch(requisicao)
          const html = await res.clone().text()
          const cache = await caches.open(CACHE)
          await cache.put('/', res.clone())
          if (html) {
            try {
              await podarAssets(html)
            } catch {
              /* melhor esforço: segue com a resposta */
            }
          }
          return res
        } catch {
          return (await caches.match('/')) ?? Response.error()
        }
      })(),
    )
    return
  }

  // Assets com hash do Vite: cache-first (o nome garante imutabilidade).
  evento.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      const cacheado = await cache.match(requisicao)
      // Nunca serve nem guarda HTML no lugar de um asset: um fallback de SPA
      // envenenaria manifesto/ícone e o Android cairia no ladrilho "D".
      if (cacheado && !eHtml(cacheado)) return cacheado
      const res = await fetch(requisicao)
      if (res.ok && !eHtml(res)) await cache.put(requisicao, res.clone())
      return res
    })(),
  )
})

/* ---------- Notificações push ---------- */

self.addEventListener('push', (evento) => {
  let dados = {}
  if (evento.data) {
    try {
      dados = evento.data.json()
    } catch {
      dados = { corpo: evento.data.text() }
    }
  }
  const titulo = typeof dados.titulo === 'string' && dados.titulo ? dados.titulo : 'Designa'
  const corpo = typeof dados.corpo === 'string' ? dados.corpo : ''
  const url = typeof dados.url === 'string' && dados.url ? dados.url : '/'
  const tag = typeof dados.tag === 'string' && dados.tag ? dados.tag : 'designa'
  evento.waitUntil(
    self.registration.showNotification(titulo, {
      body: corpo,
      icon: `/icon-192.png?v=${V}`,
      badge: `/icon-192.png?v=${V}`,
      tag,
      renotify: false,
      data: { url },
    }),
  )
})

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close()
  const url =
    (evento.notification.data && typeof evento.notification.data.url === 'string'
      ? evento.notification.data.url
      : '/') || '/'
  evento.waitUntil(
    (async () => {
      const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const janela of janelas) {
        if ('focus' in janela) {
          await janela.focus()
          if ('navigate' in janela) {
            try {
              await janela.navigate(url)
            } catch {
              /* já está no app: foco basta */
            }
          }
          return
        }
      }
      await self.clients.openWindow(url)
    })(),
  )
})
