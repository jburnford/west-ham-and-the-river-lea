"""Render the home page's pictures from the streamed world: the opening view and one for each story.

    python3 scripts/render_home.py [id ...]     (opening, opening-tall, river, pumping, gas, homes, north, mill)
Needs docs/ served on 4390. One browser at a time; about a minute a picture.
"""
import asyncio
import io
import sys
from pathlib import Path

from PIL import Image
from playwright.async_api import async_playwright

URL = 'http://127.0.0.1:4390/world/?quality=full&names=off'
OUT = Path(__file__).resolve().parents[1] / 'docs/home'
OPENING = {'position': [70, 110, 130], 'target': [-185, 0, -13], 'fov': 62}


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=[
            '--no-sandbox', '--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        page = await browser.new_page(viewport={'width': 240, 'height': 150})
        page.set_default_timeout(400000)
        await page.goto(URL)
        await page.wait_for_function("document.body.classList.contains('is-ready')", polling=300)
        await page.add_style_tag(content='.stage>*:not(#view),#poster{display:none!important}')
        stories = await page.evaluate("import('./stories.js').then(m=>m.STORIES.map(s=>[s.id,s.picture||s.pose]))")
        jobs = [('opening', OPENING, (1920, 1200)), ('opening-tall', OPENING, (900, 1200))]
        jobs += [(name, pose, (1200, 750)) for name, pose in stories]
        for name, pose, (width, height) in jobs:
            if sys.argv[1:] and name not in sys.argv[1:]:
                continue
            # Every arriving tile redraws the view, slowly in software: draw nothing until all have come.
            await page.evaluate('(()=>{const r=worldReview.engine.renderer;r.full??=r.render;r.render=()=>{}})()')
            await page.evaluate('v=>worldReview.travel(v)', pose)
            await page.wait_for_timeout(2000)
            await page.wait_for_function('worldReview.stats().waiting===0', polling=300)
            await page.wait_for_timeout(1500)
            await page.evaluate('(()=>{const r=worldReview.engine.renderer;r.render=r.full})()')
            await page.set_viewport_size({'width': width, 'height': height})
            await page.evaluate('worldReview.engine.renderer.shadowMap.needsUpdate=true')
            await page.evaluate('worldReview.engine.invalidate()')
            await page.wait_for_timeout(4000)
            shot = Image.open(io.BytesIO(await page.screenshot())).convert('RGB')
            shot.save(OUT / f'{name}.webp', quality=80, method=6)
            print(name, (OUT / f'{name}.webp').stat().st_size // 1024, 'KB', flush=True)
        await browser.close()


asyncio.run(main())
