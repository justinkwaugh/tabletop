#!/usr/bin/env python3
"""Makes src/lib/fonts/banner-of.woff2, the small "of" of the names drawn on the tarot's cards: a font
of an o, an f and a space, traced from the King of Wands' title.

Usage: make-banner-of.py <scans dir>

The scans are the full-size (1086 across) ones the faces are cut from. The letters are sized to the
capitals of the lettering they stand among (im-fell-english-sc.woff2), a little smaller than in the
art, as those are lighter than the art's. Needs potrace, fontTools with brotli, and Pillow.
"""

import re
import subprocess
import sys
import tempfile
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.ttLib import TTFont
from PIL import Image, ImageFilter

FONTS = Path(__file__).parent.parent / 'src/lib/fonts'
# The two letters on the scan (left, top, right, foot), the line they stand on, how tall the capitals
# beside them are.
BOX = (424, 1677, 512, 1773)
LINE = 1748
CAPITALS = 74
# How much of the art's size they are, and the space either side of them, of a 1000 em.
SIZE = 0.97
SPACE = 220
# Traced this much enlarged, and smoothed.
ENLARGED = 8


def traced(scans):
    grey = Image.open(scans / 'W-KI.png').convert('L').crop(BOX)
    large = grey.resize((grey.width * ENLARGED, grey.height * ENLARGED), Image.BICUBIC)
    ink = large.filter(ImageFilter.GaussianBlur(10)).point(lambda value: 0 if value < 116 else 255)
    with tempfile.TemporaryDirectory() as work:
        ink.convert('1').save(f'{work}/of.pbm')
        flags = ['-s', '-t', '400', '-a', '1.3', '-O', '4', '-u', '10']
        subprocess.run(['potrace', *flags, '-o', f'{work}/of.svg', f'{work}/of.pbm'], check=True)
        svg = Path(f'{work}/of.svg').read_text()
    # potrace draws up from the foot, in tenths of a pixel.
    return [outline for path in re.findall(r'<path d="([^"]+)"', svg) for outline in outlines(path)]


def outlines(path):
    """A path's outlines, each as its moves, lines and curves between points of the scan."""
    found, at, start, parts, command = [], (0, 0), (0, 0), [], ''
    tokens = iter(re.findall(r'[Mmclz]|-?\d+', path))
    for token in tokens:
        if token.isalpha():
            command = token
            if command == 'z':
                found.append(parts)
                parts, at = [], start
                continue
            token = next(tokens)
        points = []
        for index in range(3 if command == 'c' else 1):
            x, y = float(token if index == 0 else next(tokens)), float(next(tokens))
            points.append((x, y) if command == 'M' else (at[0] + x, at[1] + y))
        at = points[-1]
        if command in 'Mm':
            start, parts, command = at, [('m', points)], 'l'
        else:
            parts.append((command, points))
    return found


def left_of(outline):
    return min(x for _, points in outline for x, _ in points)


def right_of(outline):
    return max(x for _, points in outline for x, _ in points)


def capital_height(font):
    pen = BoundsPen(font.getGlyphSet())
    font.getGlyphSet()[font.getBestCmap()[ord('H')]].draw(pen)
    return pen.bounds[3] / font['head'].unitsPerEm


def main():
    unit = 10 * ENLARGED
    scale = capital_height(TTFont(FONTS / 'im-fell-english-sc.woff2')) * 1000 * SIZE / CAPITALS / unit
    line = (BOX[3] - LINE) * unit
    shapes = traced(Path(sys.argv[1]))
    # The f stands wholly right of the o's left half.
    middle = (min(map(left_of, shapes)) + max(map(right_of, shapes))) / 2
    f = [shape for shape in shapes if right_of(shape) > middle + 5 * unit]
    o = [shape for shape in shapes if shape not in f]
    o_left, f_left, end = min(map(left_of, o)), min(map(left_of, f)), max(map(right_of, f))

    def glyph(shapes, left, width):
        pen = T2CharStringPen(width, None)
        for shape in shapes:
            for command, points in shape:
                placed = [(round((x - left) * scale), round((y - line) * scale)) for x, y in points]
                {'m': pen.moveTo, 'l': pen.lineTo, 'c': pen.curveTo}[command](*placed)
            pen.closePath()
        return pen.getCharString()

    o_width, f_width = round((f_left - o_left) * scale), round((end - f_left) * scale)
    empty = T2CharStringPen(SPACE, None).getCharString()
    build = FontBuilder(1000, isTTF=False)
    build.setupGlyphOrder(['.notdef', 'space', 'o', 'f'])
    build.setupCharacterMap({ord(' '): 'space', ord('o'): 'o', ord('f'): 'f'})
    drawn = {'o': glyph(o, o_left, o_width), 'f': glyph(f, f_left, f_width)}
    build.setupCFF('TarotOf', {}, {'.notdef': empty, 'space': empty, **drawn}, {})
    widths = {'.notdef': SPACE, 'space': SPACE, 'o': o_width, 'f': f_width}
    build.setupHorizontalMetrics({name: (width, 0) for name, width in widths.items()})
    build.setupHorizontalHeader(ascent=800, descent=-300)
    build.setupNameTable({'familyName': 'Tarot Of', 'styleName': 'Regular'})
    build.setupOS2(sTypoAscender=800, sTypoDescender=-300, usWinAscent=800, usWinDescent=300)
    build.setupPost()
    build.font.flavor = 'woff2'
    build.save(FONTS / 'banner-of.woff2')
    print('o', o_width, len(o), 'f', f_width, len(f))


main()
