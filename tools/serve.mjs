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

/**
 * 缓存策略：
 * - dist/assets 下的文件名带内容哈希，内容变化时文件名也变化，可以放心长期不可变缓存；
 * - index.html 每次都要重新验证，保证重新构建后能立刻拿到新的入口脚本；
 * - 其他本地素材（视频、模型、贴图）体积较大但文件名固定，缓存一小时减少重复读取。
 */
function cacheControl(local) {
  const path = local.replace(/\\/g, '/')
  if (path.startsWith('assets/')) return 'public, max-age=31536000, immutable'
  if (path === 'index.html' || path.endsWith('.html')) return 'no-cache'
  return 'public, max-age=3600'
}

/**
 * 解析单段 Range 请求（视频拖动进度依赖 206 Partial Content）。
 * 返回 null 表示没有 Range 头；返回 'invalid' 表示范围非法，应回 416。
 */
export function parseRange(header, size) {
  if (!header) return null
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match || (!match[1] && !match[2]) || size <= 0) return 'invalid'
  let start
  let end
  if (!match[1]) {
    const suffix = Number(match[2])
    if (!Number.isInteger(suffix) || suffix <= 0) return 'invalid'
    start = Math.max(0, size - suffix)
    end = size - 1
  } else {
    start = Number(match[1])
    end = match[2] ? Number(match[2]) : size - 1
  }
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= size) {
    return 'invalid'
  }
  if (end < start) return 'invalid'
  return { start, end: Math.min(end, size - 1) }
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
    const headers = {
      'Content-Type': types[extname(name)] || 'application/octet-stream',
      'Accept-Ranges': 'bytes',
      'Cache-Control': cacheControl(local),
      'X-Content-Type-Options': 'nosniff',
    }
    const range = parseRange(req.headers.range, info.size)
    if (range === 'invalid') {
      res.writeHead(416, { ...headers, 'Content-Range': `bytes */${info.size}` })
      return res.end()
    }
    if (range) {
      res.writeHead(206, {
        ...headers,
        'Content-Range': `bytes ${range.start}-${range.end}/${info.size}`,
        'Content-Length': range.end - range.start + 1,
      })
      if (req.method === 'HEAD') return res.end()
      createReadStream(name, { start: range.start, end: range.end })
        .on('error', () => res.destroy())
        .pipe(res)
      return
    }
    res.writeHead(200, {
      ...headers,
      'Content-Length': info.size,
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
// 默认先试固定地址以保留浏览器存档，最后由系统分配空闲端口。
// 显式指定端口时保持严格匹配，避免自动化测试访问错误的服务。
const requested = process.argv.slice(2).find((arg) => arg !== '--open')
const ports = requested === undefined ? [8175, 18175, 28175, 0] : [Number(requested)]
let port = ports.shift()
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
      if (response.ok && (await response.text()) === index) {
        console.log('观象已运行  ' + url)
        show(url)
        return
      }
    } catch {
      // Port belongs to another service.
    }
  }
  if ((e.code === 'EADDRINUSE' || e.code === 'EACCES') && ports.length) {
    console.log(`端口 ${port} 不可用，正在自动切换…`)
    port = ports.shift()
    server.listen(port, '127.0.0.1')
    return
  }
  console.error('启动失败', e.message)
  process.exitCode = 1
})
server.once('listening', () => {
  const url = 'http://127.0.0.1:' + server.address().port + '/'
  console.log('观象  ' + url + '     Ctrl+C 退出')
  show(url)
})
server.listen(port, '127.0.0.1')
