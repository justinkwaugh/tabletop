#!/usr/bin/env python3
"""Re-letters the tarot scans whose suits the games call otherwise: WANDS as RODS and PENTACLES as
COINS, on their aces and courts, in letters cut from the deck's own titles.

Usage: reletter-cards.py <scans dir> <out dir>

The scans are the full-size (1086 across) ones the faces are cut from, named by suit and rank (W-KI,
P-0A). Each is written whole, to be cut and encoded as every other face is. The Wands keep their
titles up to the suit; the Pentacles', which that long word left no room, are laid out afresh, evenly
across the banner. The paper under what is cleared is filled from clear paper nearby, its printed dots
in step. Needs numpy and Pillow.
"""

import sys
from functools import cache
from pathlib import Path

import numpy as np
from PIL import Image

SCANS, OUT = Path(sys.argv[1]), Path(sys.argv[2])
# The foot of a scan its title is in, and how dark ink is.
STRIP = 210
DARK = 95
INK = np.array([14, 10, 11])

# A letter is named by the scan it is on and its left edge there; a third part cuts it, by columns,
# from the letter it is joined to.
# The Wands: where the suit starts, its letters, and its stop.
WANDS = {
    'W-0A': (470, [('S-0A', 754), ('S-0A', 666), ('W-0A', 826), ('W-0A', 924)], ('W-J1', 965)),
    'W-J1': (510, [('S-0A', 754), ('S-0A', 666), ('W-J1', 816)], ('W-J1', 965)),
    'W-J2': (555, [('S-J2', 708), ('S-J2', 641), ('W-J2', 827), ('W-J2', 891)], ('W-J2', 965)),
    'W-QU': (550, [('S-KI', 746), ('S-KI', 678), ('W-QU', 829), ('W-QU', 906)], ('W-QU', 994)),
    'W-KI': (546, [('S-QU', 781), ('S-QU', 715), ('W-KI', 867), ('W-KI', 944)], ('W-QU', 994)),
}
# The Pentacles: the rank and its letters, the "of" as its two, the suit's letters, and its stop.
PENTACLES = {
    'P-0A': (
        'ACE',
        [('P-0A', 54), ('P-0A', 136), ('P-0A', 219)],
        [('P-KI', 309), ('P-KI', 328)],
        [('P-0A', 771), ('S-KI', 678), ('W-J2', 220), ('P-0A', 533), ('P-0A', 961)],
        ('W-QU', 994),
    ),
    'P-J1': (
        'PAGE',
        [('P-J1', 51), ('P-J1', 95), ('P-J1', 167), ('P-J1', 225)],
        [('P-J1', 319), ('P-J1', 349)],
        [('C-QU', 537), ('S-0A', 666), ('W-KI', 177), ('W-KI', 771), ('P-J1', 949)],
        ('W-J1', 965),
    ),
    'P-J2': (
        'KNIGHT',
        [('P-J2', 58, (58, 130)), ('P-J2', 58, (131, 206)), ('P-J2', 208), ('P-J2', 237)]
        + [('P-J2', 300), ('P-J2', 360)],
        [('P-J2', 420), ('P-J2', 450)],
        [('P-J2', 792), ('S-J2', 641), ('W-J2', 220), ('P-J2', 605), ('P-J2', 958)],
        ('W-J2', 965),
    ),
    'P-QU': (
        'QUEEN',
        [('P-QU', 53), ('P-QU', 133), ('P-QU', 220), ('P-QU', 273), ('P-QU', 336)],
        [('P-QU', 443), ('P-QU', 472)],
        [('P-QU', 835), ('S-QU', 715), ('W-J2', 220), ('P-QU', 630), ('S-QU', 926)],
        ('S-QU', 1001),
    ),
    'P-KI': (
        'KING',
        [('C-KI', 120), ('C-KI', 207), ('P-KI', 143), ('P-KI', 216)],
        [('P-KI', 309), ('P-KI', 328)],
        [('P-KI', 735), ('S-KI', 678), ('P-J2', 208), ('P-KI', 514), ('P-KI', 934)],
        ('W-QU', 994),
    ),
}
# Where a last letter or stop runs into the frame, from this column, and other letters that do, as
# boxes (left, top, right, foot).
AT_FRAME = {'W-0A': 985, 'P-0A': 990, 'P-J1': 985, 'P-J2': 1000, 'P-QU': 935, 'P-KI': 985}
ALSO_AT_FRAME = {'P-KI': (50, 66, 143, 158), 'P-0A': (316, 88, 384, 167)}
# How much closer than side by side two letters stand, as the deck letters them.
NEST = {'PA': -16, 'AG': -12, 'AC': -10, 'HT': -6, 'QU': -8}


def pieces(mask):
    """The connected pieces of a mask: each pixel's piece, and each piece's box and size."""
    labels, found = np.zeros(mask.shape, int), []
    for start in zip(*np.nonzero(mask)):
        if labels[start]:
            continue
        number, stack, pixels = len(found) + 1, [start], []
        labels[start] = number
        while stack:
            y, x = stack.pop()
            pixels.append((y, x))
            for b in range(max(0, y - 1), min(mask.shape[0], y + 2)):
                for a in range(max(0, x - 1), min(mask.shape[1], x + 2)):
                    if mask[b, a] and not labels[b, a]:
                        labels[b, a] = number
                        stack.append((b, a))
        (top, left), (foot, right) = np.min(pixels, 0), np.max(pixels, 0)
        found.append((number, left, top, right, foot, len(pixels)))
    return labels, found


@cache
def scan(card):
    image = Image.open(SCANS / f'{card}.png').convert('RGB')
    grey = np.asarray(image.convert('L')).astype(float)[-STRIP:]
    return np.asarray(image).astype(float), grey, *pieces(grey < DARK)


def grow(mask, by):
    for _ in range(by):
        wider = mask.copy()
        wider[1:] |= mask[:-1]
        wider[:-1] |= mask[1:]
        wider[:, 1:] |= mask[:, :-1]
        wider[:, :-1] |= mask[:, 1:]
        mask = wider
    return mask


def find(card, left):
    piece = min(
        (one for one in scan(card)[3] if one[2] > 50 and one[5] > 60),
        key=lambda one: abs(one[1] - left),
    )
    assert abs(piece[1] - left) <= 2, (card, left, piece)
    return piece


PAD = 4


def cut_out(card, left, columns=None):
    """A letter's ink, as opacity, with PAD round it."""
    _, grey, labels, _ = scan(card)
    number, x0, y0, x1, y1, _ = find(card, left)
    if columns:
        ys, xs = np.nonzero(labels == number)
        kept = (xs >= columns[0]) & (xs <= columns[1])
        x0, y0, x1, y1 = xs[kept].min(), ys[kept].min(), xs[kept].max(), ys[kept].max()
    box = (slice(y0 - PAD, y1 + PAD + 1), slice(x0 - PAD, x1 + PAD + 1))
    on = labels[box] == number
    if columns:
        on[:, : max(0, columns[0] - x0 + PAD)] = False
        on[:, columns[1] - x0 + PAD + 1 :] = False
    return np.clip((165 - grey[box]) / 115, 0, 1) * grow(on, 1 if columns else 2)


def is_capital(piece):
    return piece[5] > 800 and 60 < piece[4] - piece[2] < 86


def frame_edge(grey, x0, x1, step):
    """The inner edge of the frame's side line nearest the end of x0..x1 that `step` leaves."""
    edges = []
    for row in grey[62:162]:
        dark = np.nonzero(row[x0:x1] < DARK)[0] + x0
        if not len(dark):
            continue
        outer = x = dark[-1] if step < 0 else dark[0]
        while row[x + step] < DARK:
            x += step
        if abs(x - outer) < 20:
            edges.append(x)
    return int(np.median(edges))


class Title:
    """A scan's title from `start` on, cleared for letters to be laid on it."""

    def __init__(self, card, start=None):
        self.card = card
        whole, self.grey, self.labels, self.found = scan(card)
        self.whole = whole.copy()
        self.right = frame_edge(self.grey, 980, 1062, -1) - 1
        self.left = frame_edge(self.grey, 20, 62, 1) + 1
        self.start = self.left if start is None else start
        capitals = [
            one
            for one in self.found
            if is_capital(one) and one[1] >= self.start and one[3] < self.right and one[4] < 162
        ]
        middles = [(one[1] + one[3]) / 2 for one in capitals]
        # The lines the capitals reach and stand on, which lean a little.
        self.top = np.poly1d(np.polyfit(middles, [one[2] for one in capitals], 1))
        self.foot = np.poly1d(np.polyfit(middles, [one[4] for one in capitals], 1))
        self.tall = self.foot(self.start + 125) - self.top(self.start + 125)
        self.art = self.whole[-STRIP:]
        self.clear()

    def lettering(self):
        mask = np.zeros(self.grey.shape, bool)
        for number, x0, y0, x1, y1, _ in self.found:
            inside = x0 >= self.start - 4 and x1 <= self.right + 4 and y1 < 172
            if inside and y0 >= self.top((x0 + x1) / 2) - 5:
                mask |= self.labels == number
        boxes = [ALSO_AT_FRAME[self.card]] if self.card in ALSO_AT_FRAME else []
        if self.card in AT_FRAME:
            y0, y1 = round(self.top(1000)) - 3, round(self.foot(1000)) + 8
            boxes.append((AT_FRAME[self.card], y0, self.right, y1))
        for x0, y0, x1, y1 in boxes:
            x0 = max(x0, self.left + 1)
            mask[y0:y1, x0:x1] |= self.labels[y0:y1, x0:x1] > 0
        frame = (self.labels > 0) & ~mask
        mask = grow(mask, 4) & ~grow(frame, 1)
        mask[:, self.right + 1 :] = False
        return mask

    def clear(self):
        todo = self.lettering()
        paper = np.zeros(todo.shape, bool)
        paper[58:164, self.left + 3 : self.right - 3] = True
        paper &= ~grow(self.grey < 110, 3)

        def shifted(ys, xs, dy, dx):
            b, a = ys + dy, xs + dx
            ok = (b >= 0) & (b < todo.shape[0]) & (a >= 0) & (a < todo.shape[1])
            ok[ok] &= paper[b[ok], a[ok]]
            return ok, b[ok], a[ok]

        # The shifts that lay the paper's dots best on themselves, best first.
        ys, xs = np.nonzero(paper)
        some = np.random.default_rng(3).choice(len(ys), 1500)
        ys, xs = ys[some], xs[some]
        shifts = []
        for dy in range(-30, 31):
            for dx in range(-160, 161):
                if abs(dx) < 6 and abs(dy) < 6:
                    continue
                ok, b, a = shifted(ys, xs, dy, dx)
                if len(b) > 250:
                    off = np.abs(self.grey[ys[ok], xs[ok]] - self.grey[b, a]).mean()
                    shifts.append((off, dy, dx))
        printed = self.art.copy()
        for _, dy, dx in sorted(shifts):
            ys, xs = np.nonzero(todo)
            if not len(ys):
                return
            ok, b, a = shifted(ys, xs, dy, dx)
            self.art[ys[ok], xs[ok]] = printed[b, a]
            todo[ys[ok], xs[ok]] = False
        assert not todo.any(), f'{self.card}: paper left unfilled'

    def letter(self, spec, sized=True):
        """A letter to lay: its ink, its scale, and how far below the line its foot goes. One of the
        title's own is laid as it was; another's as tall as the title's, or, not `sized`, as it was
        by its own title's line."""
        card, left, *columns = spec
        ink, piece = cut_out(card, left, *columns), find(card, left)
        if card == self.card:
            low = 0 if columns else piece[4] - self.foot((piece[1] + piece[3]) / 2)
            return ink, 1, low
        if sized:
            return ink, self.tall / (ink.shape[0] - 2 * PAD), 0.5
        return ink, 1, piece[4] - np.median([one[4] for one in scan(card)[3] if is_capital(one)])

    def lay(self, letter, x):
        """Lays a letter with its left edge at x; gives its right edge."""
        ink, scale, low = letter
        width = width_of(letter)
        if scale != 1:
            size = (round(ink.shape[1] * scale), round(ink.shape[0] * scale))
            image = Image.fromarray((ink * 255).astype('uint8'))
            ink = np.asarray(image.resize(size, Image.LANCZOS)) / 255
        foot = self.foot(x + width / 2) + low
        top, left = round(foot + PAD * scale - ink.shape[0] + 1), round(x - PAD * scale)
        under = self.art[top : top + ink.shape[0], left : left + ink.shape[1]]
        under[:] = under * (1 - ink[..., None]) + INK * ink[..., None]
        return x + width

    def save(self):
        Image.fromarray(self.whole.clip(0, 255).astype('uint8')).save(OUT / f'{self.card}.png')


def width_of(letter):
    ink, scale, _ = letter
    return (ink.shape[1] - 2 * PAD) * scale


def reletter_wands(card):
    start, suit, stop = WANDS[card]
    title = Title(card, start)
    letters = [title.letter(one) for one in suit]
    spare = title.right - 94 - start - sum(map(width_of, letters))
    apart = min(max(spare * 0.16 / (len(letters) - 1), 8), 26)
    x = start + 6 + min(max((spare - apart * (len(letters) - 1)) * 0.3, 0), 70)
    for letter in letters:
        x = title.lay(letter, x) + apart
    title.lay(title.letter(stop, sized=False), x + 4)
    title.save()


def reletter_pentacles(card):
    rank, first, of, suit, stop = PENTACLES[card]
    title = Title(card)
    firsts = [title.letter(one) for one in first]
    small = [title.letter(one, sized=False) for one in of]
    suits = [title.letter(one) for one in suit]
    dot = title.letter(stop, sized=False)
    nest = [NEST.get(rank[at : at + 2], 0) for at in range(len(rank) - 1)]
    joined = find(*of[1])[1] - find(*of[0])[3]
    wide = sum(map(width_of, [*firsts, *small, *suits, dot])) + sum(nest) + joined
    # The room left over is shared out: between letters, about four times that either side of the
    # "of" and at the ends, and twice before the stop.
    spare = title.right - title.left - wide
    gaps = len(firsts) + len(suits) - 2
    share = spare / (gaps + 18.7)
    apart, words, last = min(share, 15), min(share * 4.2, 62), min(share * 1.9, 26)
    x = title.left + (spare - gaps * apart - 2 * words - last) / 2
    for at, letter in enumerate(firsts):
        x = title.lay(letter, x) + (apart + nest[at] if at < len(nest) else words)
    x = title.lay(small[0], x) + joined
    x = title.lay(small[1], x) + words
    for at, letter in enumerate(suits):
        x = title.lay(letter, x) + (apart if at < len(suits) - 1 else last)
    title.lay(dot, x)
    title.save()


OUT.mkdir(parents=True, exist_ok=True)
for card in WANDS:
    reletter_wands(card)
for card in PENTACLES:
    reletter_pentacles(card)
