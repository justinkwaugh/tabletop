import { cardRules } from './cardRules.js'
import { CARD_LONG, CARD_SHORT, squareness } from './geometry.js'
import { SQUARE_ACROSS, SQUARE_FOCUS, SQUARE_ZOOM } from './squareFocus.js'

// A square tile shows only the art inside its black frame: the frame and the paper round it, as
// shares of the art's width and height (the frame's inner edge stands 13 to 16 of the art's 400
// across in, as the scans wobble).
export const FRAME = { across: 18 / 400, down: 18 / 686 }

// How a square tile is cut from its art: the zoom, at 1 fitting the inside of the frame to the
// tile's width, and the tile's centre as shares of the art's width and height.
export type SquareCut = { zoom: number; across: number; focus: number }

// The art's size on a tile `side` across at `zoom`, drawn at its own 7:12.
export function artSize(side: number, zoom: number): { width: number; height: number } {
    const width = (side * Math.max(1, zoom)) / (1 - 2 * FRAME.across)
    return { width, height: (width * 12) / 7 }
}

// The cut moved as little as keeps the tile inside the frame.
export function insideFrame(side: number, cut: SquareCut): SquareCut {
    const art = artSize(side, cut.zoom)
    const within = (value: number, frame: number, length: number) => {
        const half = side / 2 / length
        return Math.min(1 - frame - half, Math.max(frame + half, value))
    }
    return {
        zoom: Math.max(1, cut.zoom),
        across: within(cut.across, FRAME.across, art.width),
        focus: within(cut.focus, FRAME.down, art.height)
    }
}

// A card's cut as settled: a title's extra card's own, or the tarot's (board/squareFocus.ts).
function settledCut(cardId: number): SquareCut {
    const extra = cardRules.extraCard(cardId)?.square
    return {
        zoom: SQUARE_ZOOM,
        across: extra?.across ?? SQUARE_ACROSS[cardId] ?? 0.5,
        focus: extra?.focus ?? SQUARE_FOCUS[cardId] ?? 0.5
    }
}

// Where a card's art is drawn on its square tile, centred on 0,0: as settled
// (settledCut), or as given.
export function squareArt(cardId: number, side: number, given?: SquareCut) {
    const cut = insideFrame(side, given ?? settledCut(cardId))
    const art = artSize(side, cut.zoom)
    return { x: -art.width * cut.across, y: -art.height * cut.focus, ...art }
}

// Where a card's art is drawn on a card `width` by `height`, centred on 0,0, upright: whole on a
// tarot card, the square cut (squareArt) on a square tile, and on a card changing shape between
// the two as it flies, the window onto the art between them, as tall for its width as the card,
// so the art is never stretched.
export function cardArt(cardId: number, width: number, height: number, given?: SquareCut) {
    const square = squareness(width, height)
    if (square === 0) return { x: -width / 2, y: -height / 2, width, height }
    if (square === 1) return squareArt(cardId, width, given)
    const cut = insideFrame(1, given ?? settledCut(cardId))
    // The square window's share of the art's width and height, and how much of the whole art's
    // each edge gives up on the way there, `toward` of the way.
    const art = artSize(1, cut.zoom)
    const wide = 1 / art.width
    const tall = 1 / art.height
    const shape = (height / width) * (CARD_SHORT / CARD_LONG)
    const toward = (1 - shape) / (1 - tall - shape * (1 - wide))
    const windowWide = 1 - toward * (1 - wide)
    const drawn = width / windowWide
    return {
        x: -width / 2 - toward * (cut.across - wide / 2) * drawn,
        y: -height / 2 - toward * (cut.focus - tall / 2) * ((drawn * 12) / 7),
        width: drawn,
        height: (drawn * 12) / 7
    }
}
