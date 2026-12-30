import type { Point } from './fitFigure'
import { tiger, stripes } from './art'

// Original vector engravings in the 200 × 160 chart plane. Grayscale is
// luminous ink, not opacity. Dark cutouts preserve the contour at high focus.
export function drawEastern(
  c: CanvasRenderingContext2D,
  key: string,
  stars: Point[],
  chains: Point[][],
) {
  const wash = c.createLinearGradient(40, 15, 125, 147)
  for (const [t, shade] of [
    [0, 131],
    [0.37, 73],
    [0.65, 107],
    [1, 35],
  ])
    wash.addColorStop(t, 'rgb(' + shade + ' ' + shade + ' ' + shade + ')')
  const mid = '#aaa',
    pearl = '#eee',
    dark = '#222',
    slate = '#484848'
  function path(d: string, width = 0.78, ink = pearl, fill?: string | CanvasGradient) {
    const p = new Path2D(d)
    if (fill) {
      c.fillStyle = fill
      c.fill(p)
    }
    if (width) {
      c.lineWidth = width
      c.strokeStyle = ink
      c.stroke(p)
    }
  }
  const body = (d: string, fill: string | CanvasGradient = wash, w = 1.1) => path(d, w, pearl, fill)
  const cut = (d: string) => path(d, 0.35, dark, dark)
  function at(x: number, y: number, s: number, fn: () => void, r = 0, sy = s) {
    c.save()
    c.translate(x, y)
    c.rotate((r * Math.PI) / 180)
    c.scale(s, sy)
    fn()
    c.restore()
  }
  function oval(x: number, y: number, rx: number, ry = rx, fill = slate, w = 0.85) {
    c.beginPath()
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    c.fillStyle = fill
    c.fill()
    c.lineWidth = w
    c.strokeStyle = pearl
    c.stroke()
  }
  function repeat(n: number, fn: (i: number) => void) {
    for (let i = 0; i < n; i++) fn(i)
  }
  function jewel(x: number, y: number, s: number) {
    at(x, y, s, () => {
      body('M0 -6Q1 -1 6 0Q1 1 0 6Q-1 1 -6 0Q-1 -1 0 -6Z', mid, 0.6)
      oval(0, 0, 1.6, 1.6, pearl)
    })
  }
  function scroll(x: number, y: number, s = 1, r = 0) {
    at(
      x,
      y,
      s,
      () => {
        path(
          'M-23 3C-11 3 -8 -12 2 -9C16 -5 7 7 0 3C-6 0 0 -5 3 -2M-15 4C-9 4 -6 -2 -5 -4M7 3Q12 -3 26 -3M11 5Q17 -1 23 0',
          0.75,
          mid,
        )
      },
      r,
    )
  }
  function crest(x: number, y: number, s = 1) {
    at(x, y, s, () => {
      body('M-13 5L-16 -8L-8 -2L-5 -11L0 -4L6 -14L9 -3L17 -9L13 6Q0 10 -13 5Z')
      path('M-13 2Q0 6 14 2M-9 5V0M9 5V0')
      jewel(0, 1, 0.65)
    })
  }
  function fan(
    x: number,
    y: number,
    s: number,
    r: number,
    n: number,
    spread: number,
    length: number,
  ) {
    repeat(n, (i) =>
      at(
        x,
        y,
        s,
        () => {
          const l = length * (1 - 0.24 * Math.abs((2 * i) / (n - 1) - 1))
          body('M0 0Q-12 -22 4 -' + l + 'Q10 -20 0 0Z', i % 2 ? slate : '#666', 0.8)
          path('M0 -2Q-1 -20 4 -' + l * 0.93, 0.6)
          repeat(5, (j) => path('M0 ' + (-9 - j * 4) + 'l4 -6', 0.45, mid))
        },
        r + spread * (i / (n - 1) - 0.5),
      ),
    )
  }
  function dragon() {
    // Horn, neck, heart and the hooked tail follow the seven mansion chains.
    const spine =
      'M43 87C78 51 60 102 91 76S85 29 76 48C63 81 126 39 132 78S139 132 158 112C177 90 134 93 151 74Q170 51 181 84'
    path(spine, 20, pearl)
    path(spine, 18, slate)
    path(spine, 11, '#686868')
    path(spine, 0.7, mid)
    path(
      'M57 60L63 45L68 54L72 36L79 42L84 25L92 38L105 27L103 44L114 36L111 52L129 40L128 56L144 52L138 67L151 66L141 77L150 88L137 90',
      0.85,
      pearl,
      slate,
    )
    path('M81 74Q97 43 119 68Q132 80 134 113Q146 139 165 117M54 78Q64 73 74 85', 1.5)
    repeat(9, (i) =>
      at(
        84 + i * 5,
        64 - 8 * Math.sin(i * 0.4),
        0.73,
        () => path('M-1 -6Q6 0 -1 6M-2 -1Q2 5 -2 11'),
        i * 6 - 28,
      ),
    )
    repeat(6, (i) => at(133 + i * 1.3, 78 + i * 5, 0.66, () => path('M-9 0Q-4 7 0 0Q5 7 9 0'), -12))
    body('M167 62Q183 54 187 26Q193 48 182 62L194 57Q192 84 175 93L183 76L167 82Q180 70 167 62Z')
    path('M178 77Q190 59 187 44')
    for (const [x, y, r] of [
      [83, 84, 10],
      [121, 83, -48],
    ])
      at(
        x,
        y,
        1,
        () => {
          body('M-5 -7L4 -4Q-1 9 9 16L-2 26L0 37L-5 31L-12 37L-9 29L-18 30L-10 24L1 16Q-8 8 -5 -7Z')
          path('M-6 26L2 16L-2 10')
        },
        r,
      )
    body(
      'M18 76Q11 61 15 39Q22 57 28 61L31 40L35 64L47 50L52 22L56 37L69 23L61 43L65 54L50 67L61 74L48 84Z',
    )
    body(
      'M12 94L22 87L27 72L43 61L68 54L58 68L79 63L63 77L82 83L59 87L69 98L52 96L54 114L42 105L31 118L35 105L16 106Z',
    )
    cut('M26 82L46 75Q39 90 26 82M13 99L39 94L29 102Z')
    oval(33, 82, 2, 1.4, pearl)
    path(
      'M12 95L19 95M26 78Q40 76 48 70M42 93Q60 77 66 82M41 99Q53 106 39 130M17 93C-6 72 20 55 25 73M22 100C8 108 8 127 26 124Q43 125 24 143',
      0.9,
    )
    scroll(94, 121, 0.78, -12)
    jewel(22, 135, 1.25)
  }
  function whiteTiger() {
    at(
      4,
      12,
      0.195,
      () => {
        body(tiger, '#888', 5)
        path(stripes, 2.7, mid, dark)
        path(
          'M100 208Q140 186 152 224L117 222ZM47 241L69 250L73 231ZM150 241Q195 254 195 303M134 254Q159 264 168 282M494 277Q582 319 661 252M685 186Q738 153 777 184M60 391L40 429M90 395L68 430M243 447L212 475M270 447L238 477',
          4,
          dark,
        )
        path(
          'M106 205L151 220L123 223ZM112 259L27 281M113 252L34 257M122 268L56 318M148 249L175 227M167 141L133 121L132 146M200 313Q271 258 306 336M340 309Q384 261 370 218M582 327Q657 289 668 252M822 152Q910 70 902 128',
          3,
        )
        body(
          'M777 175C900 178 761 335 823 357C944 393 852 130 877 91Q903 41 922 92Q898 85 909 237C920 413 775 413 793 298Q834 176 777 175Z',
          slate,
          4,
        )
        repeat(7, (i) => path('M869 ' + (117 + i * 27) + 'l38 6', 5, mid))
      },
      0,
      0.266,
    )
    scroll(103, 108, 0.83, 8)
    jewel(45, 52, 0.8)
  }
  function vermilion() {
    for (const flip of [1, -1])
      at(
        100,
        85,
        flip,
        () => {
          repeat(9, (i) => {
            const y = 16 - i * 5
            const x = 57 + i * 3.7
            body(
              'M7 4Q28 ' +
                (y - 18) +
                ' ' +
                x +
                ' ' +
                (y - 13) +
                'Q' +
                (x - 14) +
                ' ' +
                (y + 7) +
                ' 10 16Z',
              i % 2 ? slate : '#666',
              0.7,
            )
            path('M11 9Q27 ' + (y - 10) + ' ' + (x - 5) + ' ' + (y - 9), 0.56)
          })
          body('M0 10C26 -26 61 -4 90 -46Q88 -14 49 -6Q54 -2 65 -7Q44 10 28 5L38 12Q25 22 0 10Z')
          repeat(6, (i) =>
            path('M' + (17 + i * 7) + ' ' + (6 - i * 3) + 'q2 -9 13 -10q-9 6 -8 12', 0.7),
          )
          repeat(4, (i) =>
            at(
              4,
              11,
              1,
              () => {
                body('M0 0C25 8 9 42 46 42Q20 53 11 26Q12 38 19 50Q-7 38 0 0Z', slate, 0.9)
                path('M3 4Q4 41 33 43', 0.6)
              },
              -i * 13,
            ),
          )
        },
        0,
        1,
      )
    body(
      'M109 101C79 92 109 69 102 59L88 58L100 49Q101 39 113 42Q122 41 128 25Q131 46 115 50C131 75 102 72 116 86L105 115Z',
    )
    path(
      'M88 58L104 53M106 51Q120 59 105 72Q96 85 107 94M108 44Q100 26 118 21M114 47Q124 51 135 37',
    )
    oval(107, 49, 1.7, 1.4, pearl)
  }
  function turtle(snake: boolean) {
    body(
      'M56 87L43 69Q30 50 12 64L19 76L32 78L45 108L26 131L42 134L62 115L126 119L144 137L165 131L146 101Q179 104 187 78L160 88Z',
    )
    oval(25, 67, 2, 1.5, pearl)
    path('M14 71L29 73M34 123L44 117M39 129L48 120M147 131L145 123M155 129L151 120')
    body('M35 100Q47 44 99 45Q145 41 162 98Q110 132 35 100Z')
    path(
      'M36 96Q93 116 162 94M62 53L78 69L68 89L46 89M78 69L105 65L115 85L99 102L68 89M106 65L116 47M115 85L139 83L146 66M139 83L152 99M68 89L64 102',
      1.5,
    )
    path('M80 72L102 69L110 84L97 97L73 88ZM84 76L100 73L105 83L96 92L78 86Z', 0.74)
    jewel(92, 82, 0.89)
    if (snake) {
      const coil =
        'M66 92C15 82 46 29 92 27S181 52 169 84C161 114 122 83 156 55C195 21 139 9 125 30'
      path(coil, 9, pearl)
      path(coil, 7, slate)
      path(coil, 0.8, mid)
      body('M137 25Q120 18 109 35L122 40L138 33Z')
      path('M112 36L96 42L91 48M96 42L87 41')
      oval(120, 32, 1, 1, pearl)
    }
  }
  function maiden() {
    body(
      'M90 64C70 51 15 83 12 45C36 63 70 22 93 49L118 76C154 39 184 60 190 23C192 81 148 47 129 94Z',
      slate,
    )
    path('M15 50C37 76 65 31 87 49M134 77Q188 60 187 40')
    body(
      'M88 65C100 89 70 88 59 117L18 137Q67 145 103 126Q143 111 168 138L181 134Q147 115 133 102L111 75Z',
    )
    repeat(5, (i) =>
      path(
        'M96 85Q' + (107 + i * 7) + ' ' + (114 - i * 6) + ' ' + (41 + i * 19) + ' ' + (136 - i * 5),
        0.68,
      ),
    )
    body(
      'M76 52L90 42L99 48L124 62L157 50Q153 81 128 91L105 72L99 88L75 78L59 101Q34 93 29 61L58 72Z',
    )
    path(
      'M78 51L97 77L99 48M65 71L59 93L35 67M109 60L129 80L147 59M74 73L100 82L106 76M79 77Q83 94 108 93',
      1,
    )
    body('M75 22Q100 9 102 31L97 46L88 51L78 41Z', '#999')
    body(
      'M80 43Q58 22 79 16Q71 6 91 8Q106 7 96 16Q107 21 104 30Q89 29 85 22L81 36Q68 49 62 38Z',
      dark,
    )
    path(
      'M69 18L105 22M90 34L94 35M99 34L102 34M94 42L97 41M75 24L71 45M118 70L162 39M129 83L166 45M124 76L164 42',
    )
    jewel(79, 19, 0.8)
    jewel(124, 76, 1.5)
    at(162, 42, 1, () => body('M-3 -11L0 -15L4 -10L4 11L0 14L-3 10Z'), 36)
  }
  function general() {
    body('M89 64Q111 28 137 23Q156 41 179 45Q160 51 145 68L164 86Q127 80 112 106L89 94Z')
    path('M104 68Q128 33 164 44M112 83Q125 64 156 50M112 91Q135 70 150 80')
    body('M75 82L114 87L129 122L111 123L108 142L83 145L99 132L93 110L75 124L54 142L26 141L53 125Z')
    body('M82 49L111 47L138 68L126 80L114 68L111 89L125 106L70 108L78 88L72 71L54 96L43 85L64 56Z')
    repeat(5, (i) =>
      path('M' + (76 + i * 9) + ' 92l-3 13M' + (79 + i * 7) + ' 67q3 6 7 0v7q-3 6 -7 0', 0.7),
    )
    body('M73 29Q96 14 105 33L99 53L83 58L78 47L66 44Z')
    body('M69 33Q74 15 88 21Q107 4 123 17L99 22Q115 29 107 52L98 45L93 32L64 38Z', slate)
    cut('M72 44L83 48L98 42Q95 59 77 67L80 51Z')
    path('M74 40L81 41M89 40L84 42M74 80L112 82M74 85L112 87M51 92L143 15', 1.5)
    path('M21 139L151 22', 3, mid)
    body('M127 38L146 12L169 10L147 31Z')
    jewel(93, 83, 1)
  }
  function dipper() {
    body('M15 34L85 64L140 35L187 66L178 80L139 54L92 80L78 129L15 112Z')
    body('M16 35L84 65L68 110L25 96Z', slate)
    path('M23 43L75 68L64 101L31 91ZM23 103L72 118L84 72L139 44L177 70M34 59L62 71L57 93L37 85Z')
    scroll(49, 77, 0.43, 21)
    for (const [x, y] of stars) oval(x, y, 4, 4, dark)
  }

  function palace(x: number, y: number, s: number, tiers = 1) {
    at(x, y, s, () => {
      body('M-39 0H39L32 -5H-32ZM-29 -6V-33H29V-6Z')
      repeat(7, (i) => path('M' + (i * 9 - 27) + ' -6V-31', 1.45))
      path('M-29 -26H29M-28 -22H28M-28 -10H28')
      for (let j = tiers - 1; j >= 0; j--)
        at(0, -j * 17, 1 - 0.16 * j, () => {
          body(
            'M-43 -38Q-24 -29 -12 -51L-16 -56Q0 -52 16 -56L12 -51Q24 -29 43 -38L34 -30Q0 -25 -34 -30Z',
          )
          path('M-39 -35Q0 -30 39 -35M-12 -50H12M-3 -55L0 -62L3 -55')
          repeat(9, (i) => path('M' + (i * 3 - 12) + ' -49L' + (i * 5 - 20) + ' -34', 0.62, mid))
        })
    })
  }
  function wall() {
    for (const pts of chains) {
      const d = 'M' + pts.map((p) => p.join(' ')).join('L')
      path(d, 6, mid)
      path(d, 4, slate)
      path(d, 0.6, pearl)
    }
    for (const [x, y] of stars)
      at(x, y, 1, () => body('M-4 4V-3L-6 -5L0 -8L6 -5L4 -3V4Z', slate, 0.6))
  }
  function terraces() {
    if (key === '紫微垣') {
      palace(95, 94, 1.06, 3)
      palace(53, 109, 0.54)
      palace(140, 94, 0.52)
      path('M91 95L77 124M101 95L116 117M88 101H105M85 106H109M82 111H112')
      wall()
    } else if (key === '太微垣') {
      palace(101, 106, 1.1, 2)
      for (const x of [43, 154]) {
        palace(x, 75, 0.52, 2)
        palace(x, 109, 0.4)
      }
      wall()
    } else {
      palace(101, 86, 0.82, 1)
      for (const [x, y, s] of [
        [52, 68, 0.42],
        [135, 73, 0.38],
        [75, 102, 0.47],
        [119, 112, 0.5],
        [49, 92, 0.32],
      ])
        palace(x, y, s)
      wall()
    }
  }
  function wheel(x: number, y: number, r: number) {
    at(x, y, r / 20, () => {
      oval(0, 0, 20)
      oval(0, 0, 17, 17, dark)
      repeat(12, (i) => at(0, 0, 1, () => path('M0 -17V-4', 1.2), i * 30))
      oval(0, 0, 4, 4, mid)
    })
  }
  function cart(x: number, y: number, s: number) {
    at(x, y, s, () => {
      body('M-45 -56Q0 -70 35 -54L25 -50L22 -14H-30L-32 -51ZM-43 -23L30 -19L23 0H-33Z')
      path('M-31 -51L23 -50M-16 -50V-23M6 -50V-20M22 -3L70 5L78 0', 2)
      wheel(19, 1, 15)
      wheel(-21, 2, 19)
      scroll(-4, -36, 0.55, 3)
    })
  }
  function flag(x: number, y: number, s: number, tail: number, r: number) {
    at(
      x,
      y,
      s,
      () => {
        const edge = [
          'L105 9L91 24L103 53',
          'L104 20L75 28L114 58L73 51',
          'Q108 28 127 58Q87 52 62 55',
          'L95 12Q80 24 98 46L101 69',
        ][tail % 4]
        body('M0 5Q29 -5 57 6Q76 14 84 9' + edge + 'Q24 40 0 55Z')
        path('M0 11Q35 1 62 13L81 15M0 49Q34 36 71 48M0 111V-7', 1.6)
        body('M0 -15L-4 -6L0 2L4 -6Z')
        scroll(44, 28, 1, 4)
        if (tail === 1 || tail === 3)
          repeat(6, (i) => path('M' + (5 + i * 9) + ' 51q-2 ' + (5 + i * 2) + ' 8 14'))
      },
      r,
    )
  }
  function archer() {
    const bow = 'M23 66Q42 8 100 54Q161 32 177 87'
    path(bow, 7, pearl)
    path(bow, 5, slate)
    path(bow, 1, mid)
    path('M23 66L55 138L177 87M46 152L135 26', 1.52)
    body('M122 32L145 12L141 42L135 30Z')
    repeat(5, (i) => path('M' + (50 + i * 3) + ' ' + (145 - i * 4) + 'l-3 -11m3 11l11 -2'))
  }
  function wolf(front: boolean) {
    if (front) {
      body(
        'M27 18L73 43L103 31L130 42L172 15L160 70L175 81L151 82L154 99L122 123L100 147L77 123L43 98L50 85L19 79L40 64Z',
      )
      for (const m of [1, -1])
        at(
          100,
          80,
          m,
          () => {
            cut('M25 -24L62 -52L49 -12L62 -5L37 4L13 24L6 0ZM10 37L37 17L15 45Z')
            path(
              'M10 7L23 -3L43 -7Q30 9 10 7ZM5 -20L20 -9L45 -20M6 30L35 12L22 29M29 -28L53 -40M13 34L6 46L16 39',
              1,
            )
            oval(24, 0, 3, 1.8, pearl)
          },
          0,
          1,
        )
      cut('M84 104H116L100 120Z')
      jewel(100, 60, 1.8)
    } else {
      body(
        'M55 16L86 37L123 15L128 53L141 79Q159 68 159 39Q184 96 136 106L143 138L120 138L107 99L91 97L77 143H58L70 97L39 77L17 61L53 49Z',
      )
      path(
        'M57 50L78 53L62 59ZM24 62L44 66M82 43L93 64L69 72L96 83M104 56L118 72L106 90M63 124L77 122M127 122H139',
      )
    }
  }
  function bird(kind: string) {
    if (kind === '孔雀') {
      fan(99, 124, 1.17, 0, 19, 148, 92)
      repeat(15, (i) =>
        at(
          99,
          124,
          1,
          () => {
            const y = -97 + Math.abs(7 - i) * 2.7
            oval(0, y, 4, 7)
            oval(0, y, 1.8, 3, mid)
          },
          (i - 7) * 9,
        ),
      )
      body('M68 137C102 106 64 77 53 72L35 71L47 64Q55 56 65 64C100 81 111 123 129 132L125 141Z')
      path('M54 63L43 48M58 63L60 44M62 63L73 49M73 110Q86 115 110 135')
      oval(54, 66, 1, 1, pearl)
      return
    }
    if (kind === '鸟喙') {
      body('M13 121Q21 38 87 46Q115 28 185 40Q162 68 102 77L79 111L41 124Z')
      path('M95 45L83 77L101 78M94 67Q138 63 184 41M21 96Q59 124 81 86M29 82Q52 100 67 86')
      oval(68, 63, 8)
      oval(69, 63, 3, 3, pearl)
      return
    }
    const crane = kind === '鹤'
    fan(106, 88, 0.97, 39, 10, 72, 94)
    fan(87, 93, 0.85, -58, 8, 56, 89)
    body(
      crane
        ? 'M27 45L55 40C99 38 51 101 119 78L172 65L143 92L158 92C109 104 63 128 64 71Q70 42 27 45Z'
        : 'M13 58L31 51L44 34L45 50Q79 48 111 81L157 81L132 100Q71 120 50 78L36 61Z',
    )
    oval(crane ? 56 : 39, crane ? 44 : 54, 1.6, 1.5, pearl)
    path('M86 83Q103 94 144 82M92 91Q124 101 151 80')
    if (crane) path('M111 99L64 114L19 139M117 99L72 118L30 143', 1.4)
    else if (kind === '火鸟')
      repeat(5, (i) =>
        at(112, 92, 1, () => body('M0 0Q35 12 63 1Q52 13 68 20Q25 24 0 0Z', slate, 0.73), i * 12),
      )
    else fan(118, 91, 0.9, 119, 6, 43, 71)
  }
  function fish(flying: boolean) {
    at(
      100,
      80,
      1,
      () => {
        body('M-83 0Q-34 -55 42 -9Q63 -36 85 -37L68 0L86 35Q58 34 42 9Q-29 47 -83 0Z')
        path('M-46 -22Q-26 0 -46 20M-81 2L-63 2M44 -8L65 1L44 9')
        oval(-59, -6, 4, 4, dark)
        oval(-58, -6, 1, 1, pearl)
        repeat(6, (i) => path('M' + (i * 8 - 26) + ' -10q8 5 0 10q8 5 0 10', 0.64))
        if (flying) {
          fan(-18, -5, 0.86, 49, 7, 65, 74)
          fan(-12, 6, 0.72, 127, 6, 52, 66)
        } else {
          body('M-24 -23L7 -43L19 -31L34 -13Z')
          fan(41, 1, 0.8, 90, 7, 93, 54)
        }
      },
      flying ? 26 : -31,
    )
  }
  function tree(x: number, y: number, s: number) {
    at(x, y, s, () => {
      body(
        'M-6 0L0 -36L5 0ZM-28 -12L-13 -31L-21 -30L-5 -49L-14 -46L0 -69L13 -46L6 -48L23 -28L12 -31L29 -12L0 -20Z',
      )
      path('M0 -57V-19M-13 -32L0 -41L11 -34M-17 -21L0 -32L15 -22')
    })
  }
  function landscape(kind: number) {
    if (kind === 1) oval(133, 48, 27, 27, '#747474')
    body('M9 127L34 77L51 88L87 28L128 90L149 58L189 131L114 144L46 134Z')
    path('M41 121L87 28L75 87L93 66L107 114M118 126L148 59L146 95L160 88L179 127M32 87L19 126')
    if (kind === 1) {
      tree(43, 127, 0.9)
      tree(66, 132, 0.65)
      scroll(128, 103, 0.91)
    } else if (kind === 2) {
      palace(67, 131, 0.77)
      palace(142, 127, 0.57, 2)
      tree(110, 137, 0.7)
    } else {
      tree(39, 120, 0.8)
      tree(154, 132, 0.9)
      tree(114, 138, 0.62)
      scroll(93, 102, 0.8)
    }
  }
  function court(n: number) {
    const count = [0, 6, 7, 5, 5, 6][n]
    repeat(count, (i) => {
      const t = i / (count - 1)
      const x = 25 + t * 150,
        y = n === 2 || n === 4 ? 36 + 83 * t : 56 + 37 * Math.sin(t * Math.PI)
      at(x, y, n === 3 ? 1.05 : 0.82, () => {
        body('M-17 32L-11 0L-5 -6L-9 -20L9 -20L5 -6L13 1L17 32Z')
        path('M-10 -16H9M-10 0L9 17M-11 13L12 13M-8 19L-9 32M8 19L9 32M-4 -10H4')
        if (n === 5) body('M-12 -19L-6 -25L0 -34L6 -25L12 -19Z')
        else if (n === 4 || n === 1) crest(0, -23, 0.81)
        else path('M-17 -20H18M-5 -20V-28H5V-20', 2)
      })
    })
  }
  function column(x: number, y: number, s: number) {
    at(x, y, s, () => {
      body('M-14 0L-12 -8H-6V-79L-16 -88L-10 -97H10L16 -88L6 -79V-8H12L14 0Z')
      path('M-12 -88H12M-6 -79H6M-6 -8H6M0 -78V-8')
      repeat(6, (i) => path('M-6 ' + (-14 - i * 10) + 'l12 -7'))
    })
  }
  function coin(x: number, y: number, s: number) {
    at(x, y, s, () => {
      oval(0, 0, 34)
      oval(0, 0, 30, 30, '#666')
      body('M-11 -11H11V11H-11Z', dark)
      repeat(4, (i) => at(0, 0, 1, () => path('M-7 -16L-7 -23H7V-17H0V-20'), i * 90))
    })
  }
  function grain(x: number, y: number, s: number, r: number) {
    at(
      x,
      y,
      s,
      () => {
        path('M0 0V-77M0 -8Q-9 -30 -28 -33Q-22 -15 0 -8M0 -14Q20 -33 24 -44Q5 -40 0 -14')
        repeat(6, (i) =>
          at(0, -36 - i * 6, 1, () =>
            body('M0 0Q-11 -2 -10 -11Q-2 -9 0 0Q10 -2 9 -11Q2 -9 0 0Z', slate, 0.7),
          ),
        )
      },
      r,
    )
  }

  function paint() {
    switch (key) {
      case '青龙':
        return dragon()
      case '白虎':
        return whiteTiger()
      case '朱雀':
        return vermilion()
      case '玄武':
        return turtle(true)
      case '鳖':
        return turtle(false)
      case '天大将军':
        return general()
      case '织女':
        return maiden()
      case '北斗':
        return dipper()
      case '紫微垣':
      case '太微垣':
      case '天市垣':
        return terraces()
      case '天狼':
      case '天狗':
        return wolf(key === '天狼')
      case '孔雀':
      case '鸟喙':
      case '异雀':
      case '火鸟':
      case '鹤':
        return bird(key)
      case '金鱼':
      case '飞鱼':
        return fish(key === '飞鱼')
      case '弧矢':
        return archer()
      case '河鼓':
        body('M39 39Q100 11 167 39L165 113Q106 150 39 117Z')
        oval(103, 41, 64, 17, '#888')
        oval(103, 42, 53, 12, '#777')
        path('M40 107Q101 141 165 104M41 56Q104 94 166 56M18 45L65 110M181 44L138 115', 2)
        scroll(103, 89, 1.45)
        oval(17, 44, 6)
        oval(182, 43, 6)
        repeat(11, (i) => oval(46 + i * 11, 110 + 14 * Math.sin(i * 0.314), 1.6))
        return
      case '天船':
        body('M12 94Q78 115 188 79Q164 121 156 126L75 141L39 130Z')
        body('M91 94Q70 57 93 18Q105 63 170 78ZM81 94Q56 81 29 85Q61 57 75 29Z')
        path(
          'M90 10V104M23 108Q85 126 177 95M43 130Q93 134 160 112M92 41L147 82M87 66L125 86M48 74L78 58',
          1.45,
        )
        scroll(113, 118, 1, -12)
        return
      case '五车':
        cart(48, 61, 0.57)
        cart(138, 55, 0.61)
        cart(94, 90, 0.83)
        cart(44, 123, 0.59)
        cart(149, 132, 0.64)
        return
      case '车府':
        palace(104, 69, 0.88)
        cart(76, 109, 1.05)
        wheel(142, 111, 26)
        return
      case '轩辕':
        cart(91, 109, 1.13)
        crest(94, 31, 1.32)
        flag(143, 33, 0.4, 2, 23)
        return
      case '玉井':
        body('M24 74L109 18L175 79L99 141L28 102Z')
        body('M32 74L108 29L162 78L100 119Z', slate)
        oval(99, 74, 37, 26, dark)
        path('M42 93V32L156 40V91M100 36V78M44 38L155 46M25 86L100 131L174 84M100 119V141', 1.8)
        body('M88 68H111L107 86H92Z')
        return
      case '八谷':
        repeat(8, (i) =>
          grain(51 + i * 14, 134 - 9 * Math.sin(i), 1.05 + 0.16 * Math.sin(i * 2), -23 + i * 6.5),
        )
        return
      case '八魁':
        repeat(8, (i) =>
          at(
            100,
            80,
            1,
            () => {
              body('M0 -10L-11 -42L0 -68L10 -42Z')
              jewel(0, -43, 1)
            },
            i * 45,
          ),
        )
        wheel(100, 80, 19)
        return
      case '扶筐':
        body('M23 62Q105 48 178 62L152 132Q102 148 45 132Z')
        path('M45 68Q92 -44 159 67M52 67Q92 -29 153 67', 2)
        repeat(6, (i) =>
          path('M' + (28 + i * 3) + ' ' + (71 + 11 * i) + 'q65 13 ' + (145 - 6 * i) + ' 0'),
        )
        repeat(9, (i) => path('M' + (41 + i * 14) + ' 65l' + (13 - 3 * i) + ' 65'))
        return
      case '天仓':
        palace(98, 120, 1.54)
        grain(44, 130, 1, -15)
        grain(153, 134, 0.96, 15)
        return
      case '天囷':
        body('M46 50V119Q100 149 152 119V50ZM26 54L98 12L175 54Q95 87 26 54Z')
        repeat(9, (i) => path('M' + (53 + i * 12) + ' 67v50M99 19L' + (46 + i * 13) + ' 55'))
        path('M45 80Q92 112 153 80M46 107Q100 138 152 107', 2)
        return
      case '天厨':
        body(
          'M43 71L33 37L51 31L62 62H135L143 27L166 36L152 71L143 110L156 142H136L120 117L74 119L62 141H43L51 111Z',
        )
        oval(98, 65, 60, 13)
        scroll(99, 94, 1.63)
        path('M88 62C67 41 105 36 85 15M110 59Q121 39 105 33Q98 23 117 15', 1.4)
        return
      case '瓠瓜':
        body(
          'M94 31C64 20 46 47 74 65C23 72 47 145 100 139C161 136 164 79 124 66C147 29 117 19 94 31Z',
        )
        path(
          'M92 38C115 18 85 9 74 21Q67 29 76 30M71 64Q102 73 125 64M79 77Q38 113 94 132M115 32Q138 51 115 58',
        )
        scroll(107, 101, 1.1, -14)
        return
      case '天垒城':
        wall()
        palace(101, 108, 0.95, 2)
        return
      case '库楼':
        palace(55, 105, 0.77, 2)
        palace(135, 134, 1.01, 3)
        path('M28 117H89M25 127H86M82 80L130 74', 2)
        return
      case '传舍':
        repeat(4, (i) => palace(39 + i * 40, 132 - i * 25, 0.61))
        path('M19 142Q134 135 180 42')
        return
      case '离宫 (附室宿)':
        palace(99, 127, 1.37, 2)
        tree(37, 137, 0.95)
        tree(163, 133, 1.1)
        scroll(57, 42)
        return
      case '天社':
        body('M17 135L32 121H166L182 135ZM43 119L58 99H144L159 119ZM65 98L79 79H122L136 98Z')
        column(102, 82, 0.72)
        tree(47, 100, 0.81)
        tree(157, 102, 0.68)
        return
      case '南门':
        palace(43, 132, 0.74, 2)
        palace(156, 132, 0.74, 2)
        body('M49 49L92 20L107 20L151 49Q105 43 49 49Z')
        path('M42 65L159 65M56 50L146 50M72 120Q101 39 127 120', 2)
        return
      case '青丘':
        return landscape(1)
      case '天园':
        return landscape(2)
      case '天苑':
        return landscape(3)
      case '大陵':
        landscape(0)
        body('M67 144L74 98L96 87L117 98L122 144Z')
        path('M87 137V104H104V137')
        return
      case '三台':
        repeat(3, (i) => palace(42 + i * 55, 139 - i * 37, 0.73))
        path('M21 146H100V107H152V73H182', 2)
        return
      case '柱 (角宿)':
        repeat(4, (i) => column(40 + i * 41, 132 - i * 5, 0.82 + i * 0.08))
        path('M22 57L176 13', 2)
        return
      case '柱 (毕宿)':
        column(53, 131, 1)
        column(141, 131, 1.19)
        path('M27 57L173 38M30 67L172 48M17 137H181', 2)
        return
      case '杠 (附华盖)':
        at(30, 50, 1, () => column(0, 0, 1.54), 112)
        scroll(99, 56, 1.2, 21)
        return
      case '华盖':
        body('M16 74Q66 64 94 24L103 14L108 25Q131 60 184 74Q100 95 16 74Z')
        path('M99 15V143M29 74Q94 65 99 26Q107 65 170 73', 2)
        repeat(13, (i) => {
          const x = 22 + i * 13
          path('M' + x + ' 77v' + (21 + 12 * Math.cos(i * 0.52)))
          jewel(x, 98 + 12 * Math.cos(i * 0.52), 0.8)
        })
        return
      case '天弁':
        at(99, 77, 4, () => crest(0, 0))
        repeat(8, (i) => path('M' + (55 + 13 * i) + ' 103v' + (17 + 9 * (i % 2))))
        return
      case '贯索':
        repeat(11, (i) =>
          at(
            100 + 73 * Math.cos(i * 0.571),
            80 + 52 * Math.sin(i * 0.571),
            1,
            () => {
              oval(0, 0, 24, 9)
              oval(0, 0, 18, 4, dark)
            },
            90 + i * 32.73,
          ),
        )
        body('M84 76H118V105H84ZM91 75V53H110V75Z')
        jewel(101, 89, 1.35)
        return
      case '天钩':
        path('M36 22C32 83 93 143 145 123Q189 106 156 49L151 72', 13, pearl)
        path('M36 22C32 83 93 143 145 123Q189 106 156 49L151 72', 10, slate)
        body('M138 69L156 33L174 68L156 57Z')
        oval(36, 27, 15)
        oval(36, 27, 9, 9, dark)
        return
      case '天钱':
        coin(59, 68, 1.07)
        coin(145, 61, 0.98)
        coin(104, 108, 1.15)
        return
      case '天籥':
        at(
          50,
          111,
          1,
          () => {
            coin(0, 0, 1)
            body('M32 -5H144V33H131V8H118V22H104V8H32Z')
            path('M39 0H142')
          },
          -31,
        )
        return
      case '小斗':
        body('M17 96L34 51L95 61L172 40L181 53L104 77L78 122L37 131Z')
        oval(61, 75, 33, 17, dark)
        path('M18 96L68 108L95 67M66 108L75 121M101 68L171 48')
        return
      case '勾陈':
        court(1)
        return
      case '七公':
        court(2)
        return
      case '郎位':
        court(3)
        return
      case '诸王':
        court(4)
        return
      case '六甲':
        court(5)
        return
      case '天纪':
        wall()
        scroll(98, 60, 1.63)
        wheel(100, 80, 22)
        return
      case '天节':
        at(
          92,
          138,
          1,
          () => {
            column(0, 0, 1.12)
            flag(0, -104, 0.85, 1, 0)
          },
          -27,
        )
        return
      case '参旗':
        flag(88, 29, 0.83, 0, 10)
        flag(104, 44, 0.55, 1, -7)
        return
      case '右旗':
        flag(62, 38, 0.92, 2, -14)
        return
      case '左旗':
        at(177, 0, -1, () => flag(70, 34, 0.82, 1, -25), 0, 1)
        return
      case '座旗':
        flag(83, 28, 0.79, 3, 1)
        body('M35 142L56 121H128L157 142Z')
        scroll(96, 132)
        return
      case '九斿':
        flag(49, 24, 1.06, 1, 7)
        repeat(9, (i) => path('M' + (49 + i * 8) + ' 81q10 20 ' + (23 + i) + ' ' + (56 - i * 3)))
        return
      case '常陈':
        repeat(4, (i) => flag(24 + 35 * i, 78 - i * 15, 0.57, i, 9))
        return
      case '建':
        flag(53, 27, 0.91, 0, 0)
        column(42, 136, 0.86)
        column(131, 138, 0.53)
        return
      case '羽林军':
        repeat(3, (i) =>
          repeat(5, (j) =>
            at(36 + j * 31, 46 + i * 35, 0.49, () => {
              crest(0, 0)
              body('M-18 9H18V34L0 50L-18 34Z')
              path('M-25 49V-31L-29 -20H-21L-25 -31M0 14V45', 2)
            }),
          ),
        )
        return
      case '垒壁阵':
        wall()
        repeat(4, (i) => palace(37 + i * 41, 90 + i * 10, 0.52))
        return
      case '骑官':
        body(
          'M15 57L37 25L45 13L51 31L74 62L142 53L177 26L158 68L178 127L166 140L132 103L68 99L38 138L24 128L51 84L42 52Z',
        )
        path(
          'M32 31L49 45L25 63M50 31Q78 45 85 63L66 52M72 69L88 92L125 82L138 57M66 84L85 126L67 136M144 92L115 128L128 137',
        )
        oval(35, 39, 2, 2, pearl)
        flag(88, 22, 0.49, 1, -3)
        return
      case '军市':
        palace(106, 110, 1.07)
        flag(22, 40, 0.88, 0, 0)
        cart(124, 132, 0.54)
        return
      case '阁道':
        repeat(5, (i) => {
          const x = 28 + i * 35,
            y = 37 + i * 23
          path('M' + x + ' ' + (y - 24) + 'v51', 3)
          if (i < 4) body('M' + x + ' ' + y + 'l35 23v7l-35 -23Z')
        })
        path('M28 17L168 109M28 25L168 117', 1.3)
        return
      case '外屏':
        repeat(6, (i) =>
          at(22 + i * 26, 49 - 5 * i, 1, () => {
            const d = i % 2 ? -12 : 12
            body('M0 0l26 ' + d + 'v81l-26 ' + -d + 'Z')
            tree(13, 71 + d * 0.4, 0.46)
          }),
        )
        return
      case '天津':
        body('M10 121Q98 -17 190 110L177 127Q99 17 19 139Z')
        path('M9 108Q96 -33 191 99M29 84V113M56 61V88M86 42V74M117 43V72M144 54V83M171 75V107', 1.4)
        scroll(99, 117, 1.7)
        return
      case '雷电':
        body('M24 64Q4 43 36 39Q44 14 70 29Q103 6 119 32Q165 16 165 50Q190 52 178 76Z')
        body('M109 49L57 99L92 96L66 149L148 80L113 81L137 50Z', '#999')
        scroll(70, 48)
        return
      case '螣蛇':
      case '卷舌': {
        const d =
          key === '螣蛇'
            ? 'M24 139C97 105 4 62 103 103S194 21 139 38S143 106 165 80'
            : 'M78 133C186 114 120 9 69 44S90 112 105 83Q110 63 83 72'
        path(d, 18, pearl)
        path(d, 16, slate)
        path(d, 1, mid)
        if (key === '螣蛇') {
          fan(89, 95, 0.88, -35, 8, 54, 88)
          body('M147 82Q172 93 185 59L160 64Z')
          oval(172, 71, 2, 2, pearl)
          path('M179 64L193 46L192 40M193 46L197 46')
        } else {
          body('M37 135Q69 108 93 120L128 124Q93 147 37 135Z')
          scroll(118, 44, 0.68, 47)
        }
        return
      }
      case '九州殊口':
        body('M20 56L43 24L158 30L182 69L162 124L72 139L22 110Z')
        path('M69 26L60 136M118 28L128 128M24 60L177 66M22 98L170 91', 1.4)
        repeat(3, (i) =>
          repeat(3, (j) =>
            j === 1 && i === 1 ? palace(94, 88, 0.32) : jewel(46 + i * 49, 45 + 34 * j, 1),
          ),
        )
        return
      default:
        throw new Error('Missing celestial drawing: ' + key)
    }
  }
  c.save()
  c.lineCap = c.lineJoin = 'round'
  paint()
  // Gold setting at each catalogue anchor. Small knots preserve readability
  // across dense mansion groups without drawing extra constellation edges.
  for (const [x, y] of stars) {
    const r = stars.length > 17 ? 1.55 : 2.25
    oval(x, y, r, r, dark, 0.52)
    if (stars.length <= 10) jewel(x, y, 0.72)
  }
  c.restore()
}
