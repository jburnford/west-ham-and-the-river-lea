"""Follow the tracks of Stratford and Temple Mills on the five-foot plan: data/maps/stratford-yard-tracks.json.

The plan draws both rails of every track, 4 ft 8½ in apart. From a sure start the follower steps a metre at a time, keeping
one drawn rail under each side, until the rails end or run into a track already followed. In close-set sidings it also
follows the space between two tracks; that is wider than the gauge, so the distance between the drawn rails tells the two
apart (gauged). The hand-read register
data/maps/stratford-yards-1893.txt then says what is not a track, and adds what the follower missed.

    python3 scripts/trace_stratford_yards.py            # about a minute
    python3 scripts/trace_stratford_yards.py west       # the lines and goods yards from Hackney Wick to Poplar
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from numba import njit
from scipy.ndimage import map_coordinates, median_filter

import factory_map_sources as F

ROOT = Path(__file__).resolve().parents[1]
BOXES = {"stratford": (-1900, -3260, -60, -850), "west": (-2250, -1500, -350, 2960), "blackwall": (-380, 2330, 100, 2960)}  # x0, z0, x1, z1
PLACE = sys.argv[1] if len(sys.argv) > 1 else "stratford"
BOX = BOXES[PLACE]
PX = 0.25  # metres to a sample
HALF = 0.72  # from the middle of a track to its rails
OUT = ROOT / f"data/maps/{PLACE}-yard-tracks.json"
TURNS = 90
WIDEST = 1.68  # metres between the drawn rails of a track, centre to centre; the space between tracks measures 1.75 to 2.2


def ink(b):
    """How dark the plan's line work is, 0 to 1, against the paper or building tint around it."""
    m, _, to_pixel = F.mosaic((b[0] - 5, b[1] - 5, b[2] + 5, b[3] + 5), 18)
    nx, nz = round((b[2] - b[0]) / PX), round((b[3] - b[1]) / PX)
    x, z = np.meshgrid(b[0] + (np.arange(nx) + 0.5) * PX, b[1] + (np.arange(nz) + 0.5) * PX)
    p = np.asarray(to_pixel(np.column_stack([x.ravel(), z.ravel()]))).reshape(nz, nx, 2).astype(np.float32)
    grey = cv2.cvtColor(m, cv2.COLOR_RGB2GRAY).astype(np.float32)
    im = cv2.remap(grey, p[..., 0], p[..., 1], cv2.INTER_CUBIC)
    paper = cv2.blur(cv2.dilate(im, np.ones((9, 9))), (25, 25))
    return np.clip((paper - im - 12) / 90, 0, 1).astype(np.float32)


def block(b):
    pad = 8
    im = ink((b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad))
    best, turn = np.zeros_like(im), np.zeros(im.shape, np.uint8)
    n, c = 33, 16  # 8 m of line
    for k in range(TURNS):
        a = np.pi * k / TURNS
        u, v = (np.cos(a), np.sin(a)), (-np.sin(a), np.cos(a))
        line = np.zeros((n, n), np.float32)
        cv2.line(line, *[tuple(int(round((c + s * 15 * w) * 16)) for w in u) for s in (-1, 1)], 1, 1, cv2.LINE_AA, 4)
        along = cv2.filter2D(im, -1, line / line.sum())
        shift = lambda o: cv2.warpAffine(along, np.float32([[1, 0, v[0] * o / PX], [0, 1, v[1] * o / PX]]), im.shape[::-1], flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
        r = np.minimum(shift(HALF), shift(-HALF)) - 0.8 * along
        m = r > best
        best[m], turn[m] = r[m], k
    q = round(pad / PX)
    return im[q:-q, q:-q], best[q:-q, q:-q], turn[q:-q, q:-q]


@njit(cache=True)
def at(im, x, y):
    i, j = int(np.floor(y)), int(np.floor(x))
    if i < 0 or j < 0 or i >= im.shape[0] - 1 or j >= im.shape[1] - 1:
        return 0.0
    f, g = y - i, x - j
    return (im[i, j] * (1 - g) + im[i, j + 1] * g) * (1 - f) + (im[i + 1, j] * (1 - g) + im[i + 1, j + 1] * g) * f


@njit(cache=True)
def score(im, x, y, a, reach):
    """Both rails dark and the middle clear, over a short length ahead (samples)."""
    c, s, h = np.cos(a), np.sin(a), HALF / PX
    left = right = middle = 0.0
    n = 0
    for t in range(-4, reach + 1):
        px, py = x + c * t, y + s * t
        left += at(im, px - s * h, py + c * h)
        right += at(im, px + s * h, py - c * h)
        middle += at(im, px, py)
        n += 1
    return (min(left, right) - 0.7 * middle) / n


@njit(cache=True)
def follow(im, mine, x, y, a, floor, patience):
    """Walk from a start; returns the points and the number of the track it ran into, if any."""
    out = np.zeros((20000, 3))
    count, poor, hit, bend = 0, 0.0, 0, 0.0
    step = 4.0  # a metre
    while count < 20000:
        best, bx, by, ba = -9.0, x, y, a
        for i in range(-6, 7):
            turn = a + bend + i * 0.006
            nx, ny = x + step * np.cos(turn), y + step * np.sin(turn)
            for j in range(-2, 3):
                o = j * 0.25
                qx, qy = nx - np.sin(turn) * o, ny + np.cos(turn) * o
                v = score(im, qx, qy, turn, 24) - 0.0012 * i * i - 0.012 * j * j
                if v > best:
                    best, bx, by, ba = v, qx, qy, turn
        poor = poor + 1 if best < floor else max(0.0, poor - 2)
        if poor > patience:
            count = max(0, count - int(poor) + 1)
            break
        bend = 0.75 * bend + 0.25 * min(0.02, max(-0.02, ba - a))
        x, y, a = bx, by, ba
        i, j = int(y), int(x)
        if i < 1 or j < 1 or i >= im.shape[0] - 1 or j >= im.shape[1] - 1:
            break
        out[count] = (x, y, a)
        count += 1
        if mine[i, j] > 0:
            hit += 1
            if hit > 10:  # ten metres within half a metre of another track: it has joined it
                break
        else:
            hit = 0
    return out[:count], hit > 10


def main():
    x0, z0, x1, z1 = BOX
    size = 220
    boxes = [(x, z, min(x + size, x1), min(z + size, z1)) for z in range(z0, z1, size) for x in range(x0, x1, size)]
    shape = (round((z1 - z0) / PX), round((x1 - x0) / PX))
    im, best, turn = np.zeros(shape, np.float32), np.zeros(shape, np.float32), np.zeros(shape, np.uint8)
    cv2.setNumThreads(1)
    with ProcessPoolExecutor(10) as pool:
        for b, parts in zip(boxes, pool.map(block, boxes)):
            i, j = round((b[1] - z0) / PX), round((b[0] - x0) / PX)
            for whole, part in zip((im, best, turn), parts):
                whole[i:i + part.shape[0], j:j + part.shape[1]] = part
    np.savez(ROOT / f".perf/yard-ink-{PLACE}.npz", im=im, best=best, turn=turn)
    tracks = [q for t in trace(im, best, turn) for q in gauged(im, t)]
    OUT.write_text(json.dumps({"box": BOX, "tracks": tracks}))
    print(len(tracks), "tracks", round(sum(np.hypot(*np.diff(np.array(t), axis=0).T).sum() for t in tracks) / 1000, 1), "km")


def trace(im, best, turn, floor=0.13, start=0.3, least=22):
    peak = (best >= cv2.dilate(best, np.ones((3, 3)))) & (best > start)
    seeds = np.argwhere(peak)
    seeds = seeds[np.argsort(-best[peak])]
    mine = np.zeros(im.shape, np.uint8)
    tracks = []
    for i, j in seeds:
        if mine[max(0, i - 3):i + 4, max(0, j - 3):j + 4].any():
            continue
        a = np.pi * turn[i, j] / TURNS
        ahead, _ = follow(im, mine, float(j), float(i), a, floor, 9)
        back, _ = follow(im, mine, float(j), float(i), a + np.pi, floor, 9)
        p = np.concatenate([back[::-1, :2], [[j, i]], ahead[:, :2]])
        if len(p) < least:
            cv2.polylines(mine, [np.round(p * 16).astype(np.int32)], False, 1, 3, 8, 4)
            continue
        cv2.polylines(mine, [np.round(p * 16).astype(np.int32)], False, 1, 4, 8, 4)
        for _ in range(4):
            p[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
        xz = p * PX + np.array(BOX[:2])
        q = cv2.approxPolyDP(xz.astype(np.float32).reshape(-1, 1, 2), 0.08, False)[:, 0]
        tracks.append(np.round(q.astype(float), 2).tolist())
    return tracks


def gauged(im, t, step=8):
    """The stretches of a followed line whose two rails stand a track's gauge apart."""
    t = np.array(t)
    chain = np.r_[0, np.cumsum(np.hypot(*np.diff(t, axis=0).T))]
    at = lambda q: np.column_stack([np.interp(q, chain, t[:, k]) for k in (0, 1)])
    s = np.arange(0, chain[-1], PX)
    along = at(np.minimum(s + 1.5, chain[-1])) - at(np.maximum(s - 1.5, 0))
    along /= np.hypot(*along.T)[:, None] + 1e-9
    o = np.arange(-1.7, 1.71, 0.05)
    p = at(s)[:, None] + np.column_stack([-along[:, 1], along[:, 0]])[:, None] * o[None, :, None]
    dark = map_coordinates(im, [(p[..., 1] - BOX[1]) / PX - 0.5, (p[..., 0] - BOX[0]) / PX - 0.5], order=1)
    n = max(1, round(len(s) * PX / step))
    width = []
    for part in np.array_split(dark, n):
        f, rail = part.mean(0), []
        for side in (o < -0.35, o > 0.35):
            j = np.flatnonzero(side & (np.abs(o) < 1.35))
            j = j[f[j].argmax()]
            k = slice(max(0, j - 6), j + 7)
            g = f[k] - f[k].min() + 1e-6
            rail.append((o[k] * g).sum() / g.sum())
        width.append(rail[1] - rail[0])
    good = median_filter(np.array(width), 5, mode="nearest") < WIDEST
    out, edges = [], np.linspace(0, chain[-1], n + 1)
    i = 0
    while i < n:
        j = i
        while j < n and good[j] == good[i]:
            j += 1
        if good[i] and edges[j] - edges[i] > 14:
            a, b = edges[i], edges[j]
            q = np.concatenate([[a], chain[(chain > a) & (chain < b)], [b]])
            out.append(np.round(at(q), 2).tolist())
        i = j
    return out


if __name__ == "__main__":
    sys.exit(main())
