// A small signed-in app for testing capture.mjs: / needs the `session` cookie (else it redirects to /login),
// POST /api/login with demo.user@example.com / the password in `password` sets it, and /api/report answers
// after `delay` ms. Run it alone with: node server.mjs [port]
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const page = (f) => readFileSync(join(here, f))

export function start({ port = 0, password = 'correct-horse', delay = 1200 } = {}) {
  const server = createServer((req, res) => {
    const signedIn = /(?:^|;\s*)session=ok/.test(req.headers.cookie ?? '')
    const url = new URL(req.url, 'http://x')
    if (url.pathname === '/api/login' && req.method === 'POST') {
      let body = ''
      req.on('data', (c) => (body += c))
      req.on('end', () => {
        const f = new URLSearchParams(body)
        if (f.get('email') === 'demo.user@example.com' && f.get('password') === password) {
          res.writeHead(200, { 'set-cookie': 'session=ok; Path=/; HttpOnly' }).end('{}')
        } else res.writeHead(401).end('{}')
      })
      return
    }
    if (url.pathname === '/login') return res.writeHead(200, { 'content-type': 'text/html' }).end(page('login.html'))
    if (!signedIn) return res.writeHead(302, { location: '/login' }).end()
    if (url.pathname === '/api/report') {
      return setTimeout(() => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify([['Revenue', '$12,480'], ['Orders', '312'], ['Refunds', '4']])), delay)
    }
    if (url.pathname === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end(page('index.html'))
    res.writeHead(404).end()
  })
  return new Promise((r) => server.listen(port, '127.0.0.1', () => r(server)))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await start({ port: Number(process.argv[2] ?? 4321) })
  console.log(`http://127.0.0.1:${s.address().port}`)
}
