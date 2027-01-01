import type { PyramidSize } from '@tabletop/card-territory'
import { coinEdge, coinSlots, coinZone } from './coins.js'
import { cardRules, drawnAsMajor } from './cardRules.js'
import { coinLook } from './coinLook.svelte.js'
import { faceDodgeBoxes } from './dodge.js'
import type { DodgeCircle } from './dodgeZones.js'
import type { CardLayout } from './geometry.js'
import { placeOnBoard, type PlacedPiece, type Remembered } from './placement.js'
import type { PyramidColor } from './pyramid.js'
import type { Footprint } from './slots.js'
import type { TableBoard, TablePyramid } from './tableBoard.js'
import type { BoardView } from './view.js'
import { faceZone, nameZone } from './zones.js'

// The pyramids of a board where the board draws them, far ones first, with the colours and
// sizes given. Pyramids keep clear of a card's coins and, where they can, its name; a lone one
// stands aside from what tells its face.
export function placeBoard(
    board: TableBoard,
    rules: {
        colorOf: (pieceId: number) => PyramidColor
        sizeOf: (pieceId: number) => PyramidSize
    },
    layout: CardLayout,
    view: BoardView,
    remembered?: Remembered
): PlacedPiece<TablePyramid>[] {
    return placeOnBoard(
        board.pyramids,
        {
            ...rules,
            keepOffOn: (space, card) => {
                const territory = board.territories.find(
                    (candidate) => candidate.x === space.x && candidate.y === space.y
                )
                if (!territory) return undefined
                return {
                    clear: coinZone(
                        card,
                        coinSlots(territory.cardId).length,
                        coinEdge(view.tilt, coinLook.placedSize)
                    ),
                    // A minimal face names only the majors.
                    ...((cardRules.named?.(territory.cardId) ??
                    (!layout.plain || drawnAsMajor(territory.cardId)))
                        ? { spare: nameZone(card) }
                        : {}),
                    ...(layout.dodge
                        ? {
                              dodge: dodgeZones(card, territory.cardId, layout.plain ?? false),
                              reach: layout.dodge
                          }
                        : {})
                }
            }
        },
        layout,
        view,
        remembered
    )
}

// What a lone pyramid stands aside from on a card's face (board/dodge.ts), where it lies on the
// card, each with its weight.
export function dodgeZones(
    card: Footprint,
    cardId: number,
    plain: boolean,
    circles?: readonly DodgeCircle[]
) {
    const upright =
        card.across > card.deep
            ? { width: card.deep, height: card.across }
            : { width: card.across, height: card.deep }
    return faceDodgeBoxes(cardId, upright.width, upright.height, plain, circles).map(
        ({ weight, ...box }) => ({ ...faceZone(card, box), weight })
    )
}
