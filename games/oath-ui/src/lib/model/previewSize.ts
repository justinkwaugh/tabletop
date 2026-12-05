import { CardKind, kindOf } from '@tabletop/oath'
import type { CardPreview } from './cardPreview.svelte.js'

// The source art's widths for the wide cards: a banner (920 x 460), a Vision's face
// (1016 x 651) and a site (770 x 596). Drawn no wider, they stay sharp (readiness gate 2).
const BANNER_SOURCE_WIDTH = 920
const VISION_SOURCE_WIDTH = 1016
const SITE_SOURCE_WIDTH = 770

export const UPRIGHT_PREVIEW_CAP = 460

export function previewSourceWidth(preview: CardPreview): number | undefined {
    if (preview.imageSrc) return preview.aspect === 2 ? BANNER_SOURCE_WIDTH : undefined
    if (preview.back !== undefined || !preview.cardId) return undefined
    const kind = kindOf(preview.cardId)
    if (kind === CardKind.Vision) return VISION_SOURCE_WIDTH
    if (kind === CardKind.Site) return SITE_SOURCE_WIDTH
    return undefined
}

export function previewWidth(
    area: { width: number; height: number },
    aspect: number,
    sourceWidth: number | undefined
): number {
    const cap = aspect > 1 && sourceWidth !== undefined ? sourceWidth : UPRIGHT_PREVIEW_CAP
    return Math.round(Math.min(area.width * 0.8, area.height * 0.82 * aspect, cap))
}

// Rule 4 — on a desktop the previous and next cards of a group stand either side of the enlarged
// one, at 60% of their own enlarged size and 16 px off it, the row 24 px clear of the screen's edges.
export const SIDE_CARD_SCALE = 0.6
export const SIDE_CARD_GAP = 16
const SIDE_CARD_MARGIN = 24

/**
 * The one scale the enlarged card, its other side and its side cards share so the row fits the
 * width: the card and its other side (`beside`, with its gap) are centred, a side card each way.
 */
export function pagedScale(
    areaWidth: number,
    width: number,
    beside: number,
    sideWidths: readonly number[]
): number {
    const room = areaWidth / 2 - SIDE_CARD_GAP - SIDE_CARD_MARGIN
    return Math.min(
        1,
        ...sideWidths.map((side) => room / ((width + beside) / 2 + SIDE_CARD_SCALE * side))
    )
}

// The four goal cards (R-2.10, R-3.3.1) stand in a grid like enlarged cards: 20 px apart, each over
// its tag (6 px under the card, 26 px tall), the grid 16 px clear of the screen's edges.
export const GOAL_CARD_ASPECT = 662 / 898
export const GOAL_CARD_GAP = 20
export const GOAL_CARD_TAG_ROOM = 32
const GOAL_CARD_MARGIN = 16

/**
 * Four across or two by two, whichever draws the cards larger in the area, no larger than an
 * upright enlarged card: four across on a desktop, two by two on a phone.
 */
export function goalCardsGrid(area: { width: number; height: number }): {
    columns: 2 | 4
    width: number
} {
    const widthIn = (columns: 2 | 4) => {
        const rows = 4 / columns
        const byWidth =
            (area.width - 2 * GOAL_CARD_MARGIN - (columns - 1) * GOAL_CARD_GAP) / columns
        const byHeight =
            ((area.height - 2 * GOAL_CARD_MARGIN - (rows - 1) * GOAL_CARD_GAP) / rows -
                GOAL_CARD_TAG_ROOM) *
            GOAL_CARD_ASPECT
        return Math.max(0, Math.floor(Math.min(byWidth, byHeight, UPRIGHT_PREVIEW_CAP)))
    }
    const four = widthIn(4)
    const two = widthIn(2)
    return four >= two ? { columns: 4, width: four } : { columns: 2, width: two }
}
