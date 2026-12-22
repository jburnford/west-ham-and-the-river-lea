"""Walk in the streamed world as a phone reader would. Needs docs/ served.

    python3 scripts/check_world_walking.py http://127.0.0.1:4390/world/ [OUTDIR for screenshots]
"""
import asyncio
import sys
from pathlib import Path

from playwright.async_api import async_playwright

URL, OUT = sys.argv[1], Path(sys.argv[2]) if len(sys.argv) > 2 else None
READY = "document.body.classList.contains('is-ready') && worldReview.stats()"
FEET = 'worldReview.walker.feet()'


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, args=[
            '--no-sandbox', '--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        context = await browser.new_context(viewport={'width': 390, 'height': 760}, is_mobile=True, has_touch=True)
        page = await context.new_page()
        page.set_default_timeout(60000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))

        async def shot(name):
            if OUT:
                OUT.mkdir(parents=True, exist_ok=True)
                await page.wait_for_function('worldReview.stats().waiting===0', polling=300)
                await page.wait_for_timeout(1200)
                await page.screenshot(path=OUT / f'{name}.png')

        async def hold(direction, ms):
            await page.evaluate("d=>document.querySelector(`[data-move=${d}]`).dispatchEvent(new PointerEvent('pointerdown',{button:0,pointerId:1,bubbles:true}))", direction)
            await page.wait_for_timeout(ms)
            await page.evaluate("d=>document.querySelector(`[data-move=${d}]`).dispatchEvent(new PointerEvent('pointercancel',{pointerId:1,bubbles:true}))", direction)

        await page.goto(URL)
        await page.wait_for_function(READY, polling=200)
        assert await page.evaluate('worldReview.walker.mode') == 'fly', 'should open flying'
        await page.evaluate("HTMLElement.prototype.setPointerCapture=()=>{}")
        await page.evaluate("document.querySelector('#explore').open=true")
        await page.tap('#walk')
        await page.wait_for_function("worldReview.walker.mode==='walk'", polling=100)
        print('landed at', [round(v, 1) for v in await page.evaluate(FEET)])
        await shot('landed')

        # Face the pumping station from the south and walk at it: the wall must hold.
        await page.evaluate('worldReview.goWalking(-183, 45, null, {yaw: 0, pitch: 4})')
        await page.wait_for_function(f"Math.abs({FEET}[2]-45)<12", polling=100)
        start = await page.evaluate(FEET)
        await hold('forward', 25000)
        end = await page.evaluate(FEET)
        print('walked north from', [round(v, 1) for v in start], 'to', [round(v, 1) for v in end])
        assert end[2] < start[2] - 2, 'did not move'
        assert end[2] > -5, 'went into the pumping station'
        await shot('at-the-wall')

        await page.evaluate("(()=>{const s=document.querySelector('#destination');s.value='sewer-bridge';s.dispatchEvent(new Event('change'))})()")
        await page.wait_for_function(f"Math.hypot({FEET}[0],{FEET}[2])<8", polling=100)
        feet = await page.evaluate(FEET)
        assert 6 < feet[1] < 8.5, feet
        await shot('bridge')

        # A crash while walking brings the reader back on foot in the same place.
        await page.wait_for_timeout(1500)
        await page.evaluate("addEventListener('pagehide', () => sessionStorage.setItem('world-open', 'true'))")
        await page.goto(URL)
        await page.wait_for_function(READY, polling=200)
        await page.wait_for_function("worldReview.walker.mode==='walk'", polling=100)
        again = await page.evaluate(FEET)
        assert abs(again[1] - feet[1]) < 0.3, (feet, again)
        await page.evaluate("document.querySelector('#fly').click()")
        assert await page.evaluate('worldReview.walker.world()[1]') > feet[1] + 40
        assert not errors, errors
        print('bridge, crash recovery and take-off work')
        await browser.close()


asyncio.run(main())
