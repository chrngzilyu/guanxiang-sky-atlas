"""Inspect real WebGL pixels on the night side of the Moon. Needs Playwright, Pillow and NumPy."""
from io import BytesIO
from pathlib import Path
import json
import math
import sys

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:4173/'
out = Path(__file__).resolve().parents[1] / 'local-recordings'
out.mkdir(exist_ok=True)
stats = {}
errors = []

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    page = browser.new_page(viewport={'width': 2240, 'height': 1260}, service_workers='block')
    page.set_default_timeout(10000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    page.goto(url)
    loc = page.locator
    loc('.guide').wait_for(state='attached')
    if loc('.overture button').is_visible(): loc('.overture button').click()
    loc('.guide').wait_for()
    loc('.location .place button:has-text("地球")').click()
    loc('.strip button:text("月球")').click()
    loc('.orbit[data-status="ready"]').wait_for()
    page.keyboard.press('h')
    loc('.orbit.clean').wait_for()

    def check(label, zoom=1):
        page.wait_for_timeout(240)
        clip = dict(x=640, y=150, width=960, height=960)
        png = page.screenshot(path=out/f'Moon-{label}.png', clip=clip)
        image = np.asarray(Image.open(BytesIO(png)).convert('RGB'))
        # Orthographic sphere normal in view space. Exclude 1% near the silhouette.
        y, x = np.mgrid[:960, :960]
        radius = 1260 * .345 * zoom
        x, y = (x + .5 - 480) / radius, (479.5 - y) / radius
        r2 = x*x + y*y
        z = np.sqrt(np.maximum(0, 1-r2))
        angle = (-.85*x + .55*y + .68*z) / math.hypot(.85, .55, .68)
        dark = image[(r2 < .98) & (angle < -.04)]
        bright = image[(r2 < .98) & (angle > .4)]
        stats[label] = dict(nightSamples=len(dark), nightPeak=int(dark.max()),
                            litNightPixels=int((dark.max(axis=1) > 2).sum()),
                            dayMean=round(float(bright.mean()), 1))

    check('full')
    page.mouse.move(1120, 630)
    page.mouse.wheel(0, -260)
    check('zoom', math.exp(.26))
    page.mouse.wheel(0, 260)
    page.mouse.down()
    page.mouse.move(1644, 680, steps=12)
    page.mouse.up()
    check('rotated')
    page.keyboard.press('h')
    loc('.strip').wait_for()
    page.keyboard.press('Escape')
    loc('.guide').wait_for()
    browser.close()

print(stats, errors)
(out/'moon.json').write_text(json.dumps(dict(url=url, views=stats, errors=errors), indent=2))
assert not errors
for view in stats.values():
    assert view['nightSamples'] > 5000 and view['litNightPixels'] == 0, view
    assert 60 < view['dayMean'] < 200, view
