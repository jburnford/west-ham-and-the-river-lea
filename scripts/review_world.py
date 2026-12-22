"""Open the streamed world headlessly, record its memory and drawing cost, and save views.

    python3 scripts/review_world.py OUTDIR [--phone] [--views=abbey,three-mills] [--flood] [--url=http://...]
One browser at a time (WSL has crashed with two).
"""
import asyncio
import json
import sys
from pathlib import Path

from playwright.async_api import async_playwright


def arg(name, default=None):
    return next((a.split('=', 1)[1] for a in sys.argv if a.startswith(f'--{name}=')), default)


async def main():
    out, phone = Path(sys.argv[1]), '--phone' in sys.argv
    out.mkdir(parents=True, exist_ok=True)
    url = arg('url', 'http://127.0.0.1:4390/world/')
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, args=[
            '--no-sandbox', '--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
            '--enable-precise-memory-info', '--disable-accelerated-2d-canvas'])
        context = await browser.new_context(
            viewport={'width': 390, 'height': 844} if phone else {'width': 1280, 'height': 720},
            device_scale_factor=2 if phone else 1, is_mobile=phone, has_touch=phone)
        await context.add_init_script(
            'window.__peak=0;setInterval(()=>{window.__peak=Math.max(window.__peak,performance.memory.usedJSHeapSize/1e6)},100)')
        page = await context.new_page()
        page.set_default_timeout(240000)
        page.on('pageerror', lambda e: print('PAGE ERROR', str(e)[:400]))
        page.on('console', lambda m: print('console', m.type, m.text[:700]) if m.type in ('error', 'warning') else None)
        cdp = await context.new_cdp_session(page)
        await page.goto(url)
        await page.wait_for_function("document.body.classList.contains('is-ready')||document.querySelector('.is-stalled')", polling=200)
        print('ready after', await page.evaluate('Math.round(performance.now())'), 'ms', await page.evaluate('JSON.stringify(worldReview.stats())'))

        async def settle(name):
            await page.wait_for_function('worldReview.stats().waiting===0', polling=300)
            await page.wait_for_timeout(1500)
            await page.screenshot(path=out / f'{name}.png')
            print(name, await page.evaluate('JSON.stringify(worldReview.stats())'))

        await settle('opening')
        for view in filter(None, arg('views', '').split(',')):
            await page.evaluate("(v)=>{const s=document.querySelector('#destination');s.value=v;s.dispatchEvent(new Event('change'))}", view)
            await settle(view)
        if '--flood' in sys.argv:
            await page.evaluate("document.querySelector('#flood').click()")
            await page.wait_for_selector('.landscape-flood-panel')
            await settle('flood')
            await page.evaluate("document.querySelector('.flood-close').click()")
            await settle('flood-closed')
        await cdp.send('HeapProfiler.collectGarbage')
        await page.wait_for_timeout(800)
        print(json.dumps(await page.evaluate('({peakHeapMB:Math.round(__peak),heapMB:Math.round(performance.memory.usedJSHeapSize/1e6)})')))
        await browser.close()


asyncio.run(main())
