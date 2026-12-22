"""Break the streamed world on purpose and check that it recovers. Needs docs/ served; browser run, so not in npm test.

    python3 scripts/check_world_recovery.py http://127.0.0.1:4390/world/
"""
import asyncio
import sys

from playwright.async_api import async_playwright

URL = sys.argv[1]
READY = "document.body.classList.contains('is-ready') && worldReview.stats()"


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, args=[
            '--no-sandbox', '--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        context = await browser.new_context(viewport={'width': 390, 'height': 700}, is_mobile=True, has_touch=True)
        page = await context.new_page()
        page.set_default_timeout(90000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))

        # One request in five fails: the page must still open, with no hole and no error.
        count = {'n': 0, 'failed': 0}

        async def flaky(route):
            count['n'] += 1
            if count['n'] % 5 == 0:
                count['failed'] += 1
                await route.abort()
            else:
                await route.continue_()
        await page.route('**/*.glb.bin', flaky)
        await page.goto(URL + '?view=three-mills')
        await page.wait_for_function(READY, polling=200)
        await page.wait_for_function('worldReview.stats().waiting===0', polling=300)
        print('flaky network: opened;', count['failed'], 'of', count['n'], 'tile requests were dropped')
        await page.unroute('**/*.glb.bin')

        # The device takes the graphics context away: same place, lighter settings, no reload.
        before = await page.evaluate('({...worldReview.state, tier: worldReview.stats().tier})')
        await page.evaluate("worldReview.engine.renderer.getContext().getExtension('WEBGL_lose_context').loseContext()")
        await page.wait_for_function("!document.body.classList.contains('is-ready')", polling=20)
        await page.wait_for_function(READY, polling=200)
        after = await page.evaluate('({...worldReview.state, tier: worldReview.stats().tier})')
        assert (before['tier'], after['tier']) == ('phone', 'light'), (before, after)
        assert abs(before['yaw'] - after['yaw']) < 0.01
        print('lost context: rebuilt in place,', before['tier'], '->', after['tier'])

        # A killed page never runs pagehide. The next load in the tab starts lighter, where the reader was.
        await page.wait_for_timeout(1300)
        await page.evaluate("addEventListener('pagehide', () => sessionStorage.setItem('world-open', 'true'))")
        await page.goto(URL)
        await page.wait_for_function(READY, polling=200)
        killed = await page.evaluate('({...worldReview.state, tier: worldReview.stats().tier, crashed: worldReview.crashed})')
        assert killed['crashed'] and killed['tier'] == 'light' and abs(killed['yaw'] - after['yaw']) < 0.01, killed
        print('after a crash: reopened at the same view on', killed['tier'])

        # An ordinary reload goes back to normal.
        await page.goto(URL)
        await page.wait_for_function(READY, polling=200)
        assert await page.evaluate('worldReview.stats().tier') == 'phone'

        # Tide and flood drive one water level.
        lift = "(()=>{let y;worldReview.engine.scene.traverse(o=>{if(o.userData.group?.shared==='tidalWater'&&!o.userData.group.fixedLevel)y=o.position.y-o.userData.still});return y})()"
        await page.evaluate("(()=>{const t=document.querySelector('#tide-level');t.value=100;t.dispatchEvent(new Event('input'))})()")
        high = await page.evaluate(lift)
        assert abs(high - 3.578) < 0.02, high
        await page.evaluate("document.querySelector('#flood').click()")
        await page.wait_for_selector('.landscape-flood-panel')
        await page.evaluate("landscapeFloodReview.setMode('connected');landscapeFloodReview.setLevel(4)")
        flooded = await page.evaluate(lift)
        assert abs(flooded - (4 - 1.83544 + 2)) < 0.02, flooded
        await page.evaluate("document.querySelector('.flood-close').click()")
        assert abs(await page.evaluate(lift) - high) < 0.001
        print('tide and flood: one water level, restored when the flood closes')
        assert not errors, errors
        await browser.close()


asyncio.run(main())
