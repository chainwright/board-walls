// npm run page (PORT=8090 npm run page if 8080 is taken)
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
const port = process.env.PORT ?? 8080
const type = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm' }
createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x').pathname, name = u.split('/').pop()
  const file = u === '/' ? 'site/index.html' : /^\/pg\/[\w.-]+$/.test(u) ? `node_modules/@electric-sql/pglite/dist/${name}` : /^\/(stub\.sql|walls\.sql|attempts\.mjs)$/.test(u) ? name : ''
  try { const body = await readFile(new URL(file || 'none', import.meta.url)); r.writeHead(200, { 'content-type': type[extname(file)] ?? 'application/octet-stream' }).end(body) } catch { r.writeHead(404).end() }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`))
