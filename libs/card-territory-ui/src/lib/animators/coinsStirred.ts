import type { Point } from '@tabletop/common'
import type { Space } from '@tabletop/card-territory'
import { type CardLayout, liesAcross } from '../board/geometry.js'
import { type Box, lyingCoins, overlap } from '../board/lyingCoins.js'
import { screenCentre, spaceKey } from '../board/placement.js'
import type { TableTerritory } from '../board/tableBoard.js'
import type { BoardView } from '../board/view.js'

// A space whose card a move changes: whether the cards slide out from it and in, and how high over
// the table they go, on the board, by it. One that flies does so over the whole table.
export type CardChange = { space: Space; slides: boolean; lift: number }

// A pyramid sliding along the table through `points`, on screen, drawn at `depth`: how far it
// reaches either side of where it is, and up the screen.
export type PieceSlide = { points: readonly Point[]; depth: number; reach: number; tall: number }

// The spaces whose coins lie with their cards while a move plays, rather than standing among the
// pyramids: those whose card changes, and those a card or pyramid would pass under the coins of on
// its way.
export function coinsStirred(
    layout: CardLayout,
    view: BoardView,
    cards: readonly TableTerritory[],
    changes: readonly CardChange[],
    slides: readonly PieceSlide[]
): Set<string> {
    const stirred = new Set(changes.map(({ space }) => spaceKey(space)))
    const swept = changes.map((change) => cardSweep(layout, view, change))
    const passed = slides.map((slide) => ({ depth: slide.depth, box: slideSweep(view, slide) }))
    for (const card of cards) {
        const crossed = lyingCoins(layout, view, card).some(
            ({ box, depth }) =>
                swept.some((sweep) => overlap(sweep, box)) ||
                passed.some((slide) => depth < slide.depth && overlap(slide.box, box))
        )
        if (crossed) stirred.add(spaceKey(card))
    }
    return stirred
}

function cardSweep(layout: CardLayout, view: BoardView, { space, slides, lift }: CardChange): Box {
    const centre = screenCentre(layout, view, space)
    const { short, long } = layout.shape
    const across = liesAcross(layout, space)
    const width = across ? long : short
    const depth = (across ? short : long) * view.tilt
    // A card slides its own length, and a little more, to be clear of its space.
    const out = slides ? 1.6 : 0.5
    return {
        left: centre.x - width * out,
        right: centre.x + width * out,
        top: centre.y - depth * out - lift,
        bottom: centre.y + depth * out
    }
}

function slideSweep(view: BoardView, { points, reach, tall }: PieceSlide): Box {
    const xs = points.map(({ x }) => x)
    const ys = points.map(({ y }) => y)
    return {
        left: Math.min(...xs) - reach,
        right: Math.max(...xs) + reach,
        top: Math.min(...ys) - Math.max(tall * view.rise, reach * view.tilt),
        bottom: Math.max(...ys) + reach * view.tilt
    }
}
