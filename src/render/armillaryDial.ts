// The last turn of the dial meets the upper arc of the first Blender frame.
// Both foreground layers use a 1920 × 1080 design space with a centered crop.
export function ease(t: number, a: number, b: number) {
  const f = Math.max(0, Math.min(1, (t - a) / (b - a)))
  return f * f * (3 - 2 * f)
}
const mansions = [...'角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸']
const tau = 2 * Math.PI
export function drawDial(c: CanvasRenderingContext2D, t: number) {
  const paper = '#efeee9'
  const black = '#08090a'
  const open = ease(t, 0, 0.52)
  const push = ease(t, 1.18, 1.89)
  // The new close-up looks obliquely across the dial. Tangent and inward
  // directions below come from projecting the ring at 井 through the 64 mm lens.
  const zoom = Math.pow(35.4, push)
  const r = (110 + 205 * open) * zoom
  const x = 960 - 14 * push
  const y = 540 + r - 315 + 339 * push
  const alpha = 1 - ease(t, 1.3, 1.77)
  c.fillStyle = black
  c.fillRect(0, 0, 1920, 1080)
  c.strokeStyle = c.fillStyle = paper
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  function line(x1: number, y1: number, x2: number, y2: number, w = 1) {
    c.lineWidth = w
    c.beginPath()
    c.moveTo(x1, y1)
    c.lineTo(x2, y2)
    c.stroke()
  }
  function arc(radius: number, width: number, progress = 1, offset = -tau / 4) {
    c.lineWidth = width
    c.beginPath()
    c.arc(0, 0, radius, offset, offset + progress * tau)
    c.stroke()
  }
  c.save()
  c.globalAlpha = alpha * ease(t, 0.26, 0.77)
  c.font = '17px Consolas, monospace'
  c.fillText('39° 08′ N', 298, 506)
  c.fillText('117° 12′ E', 1622, 506)
  for (const s of [-1, 1]) {
    line(960 + s * 582, 540, 960 + s * 774, 540)
    line(960 + s * 758, 532, 960 + s * 758, 548)
    for (let i = 0; i < 7; i++) line(960 + s * (580 + i * 9), 540, 960 + s * (580 + i * 9), 546)
  }
  c.restore()
  c.save()
  c.translate(x, y - r)
  c.transform(1, -0.301 * push, 0.11 * push, 1 - 0.221 * push, 0, 0)
  c.translate(0, r)
  c.rotate(-1.66 * (1 - ease(t, 0, 1.26)))
  arc(r * (1.065 - 0.033 * push), 1.6, ease(t, 0.06, 0.76))
  arc(r * (0.935 + 0.032 * push), 1.25, ease(t, 0.14, 0.84), tau / 4)
  arc(r * (1.11 - 0.057 * push), 0.65, ease(t, 0.3, 0.86))
  c.font = (18 + 3 * push) * zoom + 'px KaiTi, STKaiti, serif'
  for (let i = 0; i < 560; i++) {
    const angle = (i * tau) / 560
    if (i / 560 > ease(t, 0.07, 0.79)) break
    if (zoom > 4 && Math.cos(angle) < 0.4) continue
    c.save()
    c.rotate(angle)
    const len = i % 5 === 0 ? 19 : i % 2 === 0 ? 10 : 6
    const start = -r * (0.933 + 0.028 * push)
    line(
      0,
      start,
      0,
      start + len * zoom ** 0.68,
      (i % 5 === 0 ? 1.65 : 0.85) * zoom ** 0.45,
    )
    if (i % 2 === 0) {
      const outer = -r * (1.056 - 0.008 * push)
      line(0, outer, 0, outer + (i % 10 === 0 ? 8 : 3) * zoom ** 0.69, 0.8 * zoom ** 0.46)
    }
    if (i % 20 === 0) {
      c.fillText(mansions[(21 - i / 20 + 28) % 28], 0, -r)
      c.rotate(tau / 56)
      line(0, -r * 1.025, 0, -r * 0.976, zoom ** 0.55)
    }
    c.restore()
  }
  c.restore()

  c.save()
  c.translate(960, 540)
  c.globalAlpha = alpha
  // The two orbits close around the four-point star from the site's mark.
  for (const s of [-1, 1]) {
    c.save()
    // Leave the inscriptions clear where the orbits pass behind them.
    c.beginPath()
    c.rect(-960, -540, 1920, 1080)
    c.moveTo(x - 960 + r * 1.04, y - 540)
    c.arc(x - 960, y - 540, r * 1.04, 0, tau)
    c.moveTo(x - 960 + r * 0.953, y - 540)
    c.arc(x - 960, y - 540, r * 0.953, 0, tau)
    c.clip('evenodd')
    c.rotate(s * (0.44 + (1 - open) * 1.1 + push))
    const a = 432 * open,
      b = 145 * open
    c.lineWidth = s < 0 ? 2.2 : 0.7
    c.beginPath()
    c.ellipse(0, 0, a, b, 0, 0, tau * ease(t, 0.03, 0.63))
    c.stroke()
    const u = (1 - ease(t, 0.03, 1.32)) * 3.9
    c.beginPath()
    c.arc(a * Math.cos(u), b * Math.sin(u), s < 0 ? 7 : 4, 0, tau)
    c.fill()
    c.restore()
  }
  c.beginPath()
  const size = (34 + 77 * open) * (1 - ease(t, 1.1, 1.48))
  c.moveTo(0, -size)
  for (let i = 0; i < 4; i++) {
    c.quadraticCurveTo(0, 0, size * Math.cos((tau * i) / 4), size * Math.sin((tau * i) / 4))
  }
  c.fill()
  c.globalAlpha *= ease(t, 0.33, 0.74)
  c.font = '82px STZhongsong, SimSun, serif'
  c.fillText('观', -156 - 95 * (1 - open), 0)
  c.fillText('象', 156 + 95 * (1 - open), 0)
  c.font = '16px Consolas, monospace'
  c.fillText('G U A N   X I A N G', 0, 406)
  c.restore()
}
