import type { HydratedFeudumGameState, SpaceId } from '@tabletop/feudum'
import type { StandingSteps } from '$lib/animators/boardPlan.js'
import { PawnSize } from '$lib/utils/boardGeometry.js'
import { isPickable } from './boardChrome.js'
import {
    monsterTarget,
    pawnTarget,
    roleOf,
    type BoardOffer,
    type BoardTarget
} from './boardOffer.js'
import { firstOf, piecesOn, slottedPieces, type MapPiece } from './mapView.js'

export const PieceFrame = PawnSize + 8

export function targetOf(piece: MapPiece): BoardTarget {
    return piece.kind === 'pawn'
        ? pawnTarget(piece.playerId, piece.n)
        : monsterTarget(piece.monster)
}

/** R-4.1 It can be pressed, or could at the send. */
export function takesSlotFirst(offer: BoardOffer, target: BoardTarget): boolean {
    return isPickable(roleOf(offer, target)) || offer.first?.has(target) === true
}

export function standingOf(offer: BoardOffer, steps: number): StandingSteps {
    return {
        steps,
        staged: offer.staged ?? [],
        ...(offer.vesselsMoved ? { vesselsMoved: offer.vesselsMoved } : {}),
        first: new Set([...offer.targets.keys()].filter((target) => takesSlotFirst(offer, target)))
    }
}

/** R-4.1 */
export function shownOn(state: HydratedFeudumGameState, offer: BoardOffer, spaceId: SpaceId) {
    const pieces = piecesOn(state, spaceId, offer.staged)
    return slottedPieces(firstOf(pieces, (piece) => takesSlotFirst(offer, targetOf(piece))))
}
