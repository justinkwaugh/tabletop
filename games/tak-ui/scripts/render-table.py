"""Renders the candlelit walnut table of the 2021 box under Tak's board (src/lib/components/tableView.ts)
into src/lib/images/table:

- candle.webp, a seamless tile of dark walnut planks, flatsawn, shown straight down at 800 by 520
  board units (a square is 100);
- candle-5.webp, candle-6.webp and candle-7.webp, the same table seen from the near side as each
  board is (src/lib/board/geometry.ts: tilt TILT, the eye PERSPECTIVE of the board's half widths
  away, the table BOARD_THICKNESS below the board's top), centred on the board's middle, reaching
  REACH of its half widths each way at one pixel to a board unit, fading at its edges into the
  table's edge colour (--tak-table-deep).

The tile's noise is filtered in frequency, so it wraps without a seam.

Run from games/tak-ui, with numpy and pillow installed (pip install numpy pillow):
    python3 -I scripts/render-table.py
"""
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[1] / 'src/lib/images/table'

# The tile, in pixels, shown at TILE_UNITS board units: 1.5 pixels to a unit.
W, H = 1200, 780
TILE_UNITS = (800, 520)
PLANKS = 5
LIGHT, DARK, GAP = '#5a4230', '#2e2018', '#140c08'
EDGE = '#1e140d'

# As geometry.ts and render-board.mjs see the board.
TILT = 0.75
RISE = (1 - TILT**2) ** 0.5
PERSPECTIVE = 20
THICKNESS = 26
CELL, MARGIN = 100, 40
REACH = (3.5, 3.0)
PX = 1.0
FADE = 0.12

rng = np.random.default_rng(21)


def hexc(s):
    return np.array([int(s[i : i + 2], 16) for i in (1, 3, 5)], float)


def noise(w, h, sx, sy, seed):
    """Periodic noise, features about sx by sy pixels, scaled to -1..1."""
    f = np.fft.fft2(np.random.default_rng(seed).standard_normal((h, w)))
    fy = np.fft.fftfreq(h)[:, None] * sy
    fx = np.fft.fftfreq(w)[None, :] * sx
    n = np.real(np.fft.ifft2(f * np.exp(-(fx**2 + fy**2) * 2)))
    return n / np.abs(n).max()


def mix(a, b, t):
    return a + (b - a) * t[..., None]


def planks(light, dark, gap, count, seed):
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    ph = H / count
    plank = np.floor(yy / ph).astype(int)
    v = yy - plank * ph
    # Flatsawn grain: the tree's growth rings cut by the plank's face, arching round a heart line
    # that wanders along each plank, closer together toward its edges.
    heart = np.zeros((H, W))
    for p in range(count):
        line = noise(W, 1, 1400, 1, seed * 10 + p)[0] * 0.7 + rng.uniform(-0.3, 0.3)
        heart[plank == p] = np.broadcast_to(ph * (0.5 + line), (H, W))[plank == p]
    warp = noise(W, H, 400, 80, seed) * 6 + noise(W, H, 90, 20, seed + 1) * 1.5
    rings = np.sqrt(((v - heart) / ph) ** 2 * 260 + 30 + warp * 3)
    rings = rings + noise(W, H, 400, 40, seed + 4) * 0.8 + noise(W, H, 60, 12, seed + 5) * 0.15
    t = rings % 1
    late = np.clip((t - 0.45) / 0.45, 0, 1) ** 2 * np.clip((1 - t) / 0.1, 0, 1)
    streak = noise(W, H, 500, 2.5, seed + 2) * 0.5 + 0.5 + noise(W, H, 120, 1.2, seed + 6) * 0.3
    tone = noise(W, H, 700, 260, seed + 3) * 0.5 + 0.5
    t = np.clip(0.75 * late * 0.9 + 0.25 * streak * 0.9 + 0.3 * tone - 0.1, 0, 1)
    shade = np.array([rng.uniform(-0.07, 0.07) for _ in range(count)])[plank]
    img = mix(light, dark, np.clip(t + shade, 0, 1))
    # One butt joint a plank, staggered; soft-edged gaps there and between the planks.
    jx = np.array([rng.uniform(0, W) for _ in range(count)])[plank]
    dj = np.abs(((xx - jx + W / 2) % W) - W / 2)
    d = np.minimum(np.minimum(v, ph - v), dj)
    img = mix(img, gap, np.clip(1 - (d - 1.0) / 2.0, 0, 1) * 0.85)
    # Arrises worn round, catching the light just past the gap.
    lip = np.clip(1 - np.abs(d - 4) / 3, 0, 1) * 0.07
    return img * (1 + lip[..., None])


def save(img, name):
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(OUT / name, quality=82, method=6)
    print(OUT / name)


tile = planks(hexc(LIGHT), hexc(DARK), hexc(GAP), PLANKS, 21)
save(tile, 'candle.webp')
tile = np.asarray(Image.open(OUT / 'candle.webp').convert('RGB'), float)
edge = hexc(EDGE)


def sample(u, v):
    """Bilinear lookup in the repeating tile, at tile pixel coordinates."""
    u0 = np.floor(u).astype(int)
    v0 = np.floor(v).astype(int)
    fu = (u - u0)[..., None]
    fv = (v - v0)[..., None]

    def at(a, b):
        return tile[b % H, a % W]

    return (
        at(u0, v0) * (1 - fu) * (1 - fv)
        + at(u0 + 1, v0) * fu * (1 - fv)
        + at(u0, v0 + 1) * (1 - fu) * fv
        + at(u0 + 1, v0 + 1) * fu * fv
    )


for size in (5, 6, 7):
    half = size * CELL / 2 + MARGIN
    D = PERSPECTIVE * half
    w, h = int(2 * REACH[0] * half * PX), int(2 * REACH[1] * half * PX)
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    acc = np.zeros((h, w, 3))
    ss = 2  # supersampled in each direction
    for sy in range(ss):
        for sx in range(ss):
            X = (xx + (sx + 0.5) / ss) / PX - REACH[0] * half
            Y = (yy + (sy + 0.5) / ss) / PX - REACH[1] * half
            # On screen Y = s (THICKNESS RISE - y TILT), s = D / (D + y RISE), y away from the eye.
            y = D * (THICKNESS * RISE - Y) / (Y * RISE + D * TILT)
            s = D / (D + y * RISE)
            acc += sample(X / s / TILE_UNITS[0] * W, -y / TILE_UNITS[1] * H)
    img = acc / ss**2
    ex = np.minimum(xx, w - 1 - xx) / (w * FADE)
    ey = np.minimum(yy, h - 1 - yy) / (h * FADE)
    f = np.clip(np.minimum(ex, ey), 0, 1)
    f = f * f * (3 - 2 * f)
    save(edge + (img - edge) * f[..., None], f'candle-{size}.webp')
