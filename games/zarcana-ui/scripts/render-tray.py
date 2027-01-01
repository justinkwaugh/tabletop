"""Renders the hand's tray, the Tower's wall, to the image tiles in src/lib/images: the courses, which
repeat both ways, and the battlements standing on them, which repeat along the wall with clear gaps.

    python3 games/zarcana-ui/scripts/render-tray.py
"""

import sys
from pathlib import Path

import numpy as np

TITLE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(TITLE.parent.parent / 'libs/card-territory-ui/scripts'))
from tiles import PX, layered, noise, save, shrunk, smooth  # noqa: E402

IMAGES = TITLE / 'src/lib/images'
WIDE = 384
# The images' width: 2.5 pixels to each CSS pixel at the largest the wall is drawn (WallTray's 1.08).
IMAGE = 1036
COURSE = 17
ROWS = 8
# The battlements: eight to a tile, a slab capping each, on a ledge the wall's length.
PERIOD, MERLON, STAND, LEDGE = 48, 31, 21, 5

# Slate, the joints half filled so the lines lie quiet under the cards, and moss, as much as MOSS,
# from 0 to 1.
STONE = (74, 78, 88)
JOINT = (34.4, 36.7, 41)
GREEN = (72, 90, 54)
MOSS = 0.5


def draw(blocks, height, solid, seed, wraps):
    """The stones `blocks` (x, y, wide, tall, in CSS pixels) lit from the upper left, in mortar
    wherever `solid` says there is wall, on nothing elsewhere."""
    rng = np.random.default_rng(seed)
    H, W = height * PX, WIDE * PX
    yy, xx = np.mgrid[0:H, 0:W] / PX
    # Edges knocked about, by the length of a stone and by its chips.
    wander = 1.1 * (layered(H, W, 13, 2, seed + 1) - 0.5) + 1.0 * (layered(H, W, 2.6, 2, seed + 5) - 0.5)
    depth = np.full((H, W), -9.0)
    tone = np.zeros((H, W))
    hue = np.zeros((H, W))
    slope = np.zeros((H, W))
    for x, y, wide, tall in blocks:
        dark, warm = rng.normal(0, 0.085), rng.normal(0, 0.03)
        lean_x, lean_y = rng.normal(0, 0.02), rng.normal(0, 0.035)
        for shift in (-WIDE, 0, WIDE):
            left, top = max(0, int((x + shift - 2) * PX)), max(0, int((y - 2) * PX))
            right, bottom = int((x + shift + wide + 2) * PX), int((y + tall + 2) * PX)
            if right <= 0 or left >= W:
                continue
            part = np.s_[top:bottom, left:right]
            cx, cy = x + shift + wide / 2, y + tall / 2
            round_off = 2.0
            dx = np.abs(xx[part] - cx) - (wide / 2 - round_off)
            dy = np.abs(yy[part] - cy) - (tall / 2 - round_off)
            outside = np.hypot(np.maximum(dx, 0), np.maximum(dy, 0)) + np.minimum(np.maximum(dx, dy), 0)
            inside = round_off - outside + wander[part]
            mine = inside > depth[part]
            depth[part] = np.where(mine, inside, depth[part])
            tone[part] = np.where(mine, dark, tone[part])
            hue[part] = np.where(mine, warm, hue[part])
            slope[part] = np.where(mine, lean_x * (xx[part] - cx) + lean_y * (yy[part] - cy), slope[part])
    face = smooth(0.2, 1.65, depth)
    rough = layered(H, W, 7, 5, seed + 11) - 0.5
    grit = noise(H, W, H // 2, W // 2, seed + 21) - 0.5
    # Hairline cracks, on some stones only.
    vein = np.abs(layered(H, W, 17, 3, seed + 31) - 0.5)
    crack = (1 - smooth(0.0, 0.011, vein)) * smooth(0.62, 0.72, layered(H, W, 40, 1, seed + 37))
    relief = 0.8 * face + face * (2.1 * rough + 0.3 * grit + 6 * slope) - 0.55 * crack * face
    around = np.pad(relief, 1, mode='wrap' if wraps else 'edge')
    gx = (around[1:-1, 2:] - around[1:-1, :-2]) * PX / 2
    gy = (around[2:, 1:-1] - around[:-2, 1:-1]) * PX / 2
    length = np.sqrt(gx**2 + gy**2 + 1.3)
    light = (0.42 * gx + 0.78 * gy + 1.0) / length
    shine = 0.38 + 0.54 * light + tone + 0.16 * rough
    colour = np.empty((H, W, 3))
    for channel in range(3):
        warmth = (1 + hue * (1, 0.2, -1.2)[channel])
        lit = STONE[channel] * np.clip(shine, 0.12, 1.55) * warmth
        colour[..., channel] = JOINT[channel] * (0.8 + 0.5 * rough) * (1 - face) + lit * face
    # In the joints and on the stones' upper edges first, and in patches over them.
    patch = layered(H, W, 30, 4, seed + 41)
    fuzz = layered(H, W, 1.1, 2, seed + 51)
    upper = smooth(0.15, 1.1, gy) * (1 - smooth(1.5, 4, depth))
    grown = smooth(0.0, 0.13, patch - 0.79 + 0.2 * MOSS + 0.2 * (1 - face) + 0.12 * upper + 0.34 * (fuzz - 0.5))
    grown = grown * (MOSS + 0.25)
    for channel in range(3):
        tuft = GREEN[channel] * (0.3 + 0.7 * fuzz + 0.2 * light)
        colour[..., channel] = colour[..., channel] * (1 - grown) + tuft * grown
    alpha = np.clip(depth * PX * 0.7 + 0.5, 0, 1)
    if solid is not None:
        alpha = np.maximum(alpha, solid(xx, yy + 0.35 * wander))
    return np.dstack([np.clip(colour, 0, 255), alpha * 255]).astype(np.uint8)


def courses():
    rng = np.random.default_rng(7)
    blocks = []
    for row in range(ROWS):
        x, start = 0.0, rng.uniform(0, 30)
        while x < WIDE - 1:
            wide = rng.uniform(25, 50)
            if WIDE - x - wide < 22:
                wide = WIDE - x
            blocks.append((start + x, row * COURSE, wide, COURSE))
            x += wide
    return draw(blocks, ROWS * COURSE, lambda x, y: np.ones_like(x), 100, True)


def battlements():
    rng = np.random.default_rng(23)
    blocks = []
    x = 0.0
    while x < WIDE - 1:
        wide = rng.uniform(34, 58)
        if WIDE - x - wide < 30:
            wide = WIDE - x
        blocks.append((x + 9, STAND, wide, LEDGE + 1))
        x += wide
    merlons = [index * PERIOD + (PERIOD - MERLON) / 2 for index in range(WIDE // PERIOD)]
    for left in merlons:
        split = MERLON * rng.uniform(0.36, 0.64)
        if rng.random() < 0.6:
            blocks += [(left, 5.4, split, STAND - 5.4), (left + split, 5.4, MERLON - split, STAND - 5.4)]
        else:
            blocks.append((left, 5.4, MERLON, STAND - 5.4))
        blocks.append((left - 2, 0.6, MERLON + 4, 5.6))

    def solid(x, y):
        behind = np.zeros_like(x)
        for left in merlons:
            behind = np.maximum(behind, (x > left + 0.8) & (x < left + MERLON - 0.8) & (y > 2.5))
        return np.maximum(behind, y > STAND + 1).astype(float)

    return draw(blocks, STAND + LEDGE + 1, solid, 300, False)


if __name__ == '__main__':
    save(shrunk(courses(), IMAGE), IMAGES / 'wall-courses.webp', quality=80)
    save(shrunk(battlements(), IMAGE), IMAGES / 'wall-battlements.webp', quality=80)
