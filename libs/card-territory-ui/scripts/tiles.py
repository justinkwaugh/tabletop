"""What the titles' tray pictures are drawn with (their own scripts/render-tray.py): noise that
repeats over a tile, and colours laid on one another. Needs numpy and Pillow with WebP. Every random
choice is seeded, so a run gives the same tiles.
"""

import numpy as np
from PIL import Image

PX = 3  # pixels drawn for each CSS pixel, a phone's


def smooth(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def noise(height, width, cells_y, cells_x, seed):
    """Smooth noise in 0..1 that repeats over the tile."""
    grid = np.random.default_rng(seed).random((cells_y, cells_x))
    y = np.arange(height) * cells_y / height
    x = np.arange(width) * cells_x / width
    y0, x0 = np.floor(y).astype(int), np.floor(x).astype(int)
    fy, fx = (y - y0)[:, None], (x - x0)[None, :]
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    at = lambda dy, dx: grid[np.ix_((y0 + dy) % cells_y, (x0 + dx) % cells_x)]
    return (at(0, 0) * (1 - fx) + at(0, 1) * fx) * (1 - fy) + (
        at(1, 0) * (1 - fx) + at(1, 1) * fx
    ) * fy


def layered(height, width, size, octaves, seed, px=PX):
    """Noise of several sizes, the largest `size` CSS pixels across, on `px` pixels to each."""
    total, weight = np.zeros((height, width)), 0
    for octave in range(octaves):
        cells = lambda length: max(2, round(length / px / size * 2**octave))
        total += noise(height, width, cells(height), cells(width), seed + octave) / 2**octave
        weight += 1 / 2**octave
    return total / weight


def mix(a, b, t):
    """From one colour to another as `t` goes from 0 to 1 over the tile."""
    return np.asarray(a, float) * (1 - t[..., None]) + np.asarray(b, float) * t[..., None]


def shrunk(picture, wide):
    """A tile drawn at PX made `wide` pixels wide, its edges still meeting as it repeats."""
    height, width = picture.shape[:2]
    tall = round(height * wide / width)
    around = np.pad(picture, ((height, height), (width, width), (0, 0)), mode='wrap')
    channels = [Image.fromarray(channel.astype(np.float32)) for channel in np.moveaxis(around, 2, 0)]
    small = [channel.resize((3 * wide, 3 * tall), Image.LANCZOS) for channel in channels]
    return np.dstack(small)[tall : 2 * tall, wide : 2 * wide]


def save(picture, path, quality=72):
    Image.fromarray(np.clip(picture, 0, 255).astype(np.uint8)).save(path, quality=quality, method=6)
    print(path.name, picture.shape[1], 'x', picture.shape[0], path.stat().st_size // 1024, 'KB')
