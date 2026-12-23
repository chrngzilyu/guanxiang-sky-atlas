// Radiance RGBE → two equirectangular tiles, plus a shared silhouette.
import fs from 'node:fs'
const raw = fs.readFileSync(process.argv[2]),
  w = 16384
let i = raw.indexOf('\n', raw.indexOf('-Y ')) + 1
const tiles = [0, 1].map(() => Buffer.alloc(54 + 8192 * 4992 * 3)),
  ridge = new Array(w)
function encode(y) {
  for (let x = 0; x < w; x++) {
    const b = tiles[x >> 13],
      at = 54 + ((8191 - y) * 8192 + (x % 8192)) * 3
    const mul = 2 ** (row[x + 3 * w] - 136)
    if (!ridge[x] && row[w + x] * mul < 0.32) ridge[x] = y
    for (let k = 0; k < 3; k++) {
      const linear = row[x + (2 - k) * w] * mul
      b[at + k] = Math.min(255, Math.sqrt(linear / (0.45 + linear)) * 305)
    }
  }
}
const row = new Uint8Array(w * 4)
for (let y = 0; y < 8192; y++) {
  if (raw[i] !== 2 || raw[i + 1] !== 2) throw Error('truncated row ' + y)
  i += 4
  for (let j = 0; j < w * 4; ) {
    let n = raw[i++]
    if (n > 128) {
      n -= 128
      row.fill(raw[i++], j, j + n)
    } else {
      row.set(raw.subarray(i, i + n), j)
      i += n
    }
    j += n
  }
  if (y < 3200) continue
  encode(y)
}

for (let x = 0; x < w; x++) {
  let y = ridge[x] + 2
  for (const b of [tiles[x >> 13]]) {
    const k = 54 + ((8191 - y) * 8192 + (x % 8192)) * 3
    for (let t = k + 24576; t < b.length; t += 24576) b.copy(b, t, k, k + 3)
  }
}
console.log(Math.min(...ridge), Math.max(...ridge))
fs.writeFileSync('src/render/ridgeline.json', JSON.stringify(ridge))
tiles.forEach((b, j) => {
  b.write('BM')
  for (let [a, v] of [
    [2, b.length],
    [10, 54],
    [14, 40],
    [18, 8192],
    [22, 4992],
    [26, 1572865],
  ])
    b.writeUInt32LE(v, a)
  fs.writeFileSync('local-recordings/t28/tile' + j + '.bmp', b)
})
