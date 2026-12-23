import { CanvasTexture, RepeatWrapping } from 'three'

// Two continuous tree lines in azimuth. Store silhouettes separately from
// illumination so the same shoreline works at noon and after sunset.
export function forestTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 8192
  canvas.height = 512
  const c = canvas.getContext('2d')!
  let seed = 5012
  const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  c.fillStyle = 'black'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.globalCompositeOperation = 'lighter'
  for (const near of [false, true]) {
    const trees = new Path2D()
    for (let i = 0; i < (near ? 640 : 3200); i++) {
      const mid = roll() * canvas.width
      const v = (mid * 2 * Math.PI) / canvas.width
      const thicket = Math.max(0, Math.sin(v * 11 + 2) + Math.cos(v * 7) * 0.68)
      const height = near ? 15 + (17 + 87 * thicket) * roll() : 9 + roll() * (22 + 24 * thicket)
      const width = height * (near ? 0.23 + 0.27 * roll() : 0.1 + 0.12 * roll())
      const base = 511
      const top = base - height
      const lean = (roll() - 0.5) * 0.092
      for (const shift of [0, -canvas.width, canvas.width]) {
        const x = mid + shift
        if (x < -width || x > canvas.width + width) continue
        for (const side of [-1, 1]) {
          trees.moveTo(x, top)
          const tiers = 8 + Math.round(height * 0.08)
          for (let j = 1; j <= tiers; j++) {
            const f = j / tiers
            const trunk = x + lean * f * height
            const y = top + f * height * 0.93
            const tip =
              width * side * Math.pow(f, 0.82) * (0.82 + 0.18 * Math.sin(mid + j * 11 + side))
            trees.lineTo(trunk + tip, y)
            trees.lineTo(trunk + tip * 0.27, y - 0.04 * height)
          }
          trees.lineTo(x + lean * height + side * width * 0.13, 512)
          trees.lineTo(x + lean * height, 512)
          trees.closePath()
        }
      }
    }
    c.fillStyle = near ? '#00ff00' : '#ff0000'
    c.fill(trees)
  }
  // Small groups of lights along the opposite shore.
  c.fillStyle = 'blue'
  for (let i = 0; i < 26; ++i) {
    const x = roll() * canvas.width
    for (let j = 0; j < 10; ++j)
      c.fillRect((x + roll() * 52) % canvas.width, 498 + 9 * roll(), 0.7 + roll() * 1.3, 1.6)
  }
  const texture = new CanvasTexture(canvas)
  texture.wrapS = RepeatWrapping
  return texture
}
