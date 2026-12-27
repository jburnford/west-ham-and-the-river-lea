"""Write the assembled scene's raw buffers and materials for scripts/bake_tiles.mjs.

The scene is assembled by the browser (?export=1), so this serves docs/, opens it in headless Chromium, and
receives each buffer back over a local POST. Run through scripts/bake_world.sh, one tier at a time: two
full-quality browsers at once have crashed WSL.

    python3 scripts/dump_scene.py full .world-bake/full
"""
import asyncio
import functools
import http.server
import json
import sys
import threading
from pathlib import Path

from playwright.async_api import async_playwright

DOCS = Path(__file__).resolve().parents[1] / 'docs'


def server(out):
    class Handler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            left = int(self.headers['Content-Length'])
            with (out / Path(self.path).name).open('wb') as handle:
                while left > 0:
                    block = self.rfile.read(min(left, 1 << 20))
                    handle.write(block)
                    left -= len(block)
            self.send_response(204)
            self.end_headers()

    httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Handler, directory=DOCS))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd.server_address[1]


async def main():
    quality, out = sys.argv[1], Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    port = server(out)
    errors = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, args=[
            '--no-sandbox', '--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
            '--disable-accelerated-2d-canvas'])
        page = await browser.new_page(viewport={'width': 640, 'height': 400})
        page.set_default_timeout(1500000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        # The page reports a failed scene as a warning and stays open: stop rather than wait for it.
        page.on('console', lambda m: errors.append(m.text) if ' unavailable:' in m.text else None)
        await page.goto(f'http://127.0.0.1:{port}/panorama.html?export=1&quality={quality}')
        while not await page.evaluate('window.panoramaReview?.ready === true && Boolean(window.sceneExport)'):
            if errors:
                raise SystemExit('Page errors:\n  ' + '\n  '.join(errors))
            await asyncio.sleep(1)
        result = await page.evaluate("""() => window.sceneExport.dump(async (name, blob) => {
            const r = await fetch('/' + name, { method: 'POST', body: blob });
            if (!r.ok) throw Error('dump failed: ' + name);
        })""")
        await browser.close()
    if errors:
        raise SystemExit('Page errors:\n  ' + '\n  '.join(errors))
    (out / 'scene.json').write_text(json.dumps(result))
    print(f'{quality}: {len(result["records"])} meshes, {len(result["materials"])} materials')


asyncio.run(main())
