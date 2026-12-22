"""Photograph the formed paths from above and at a walker's eye height.

    python3 scripts/review_paths.py OUTDIR [URL]
"""
import asyncio
import sys
from pathlib import Path

from playwright.async_api import async_playwright

OUT, URL = Path(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else 'http://127.0.0.1:4390/world/'
# name: position, target. y is the eye's height.
AIR = {
    'long-wall-air': ([-20, 45, 330], [-130, 0, 180]),
    'short-wall-air': ([-500, 45, 160], [-565, 0, 40]),
    'sewer-track-air': ([-75, 32, 40], [-45, 3, -15]),
}
WALK = {  # name: x, z, height, look towards
    'long-wall-walk': (-118, 211, 3.1, (-88, 149)),
    'short-wall-walk': (-552, 100, 2.95, (-551, 160)),
    'photo-join-walk': (-616, -128, 2.4, (-613, -100)),
    'sewer-foot-walk': (-41, 40, 3.5, (-46, 0)),
}


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, args=[
            '--no-sandbox', '--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        page = await browser.new_page(viewport={'width': 1000, 'height': 620})
        page.set_default_timeout(240000)
        page.on('pageerror', lambda e: print('PAGE ERROR', str(e)[:300]))
        await page.goto(URL)
        await page.wait_for_function("document.body.classList.contains('is-ready')", polling=300)
        await page.add_style_tag(content='header,.panel,.move,.tools{display:none!important}')

        async def shot(name):
            await page.wait_for_function('worldReview.stats().waiting===0', polling=300)
            await page.wait_for_timeout(1500)
            await page.screenshot(path=OUT / f'{name}.png', timeout=240000)
            print(name, flush=True)
        for name, (position, target) in AIR.items():
            await page.evaluate('([position,target])=>worldReview.travel({position,target,fov:60})', [position, target])
            await shot(name)
        for name, (x, z, y, (tx, tz)) in WALK.items():
            await page.evaluate("""async ([x,z,y,tx,tz])=>{
                await worldReview.goWalking(x,z,y,{yaw:Math.atan2(tx-x,-(tz-z))*180/Math.PI,pitch:-6,fov:62})}""", [x, z, y, tx, tz])
            print(name, 'feet', await page.evaluate('worldReview.walker.feet()'))
            await shot(name)
        await browser.close()


asyncio.run(main())
