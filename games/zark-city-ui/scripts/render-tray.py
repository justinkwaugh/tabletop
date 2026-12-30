"""Renders the ground of the hand's tray to src/lib/images, a tile that repeats both ways.

    python3 games/zark-city-ui/scripts/render-tray.py
"""

import sys
from pathlib import Path

import numpy as np

TITLE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(TITLE.parent.parent / 'libs/card-territory-ui/scripts'))
from tiles import PX, layered, mix, noise, save, shrunk, smooth  # noqa: E402

IMAGES = TITLE / 'src/lib/images'
# An even number of rows of suns tall, each row set half a sun along from the last.
WIDE, TALL = 384, 216
H, W = TALL * PX, WIDE * PX
yy, xx = np.mgrid[0:H, 0:W] / PX


def lacquer():
    """Navy lacquer inlaid with foil: suns rising over one another, row upon row."""
    R = 24.0
    step_x, step_y = 2 * R, R / 2
    d_of = np.zeros((H, W))
    rows = round(TALL / step_y)
    for row in range(-3, rows + 3):  # nearer rows, lower down, lie over farther ones
        cy = (row + 1) * step_y
        cx0 = (row % 2) * R
        dx = (xx - cx0 + R) % step_x - R
        d = np.hypot(dx, yy - cy)
        mine = (d < R) & (yy <= cy + step_y * 3)
        d_of = np.where(mine, d, d_of)
    line = lambda r, half: 1 - smooth(half - 0.18, half + 0.18, np.abs(d_of - r))
    foil = np.maximum(line(R - 0.45, 0.42), 0.6 * np.maximum(line(R - 4.4, 0.26), line(R - 9.4, 0.26)))
    band = smooth(R - 9.6, R - 9.2, d_of) - smooth(R - 4.6, R - 4.2, d_of)
    gloss = layered(H, W, 90, 3, 7)
    worn = 0.45 + 0.75 * layered(H, W, 13, 4, 17)
    colour = mix((20, 30, 66), (31, 45, 92), np.clip(gloss * 1.3 - 0.15, 0, 1))
    colour = colour * (1 + 0.17 * band[..., None] - 0.12 * (1 - d_of / R)[..., None])
    speck = noise(H, W, H // 2, W // 2, 27) - 0.5
    colour = colour * (1 + 0.05 * speck[..., None])
    gold = np.array((190, 154, 86)) * (0.6 + 0.5 * gloss[..., None])
    return mix(colour, gold, np.clip(foil * worn * 0.42, 0, 1))


if __name__ == '__main__':
    # At 2.5 pixels to each CSS pixel, compressed lightly to keep the gold of the fine lines.
    save(shrunk(lacquer(), round(WIDE * 2.5)), IMAGES / 'tray-ground.webp', quality=80)
