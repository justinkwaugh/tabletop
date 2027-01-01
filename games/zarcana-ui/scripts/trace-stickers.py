#!/usr/bin/env python3
"""Traces Zarcana's rulebook stickers into the coins' drawings (src/lib/board/tracedStickers.ts).

Usage: trace-stickers.py <ZarcanaRules.6.pdf> <work dir>

Each sticker's coin face is found on its page (rendered at 600 dpi), everything outside it and
its ring is cleared, as are the parts the coins draw with their own suit icons instead (the
`erase` circles, in the coin's units: 24 across, centred on 12,12), and the rest is traced by
potrace into filled ink shapes, mapped into the coin's 24-unit box just inside its ring.
Needs pdftoppm (poppler), potrace, numpy and Pillow.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

DPI = 600
# Where each sticker's coin is on the 6th edition's pages 5 and 6, roughly, in points from the
# page's top left (the page is 612 by 792), and what of it the coin draws itself.
STICKERS = {
    'empress': (5, 533, 178, [(16.8, 7.4, 5.2)]),
    # The Emperor with its hand, its sword drawn by the coin. Its hand is drawn in fine grey
    # lines, taken as ink up to a lighter grey.
    'emperor': (5, 533, 262, [(10.7, 20.7, 2.4), (12.7, 18.2, 2.8), (14.4, 17.5, 3.2), (14.7, 15.7, 2.6), (16.8, 13.2, 2.6), (18.8, 10.7, 2.6), (20.6, 8.4, 2.4), (11.8, 14.8, 1.2)], 215),
    'lovers': (5, 533, 429, []),
    'hermit': (5, 533, 681, [(10.6, 4.2, 3.4), (13.6, 4.6, 3.6), (16.4, 6.6, 3.6), (18.8, 8, 2.4), (16.4, 9.4, 1.8), (19.6, 10.6, 1.6), (16.2, 2.6, 1.4)]),
    'fool': (5, 263, 513, []),
    'priestess': (5, 263, 681, []),
    'wheel': (6, 267, 178, []),
    'temperance': (6, 267, 514, [(17, 6.6, 5.6)]),
    # The Hanged Man's mushroom cloud, drawn in fine hatching.
    'hanged': (6, 267, 345, [], 120, True),
    'devil': (6, 267, 597, []),
    'tower': (6, 267, 681, []),
    'star': (6, 537, 178, []),
    # The Star's hand drawing a card, without its number: the Magician's too, whose own sticker
    # draws it too small to trace well.
    'drawing': (6, 537, 178, [(17.2, 6.2, 2.5), (17.9, 7.4, 1.5), (16, 7.3, 1.2)]),
    'moon': (6, 537, 262, []),
    'sun': (6, 537, 346, []),
    'judgement': (6, 537, 430, []),
}
INSIDE = 11.0



def page_image(pdf: Path, work: Path, page: int) -> np.ndarray:
    out = work / f'page-{page}'
    png = Path(f'{out}.png')
    if not png.exists():
        subprocess.run(['pdftoppm', '-r', str(DPI), '-f', str(page), '-l', str(page), '-png',
                        '-singlefile', str(pdf), str(out)], check=True)
    return np.asarray(Image.open(png).convert('L'), dtype=np.float32)


def fit_conic(pts: np.ndarray) -> np.ndarray:
    x, y = pts[:, 0], pts[:, 1]
    design = np.column_stack([x * x, x * y, y * y, x, y])
    coefficients, *_ = np.linalg.lstsq(design, np.ones_like(x), rcond=None)
    return coefficients


def face_ellipse(grey: np.ndarray, px: float, py: float) -> tuple[float, float, float, float, float]:
    """The coin's face, an ellipse as the sticker draws the coin tilted. Rays come in from the
    page's cream paper round it, through the ring, to the face's white just inside it; the edge
    so found is fitted by least squares, the points furthest off it (where a ray crossed the
    coin's hatched edge or the number by it) dropped. Its centre, and its half-axes along and
    across `angle` (radians)."""
    points = []
    for degrees in np.arange(0, 360, 1.5):
        angle = np.radians(degrees)
        dx, dy = np.cos(angle), np.sin(angle)
        state = 'paper'
        run = 0
        for step in range(430, 60, -1):
            x, y = int(px + dx * step), int(py + dy * step)
            value = grey[y, x]
            if state == 'paper' and value < 120:
                state = 'ring'
            elif state == 'ring':
                # The face's white, a long run of it: not the gaps between the hatching on the
                # coin's edge.
                run = run + 1 if value > 246 else 0
                if run == 14:
                    points.append((int(px + dx * (step + 13)), int(py + dy * (step + 13))))
                    break
    pts = np.array(points, dtype=float)
    for keep in (0.8, 0.75, 0.75, 0.8):
        A, B, C, D, E = fit_conic(pts)
        x, y = pts[:, 0], pts[:, 1]
        residual = np.abs(A * x * x + B * x * y + C * y * y + D * x + E * y - 1)
        pts = pts[residual <= np.quantile(residual, keep)]
    A, B, C, D, E = fit_conic(pts)
    den = 4 * A * C - B * B
    cx = (B * E - 2 * C * D) / den
    cy = (B * D - 2 * A * E) / den
    angle = 0.5 * np.arctan2(B, A - C)
    cos, sin = np.cos(angle), np.sin(angle)
    # The conic moved to its centre: A u^2 + B uv + C v^2 = k.
    k = -(A * cx * cx + B * cx * cy + C * cy * cy + D * cx + E * cy - 1)
    Ap = A * cos * cos + B * cos * sin + C * sin * sin
    Cp = A * sin * sin - B * cos * sin + C * cos * cos
    return float(cx), float(cy), float(np.sqrt(k / Ap)), float(np.sqrt(k / Cp)), float(angle)


# Every sticker's coin is drawn alike, its face the same ellipse, as most found it: its half-axes
# in pixels at 600 dpi, and its angle.
FACE = (190.0, 179.5, np.radians(78.8))


def ellipse_dark(dark: np.ndarray, cx: float, cy: float, grow: float) -> float:
    a, b, angle = FACE
    t = np.linspace(0, 2 * np.pi, 360, endpoint=False)
    u, v = a * grow * np.cos(t), b * grow * np.sin(t)
    xs = (cx + u * np.cos(angle) - v * np.sin(angle)).astype(int)
    ys = (cy + u * np.sin(angle) + v * np.cos(angle)).astype(int)
    return float(dark[ys, xs].mean())


def place_face(grey: np.ndarray, cx: float, cy: float) -> tuple[float, float]:
    """The face's centre: where the face's ellipse lies along the ring, dark, with the face's
    white just inside it."""
    dark = grey < 120
    best = (-9.0, cx, cy)
    for step, reach in ((4, 60), (1, 5)):
        _, bx, by = best
        for x in np.arange(bx - reach, bx + reach + 1, step):
            for y in np.arange(by - reach, by + reach + 1, step):
                score = (ellipse_dark(dark, x, y, 1.05) + ellipse_dark(dark, x, y, 1.07)
                         - ellipse_dark(dark, x, y, 0.97))
                if score > best[0]:
                    best = (score, x, y)
    return best[1], best[2]


def drop_specks(dark: np.ndarray, smallest: int = 40) -> None:
    """Clears the bits of ink smaller than `smallest` pixels: what clearing left of a line."""
    seen = np.zeros_like(dark)
    height, width = dark.shape
    for y0, x0 in zip(*np.nonzero(dark)):
        if seen[y0, x0]:
            continue
        stack, part = [(y0, x0)], []
        seen[y0, x0] = True
        while stack:
            y, x = stack.pop()
            part.append((y, x))
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < height and 0 <= nx < width and dark[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    stack.append((ny, nx))
        if len(part) < smallest:
            ys, xs = zip(*part)
            dark[list(ys), list(xs)] = False


def potrace_path(bitmap: np.ndarray, work: Path, name: str, smallest: int = 10) -> tuple[str, tuple]:
    pbm = work / f'{name}.pbm'
    Image.fromarray(np.where(bitmap, 0, 255).astype(np.uint8)).convert('1').save(pbm)
    svg = work / f'{name}.svg'
    subprocess.run(['potrace', '-s', '--flat', '-t', str(smallest), '-a', '1.1', '-O', '1.2', '-o', str(svg),
                    str(pbm)], check=True)
    text = svg.read_text()
    group = re.search(r'<g transform="translate\(([-\d.]+),([-\d.]+)\) scale\(([-\d.]+),([-\d.]+)\)"', text)
    paths = re.findall(r'<path d="([^"]+)"', text)
    if not group or not paths:
        raise SystemExit(f'{name}: nothing traced')
    return ' '.join(' '.join(path.split()) for path in paths), tuple(float(v) for v in group.groups())


class Face:
    """A sticker's coin face found on its page: its ink, and the map between its pixels and the
    coin's 24-unit box."""

    def __init__(self, pdf: Path, work: Path, page: int, px: float, py: float, erase, ink: int):
        grey = page_image(pdf, work, page)
        scale = DPI / 72
        fx, fy, *_ = face_ellipse(grey, px * scale, py * scale)
        self.cx, self.cy = place_face(grey, fx, fy)
        a, b, self.angle = FACE
        # Out to the ring's inside, the drawings reaching nearly to it.
        self.a, self.b = a - 1.5, b - 1.5
        size = int(max(self.a, self.b) * 2 + 8)
        x0, y0 = int(self.cx - size / 2), int(self.cy - size / 2)
        self.dark = grey[y0:y0 + size, x0:x0 + size] < ink
        yy, xx = np.mgrid[0:size, 0:size]
        self.ox, self.oy = self.cx - x0, self.cy - y0
        self.cos, self.sin = np.cos(self.angle), np.sin(self.angle)
        self.u = ((xx - self.ox) * self.cos + (yy - self.oy) * self.sin) / self.a
        self.v = (-(xx - self.ox) * self.sin + (yy - self.oy) * self.cos) / self.b
        self.face = self.u * self.u + self.v * self.v <= 1
        self.dark[~self.face] = False
        # The parts the coin draws itself, in the coin's units, cleared: back through the map.
        for ex, ey, er in erase:
            qu, qv = self.coin(ex, ey)
            self.dark[np.hypot(self.u - qu, self.v - qv) < er / INSIDE] = False

    def coin(self, x: float, y: float) -> tuple[float, float]:
        """A point in the coin's units, in the face's own (u, v)."""
        qx, qy = x - 12, y - 12
        return ((qx * self.cos + qy * self.sin) / INSIDE, (-qx * self.sin + qy * self.cos) / INSIDE)

    def emit(self, work: Path, name: str, ink: np.ndarray, smallest: int = 10) -> dict:
        d, (tx, ty, sx, sy) = potrace_path(ink, work, name, smallest)
        degrees = np.degrees(self.angle)
        # From potrace's units to the crop's pixels, then the face's ellipse onto the coin's
        # circle.
        transform = (f'translate(12 12) rotate({degrees:.3f}) '
                     f'scale({INSIDE / self.a:.6f} {INSIDE / self.b:.6f}) '
                     f'rotate({-degrees:.3f}) translate({-self.ox:.2f} {-self.oy:.2f}) '
                     f'translate({tx:g} {ty:g}) scale({sx:g} {sy:g})')
        return {'d': d, 'transform': transform,
                'face': [round(self.cx), round(self.cy), round(self.a), round(self.b),
                         round(degrees, 1)]}


def trace(pdf: Path, work: Path, name: str, page: int, px: float, py: float, erase,
          ink: int = 120, fine: bool = False) -> dict:
    face = Face(pdf, work, page, px, py, erase, ink)
    # A sticker drawn in fine hatching keeps its smaller strokes.
    drop_specks(face.dark, 14 if fine else 40)
    return face.emit(work, name, face.dark, 5 if fine else 10)


def main():
    pdf, work = Path(sys.argv[1]), Path(sys.argv[2])
    work.mkdir(parents=True, exist_ok=True)
    traced = {name: trace(pdf, work, name, *where) for name, where in STICKERS.items()}
    (work / 'traced.json').write_text(json.dumps(traced))
    lines = [
        '// Traced by scripts/trace-stickers.py from the 6th edition of Zarcana\'s rules: each',
        '// sticker\'s drawing, filled in ink, mapped into a coin\'s 24-unit box. Do not edit by hand.',
        'export const TRACED_STICKERS = {'
    ]
    for name, entry in traced.items():
        lines.append(f"    {name}: {{ d: '{entry['d']}', transform: '{entry['transform']}' }},")
    lines.append('} as const')
    out = Path(__file__).resolve().parent.parent / 'src/lib/board/tracedStickers.ts'
    out.write_text('\n'.join(lines) + '\n')
    for name, entry in traced.items():
        print(name, entry['face'], len(entry['d']))


if __name__ == '__main__':
    main()
