#!/usr/bin/env python3
"""Draws the cards' index figures and letters as outlines, into src/lib/model/indexFigures.ts:

    python3 games/zark-city-ui/scripts/draw-index.py <Outfit[wght].ttf>

They are Outfit's (https://github.com/google/fonts/tree/main/ofl/outfit, SIL Open Font License),
bold. Drawn rather than set as text, they are the same on every device and keep clear of the pip
under them. Each is one unit tall, from 0 at its top, and centred on 0. Needs fontTools."""
import sys
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

LABELS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
WEIGHT = 700
# The gap between the ten's two figures, in capitals' heights, and how narrow they are drawn, to
# stand clear of the card's edge.
TEN_GAP = 0.1
TEN_WIDTH = 0.82
OUT = Path(__file__).parents[1] / 'src/lib/model/indexFigures.ts'


def outline(font, label: str) -> str:
    glyphs, names = font.getGlyphSet(), font.getBestCmap()

    def bounds(name):
        pen = BoundsPen(glyphs)
        glyphs[name].draw(pen)
        return pen.bounds

    capital = bounds(names[ord('K')])[3]
    placed, x, low, high = [], 0, 0, capital
    for name in (names[ord(letter)] for letter in label):
        left, bottom, right, top = bounds(name)
        placed.append((name, x - left))
        x += right - left + capital * TEN_GAP
        low, high = min(low, bottom), max(high, top)
    width = x - capital * TEN_GAP
    # A J and a Q keep the capitals' size, their bowls and the Q's tail reaching past it.
    if label in 'JQ':
        high, low = capital, 0
    scale = 1 / (high - low)
    across = scale * (TEN_WIDTH if len(label) > 1 else 1)
    pen = SVGPathPen(glyphs, ntos=lambda value: f'{value:.3f}'.rstrip('0').rstrip('.'))
    for name, at in placed:
        glyphs[name].draw(TransformPen(pen, (across, 0, 0, -scale, (at - width / 2) * across, high * scale)))
    return pen.getCommands()


font = instantiateVariableFont(TTFont(sys.argv[1]), {'wght': WEIGHT})
lines = [f"    {label if label.isdigit() else label}: '{outline(font, label)}'" for label in LABELS]
OUT.write_text(
    '// Written by scripts/draw-index.py: the cards\' index, in the letters of Outfit (SIL Open Font\n'
    '// License), each one unit tall from 0 at its top and centred on 0.\n'
    'export const INDEX_FIGURES: Readonly<Record<string, string>> = {\n' + ',\n'.join(lines) + '\n}\n'
)
