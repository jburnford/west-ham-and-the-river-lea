"""Images for the streamed world: baked contact shading, the river-bed depth, the mud and the small material maps.

    python3 scripts/bake_world_images.py .world-bake docs/world/data

Writes hashed WebP files and images.json, which bake_tiles.mjs folds into world.json.
"""
import hashlib
import io
import json
import sys
from pathlib import Path

from PIL import Image

DOCS = Path(__file__).resolve().parents[1] / 'docs'
source, target = Path(sys.argv[1]) / 'full', Path(sys.argv[2])
target.mkdir(parents=True, exist_ok=True)
names = {}


def write(name, image, **options):
    buffer = io.BytesIO()
    image.save(buffer, 'WEBP', method=6, **options)
    data = buffer.getvalue()
    file = f'{name}.{hashlib.sha256(data).hexdigest()[:10]}.webp'
    (target / file).write_bytes(data)
    names[name] = file


contact = Image.open(source / 'contact.png').convert('RGB')
write('contact-2048', contact, quality=88)
write('contact-1024', contact.resize((1024, 1024), Image.LANCZOS), quality=88)

# Only the depth channel is read by the water; half resolution is finer than the ripple it drives.
meta = json.loads((DOCS / 'data/river-terrain.json').read_text())
size = (meta['width'], meta['height'])
bed = Image.frombytes('RGBA', size, (DOCS / 'data' / meta['propertyFile']).read_bytes()).getchannel('R')
write('bed', bed.resize((size[0] // 2, size[1] // 2), Image.BOX).convert('RGB'), quality=92)

mud = Image.open(DOCS / 'assets/textures/tidal-mud-v1.png').convert('RGB')
write('mud', mud.resize((1024, 1024), Image.LANCZOS), quality=88)
tiers = [source.parent / tier for tier in ('full', 'lite')]
used = {m[k]['file']: tier for tier in tiers for m in json.loads((tier / 'scene.json').read_text())['materials'] for k in ('map', 'bump') if m.get(k) and 'file' in m[k]}
for path in sorted(tier / file for file, tier in used.items()):
    image = Image.open(path)
    write(path.stem, image if image.getextrema()[-1][0] < 255 else image.convert('RGB'), quality=90)
(target / 'images.json').write_text(json.dumps(names))
print({n: (target / f).stat().st_size for n, f in names.items()})
