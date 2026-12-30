// Legacy 16K comparison only. The website now uses tools/pack_galaxy.py.
// See docs/SOURCES.md. No network or EXR reader is needed by the website.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
const dir = 'local-data/t31/'
const sharp = createRequire(resolve(dir, 'package.json'))('sharp')
const width = 16384
const [red, green, blue] = [...'RGB'].map((c) => {
  const data = readFileSync(dir + c + '.raw')
  if (data.length !== width * 8192 * 2) throw Error('Expected SVS 16k galactic HALF data')
  return new Float16Array(data.buffer, data.byteOffset, data.length / 2)
})
// Compress stellar peaks before filtering so a few point sources cannot dominate
// the diffuse light or produce white squares when viewed at high magnification.
const clamp = (x) => Math.max(0, Math.min(1, x))
for (const band of [false, true]) {
  const w = band ? width : width / 2,
    h = band ? 2048 : 4096
  const raw = { width: w, height: h, channels: 3 }
  const samples = Buffer.alloc(w * h * 3)
  function read(channel, i) {
    return band
      ? channel[i]
      : (channel[i] + channel[i + 1] + channel[i + width] + channel[i + width + 1]) * 0.25
  }
  for (let y = 0, k = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = band ? (y + 3072) * width + x : (y * width + x) * 2
      const r = read(red, i),
        g = read(green, i),
        b = read(blue, i)
      const l = (r + 2 * g + b) * 0.25
      const v = Math.sqrt(l / (0.016 + l))
      const warmth = clamp(0.22 + (1.5 * (r - b)) / (0.002 + r + b))
      const f = 86 * v + 141 * v * v
      samples[k++] = Math.min(255, f * (0.76 + 0.58 * warmth))
      samples[k++] = Math.min(255, f * (0.91 - 0.21 * warmth) + v * v * v * 28)
      samples[k++] = Math.min(255, f * (1.34 - 0.47 * warmth))
    }
  // The source is a star catalogue composite. Its one-pixel residual looks like
  // sensor noise once the map is magnified, so the display plate keeps structure
  // at the cloud scale and deliberately discards that residual.
  const soft = await sharp(samples, { raw })
    .blur(band ? 2.35 : 1.45)
    .raw()
    .toBuffer()
  const broad = await sharp(soft, { raw })
    .blur(band ? 5.2 : 2.6)
    .raw()
    .toBuffer()
  for (let i = 0; i < samples.length; i++) {
    const delta = samples[i] - soft[i]
    const local = soft[i] - broad[i]
    const cluster = clamp((Math.abs(local) - 3) / 11)
    const light = broad[i] + local * (band ? 0.76 + 0.34 * cluster : 0.58 + 0.3 * cluster)
    samples[i] = Math.max(0, Math.min(255, light + delta * (band ? 0.025 : 0.045)))
  }
  const name = dir + 'legacy-galaxy-' + (band ? 'band' : 'sky') + '.webp'
  const image = sharp(samples, { raw })
  const encoded = band ? image.resize(16380, h, { fit: 'fill' }) : image
  console.log(await encoded.webp({ quality: 97, smartSubsample: false, effort: 6 }).toFile(name))
}
