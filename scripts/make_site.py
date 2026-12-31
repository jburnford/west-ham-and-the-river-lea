"""Copy the public website out of docs/, leaving behind what only the building of the landscape needs.

    python3 scripts/make_site.py OUT     OUT must not exist yet

GitHub runs this on every push to main (.github/workflows/publish.yml). docs/data and the old panorama stay in the
repository: scripts/dump_scene.py opens the panorama to build the landscape. Readers never load them.
A new file in docs/data that readers do need goes in NEEDED."""
import re, shutil, sys
from pathlib import Path

DOCS = Path(__file__).resolve().parents[1] / 'docs'
NEEDED = {'bombed-1946.png', 'coal-traffic.json', 'factory-yards-atlas-2048.webp', 'factory-yards-atlas-4096.webp', 'sawmill-lots.json', 'wanstead.json', 'workhouse.json',
          *(f'tide-flood-{year}.{end}' for year in (1875, 1897, 1904, 1928) for end in ('json', 'bin.gz'))}
# Pages that readers no longer get, and where their old links lead now.
MOVED = {'panorama.html': 'world/', 'flood-demo.html': 'world/', 'drainage-connections.html': 'world/', 'factory-atlas.html': 'world/',
         'lower-lea-landscape.html': 'world/', 'lower-lea-region.html': 'maps/', 'lower-lea-marsh-evidence.html': 'about.html'}
PAGE = '''<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="robots" content="noindex" />
    <title>West Ham and the River Lea</title>
    <link rel="canonical" href="https://jimclifford.ca/west-ham-and-the-river-lea/{to}" />
    <meta http-equiv="refresh" content="0; url={to}" />
  </head>
  <body>
    <p>This page has moved. <a href="{to}">Go to West Ham and the River Lea</a>.</p>
  </body>
</html>
'''

# Visits to every page of jimclifford.ca are counted in one place. No cookies; https://www.goatcounter.com/help/privacy
COUNTER = '<script data-goatcounter="https://jimclifford.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>'


def left_out(path):
    parts = path.relative_to(DOCS).parts
    return parts[0] == 'data' and len(parts) > 1 and (len(parts) > 2 or parts[1] not in NEEDED)


def make(out):
    for name in NEEDED:
        assert (DOCS / 'data' / name).is_file(), f'docs/data/{name} is missing'
    # Every file of docs/data that a public script names outright must be on the list.
    for script in [*DOCS.glob('world/*.js'), *DOCS.glob('maps/*.js'), *DOCS.glob('1810/*.js')]:
        for name in re.findall(r"fetch\w*\((?:new URL\()?['`\"]\.\./data/([\w.-]+)['`\"]", script.read_text()):
            assert name in NEEDED, f'{script.name} loads docs/data/{name}: add it to NEEDED'
    shutil.copytree(DOCS, out, ignore=lambda folder, names: [n for n in names if (Path(folder) / n).is_file() and left_out(Path(folder) / n)
                                                              or Path(folder) == DOCS / 'data' and (Path(folder) / n).is_dir()])
    for name, to in MOVED.items():
        assert (DOCS / name).is_file(), name
        (out / name).write_text(PAGE.format(to=to))
    for page in out.rglob('*.html'):
        text = page.read_text()
        if page.relative_to(out).as_posix() in MOVED or 'name="google-site-verification"' in text[:200]:
            continue
        # 1810 has no </head>: its canonical link does as well.
        spot = re.search(r'</head>', text) or re.search(r'(?<=>)(?=<link rel="canonical")', text)
        assert spot, f'{page}: nowhere to put the visitor counter'
        page.write_text(text[:spot.start()] + COUNTER + text[spot.start():])
    files = [f for f in out.rglob('*') if f.is_file()]
    size = sum(f.stat().st_size for f in files) / 1e6
    print(f'{len(files)} files, {size:.0f} MB')
    assert size < 950, 'GitHub Pages allows 1 GB'


if __name__ == '__main__':
    make(Path(sys.argv[1]))
