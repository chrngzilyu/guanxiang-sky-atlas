import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { createReadStream } from 'node:fs'
import { stat, realpath, readFile } from 'node:fs/promises'
import { resolve, relative, isAbsolute, extname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = await realpath(fileURLToPath(new URL('../dist/', import.meta.url)))
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.webm': 'video/webm',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
}
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1')
    const path = decodeURIComponent(url.pathname)
    const name = await realpath(resolve(root, '.' + (path === '/' ? '/index.html' : path)))
    const local = relative(root, name)
    if (local.startsWith('..') || isAbsolute(local) || !['GET', 'HEAD'].includes(req.method))
      throw Error()
    const info = await stat(name)
    if (!info.isFile()) throw Error()
    res.writeHead(200, {
      'Content-Type': types[extname(name)] || 'application/octet-stream',
      'Content-Length': info.size,
      'Cache-Control': 'no-cache',
    })
    if (req.method === 'HEAD') return res.end()
    createReadStream(name)
      .on('error', () => res.destroy())
      .pipe(res)
  } catch {
    res.writeHead(404)
    res.end('Not found')
  }
})
const port = Number(process.argv[2] ?? 4175)
const openBrowser = process.platform === 'win32' && process.argv.includes('--open')
function show(url) {
  if (openBrowser) {
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url], { windowsHide: true }, (err) => {
      if (err) console.log('请在浏览器中打开上方地址。')
    })
  }
}
server.on('error', async (e) => {
  if (e.code === 'EADDRINUSE') {
    // Keep the same origin for saved skies. Only reuse a matching build on loopback.
    const url = 'http://127.0.0.1:' + port + '/'
    try {
      const index = await readFile(resolve(root, 'index.html'), 'utf8')
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(1800) })
      if (response.ok && await response.text() === index) {
        console.log('观象已运行  ' + url)
        show(url)
        return
      }
    } catch {
      // Port belongs to another service.
    }
    console.error('端口已占用。请关闭占用端口的服务，或执行 node tools/serve.mjs 4180')
  } else console.error('启动失败', e.message)
  process.exitCode = 1
})
server.listen(port, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:' + server.address().port + '/'
  console.log('观象  ' + url + '     Ctrl+C 退出')
  show(url)
})
