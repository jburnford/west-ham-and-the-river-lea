#!/usr/bin/env python3
"""Surfaces and sky for the smoky look of the world (docs/world/smoky.js).

Sources are CC0 photographs from polyhaven.com, 1K JPG (2K HDR for the sky), kept outside the repository:
yellow_brick, roof_slates_03, weathered_planks, grass_ground, dirt, gravel_floor_03, snow_field_puresky.
Colour maps are evened out and stripped of most of their own tint, because each building carries its colour from the
palette. Usage: build_smoky_surfaces.py SOURCE_FOLDER
"""
import sys, json
from pathlib import Path
import cv2
import numpy as np

SRC, OUT = Path(sys.argv[1]), Path(__file__).parent.parent / 'docs/assets/smoky'
OUT.mkdir(parents=True, exist_ok=True)
linear = lambda im: np.where(im <= 0.04045, im / 12.92, ((im + 0.055) / 1.055) ** 2.4)
srgb = lambda v: np.where(v <= 0.0031308, v * 12.92, 1.055 * np.clip(v, 0, 1) ** (1 / 2.4) - 0.055)


def save(name, image, quality):
    for size, tag in ((image.shape[1], ''), (image.shape[1] // 2, '-half')):
        im = cv2.resize(image, (size, size * image.shape[0] // image.shape[1]), interpolation=cv2.INTER_AREA)
        cv2.imwrite(str(OUT / f'{name}{tag}.webp'), im, [cv2.IMWRITE_WEBP_QUALITY, quality])


def even(im, sigma, amount):
    """Takes out broad light and dark patches, which would show as a repeat. Wraps at the edges."""
    pad = cv2.copyMakeBorder(im, 300, 300, 300, 300, cv2.BORDER_WRAP)
    low = cv2.GaussianBlur(pad, (0, 0), sigma)[300:-300, 300:-300]
    return im * (im.mean((0, 1)) / np.maximum(low, 1e-3)) ** amount


def surface(name, source, tint, mean=0.36, crop=None, contrast=1.0, flatten=0.8):
    colour = linear(cv2.imread(str(SRC / f'{source}_Diffuse.jpg')) / 255.0).astype(np.float32)
    normal = cv2.imread(str(SRC / f'{source}_nor_gl.jpg'))
    if crop:
        colour, normal = colour[crop[0] : crop[1]], normal[crop[0] : crop[1]]
        colour, normal = (cv2.resize(im, (1024, 1024), interpolation=cv2.INTER_CUBIC) for im in (colour, normal))
    colour = even(np.maximum(colour, 0), 90, flatten)
    average = colour.mean((0, 1))
    colour = colour / average**tint  # tint 1 removes the overall hue, keeping brick to brick differences
    light = colour.mean(2, keepdims=True)
    colour *= (light / light.mean()) ** (contrast - 1)
    colour *= mean / colour.mean()
    save(name, (srgb(colour) * 255).round().astype(np.uint8), 80)
    save(f'{name}-normal', normal, 82)


def slate_rows():
    """Whole courses below the ridge: the ridge itself would repeat up every roof."""
    im = cv2.imread(str(SRC / 'roof_slates_03_Diffuse.jpg'), 0).astype(np.float32)
    edge = np.abs(np.diff(im, axis=0)).mean(1)[100:]
    edge -= edge.mean()
    score = [(edge[:-k] * edge[k:]).mean() for k in range(20, 60)]
    course = 20 + int(np.argmax(score))
    best = max(range(2 * (700 // course // 2), 860 // course), key=lambda n: (edge[: -n * course] * edge[n * course :]).mean())
    return 110, 110 + best * course


crop = slate_rows()
surface('brick', 'yellow_brick', 0.9, contrast=0.9)
surface('slate', 'roof_slates_03', 1.0, crop=crop, contrast=1.15)
surface('planks', 'weathered_planks', 1.0, contrast=0.9)
surface('grass', 'grass_ground', 0.0, mean=0.075, contrast=1.35)
surface('earth', 'dirt', 0.9, contrast=1.25)
surface('ash', 'gravel_floor_03', 0.6, mean=0.105, contrast=1.1)

# The sky: the photograph's clouds, sinking into the same haze that covers the distance (HAZE, GLOW in smoky.js).
sky = cv2.imread(str(SRC / 'sky.hdr'), -1)[..., ::-1]
h, w = sky.shape[:2]
sky = sky / np.median(sky) * 0.50
sky = sky.mean(2, keepdims=True) * 0.35 + sky * 0.65  # smoke takes the blue out
sky = np.where(sky > 0.7, 0.7 + (1 - np.exp(-(sky - 0.7) / 0.5)) * 0.3, sky)
latitude = (0.5 - (np.arange(h) + 0.5) / h)[:, None] * np.pi
longitude = ((np.arange(w) + 0.5) / w - 0.5)[None] * 2 * np.pi
y = np.repeat(np.sin(latitude), w, 1)
d = np.stack([np.cos(latitude) * np.cos(longitude), y, np.cos(latitude) * np.sin(longitude)], 2)
SUN = np.array([0.68, 0.375, 0.63])
SUN /= np.linalg.norm(SUN)
HAZE, GLOW = np.array([0.395, 0.385, 0.36]), np.array([0.70, 0.635, 0.52])
sun = np.maximum(d @ SUN, 0)[..., None]
haze = HAZE + (GLOW - HAZE) * (0.6 * sun**6 + 0.25 * sun**2)
veil = np.clip(np.exp(-np.maximum(y, 0) * 6.5), 0, 1)[..., None] * 0.97
veil = np.where(y[..., None] <= 0, 1, veil)
seen = np.clip(sky * np.array([1.02, 1.0, 0.96]) * (1 - veil) + haze * veil, 0, 1)
save('sky', (srgb(seen[..., ::-1]) * 255).round().astype(np.uint8), 88)
# What lights the ground from below is dark earth, brick and water, not haze.
under = np.clip(-y * 5, 0, 1)[..., None]
lit = seen * (1 - under) + np.array([0.085, 0.078, 0.062]) * under
lit = cv2.resize(lit[..., ::-1], (256, 128), interpolation=cv2.INTER_AREA)
cv2.imwrite(str(OUT / 'sky-light.webp'), (srgb(lit) * 255).round().astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 92])
(OUT / 'sources.json').write_text(
    json.dumps(
        {
            'licence': 'CC0, polyhaven.com',
            'assets': ['yellow_brick', 'roof_slates_03', 'weathered_planks', 'grass_ground', 'dirt', 'gravel_floor_03', 'snow_field_puresky'],
            'slateHeightMetres': round(3 * (crop[1] - crop[0]) / 1024, 4),
            'note': 'Modern photographs used as materials. They are not pictures of West Ham.',
        },
        indent=2,
    )
    + '\n'
)
print(crop)
