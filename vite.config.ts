import { createServer } from 'node:net'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// 把不随业务代码变化的第三方库拆成独立 vendor chunk：
// 1. 首屏只加载必要的运行时与 Three.js 核心；
// 2. 浏览器可以长期缓存这些文件名稳定的 chunk，业务代码更新时无需重新下载。
// 3. GLTFLoader 等仅被 BodyScene 使用的依赖不放进 vendor，随动态 import 按需加载。
function manualChunks(id: string) {
  if (!id.includes('node_modules')) return
  const file = id.replace(/\\/g, '/')
  if (file.includes('/three/build/three.core.js')) return 'vendor-three-core'
  if (file.includes('/three/build/three.module.js')) return 'vendor-three'
  if (file.includes('/astronomy-engine/')) return 'vendor-astronomy'
  if (
    file.includes('/node_modules/vue/') ||
    file.includes('/node_modules/@vue/') ||
    file.includes('/node_modules/pinia/')
  )
    return 'vendor-vue'
}

// Windows 可能保留整段端口。首选端口不可用时，请系统分配空闲端口。
function localPort(preferred: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.on('error', (error: NodeJS.ErrnoException) => {
      if (preferred && (error.code === 'EACCES' || error.code === 'EADDRINUSE')) {
        resolve(localPort(0))
      } else reject(error)
    })
    probe.listen(preferred, 'localhost', () => {
      const address = probe.address()
      probe.close(() => {
        if (address && typeof address === 'object') resolve(address.port)
        else reject(new Error('无法获取本地端口'))
      })
    })
  })
}

export default defineConfig(async ({ command, isPreview }) => ({
  base: './',
  plugins: [vue()],
  server: { port: command === 'serve' && !isPreview ? await localPort(8176) : undefined },
  preview: { port: command === 'serve' && isPreview ? await localPort(8177) : undefined },
  build: {
    rollupOptions: {
      output: { manualChunks },
    },
  },
}))
