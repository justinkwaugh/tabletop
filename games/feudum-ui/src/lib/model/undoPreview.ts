import type { GameAction, Point } from '@tabletop/common'
import {
    isMigrate,
    isMove,
    Spaces,
    type HydratedFeudumGameState,
    type Move,
    type PieceRef,
    type RouteId,
    type SpaceId,
    type VesselType
} from '@tabletop/feudum'
import { routeOfStep, spaceGeometry } from '$lib/utils/boardGeometry.js'
import { pieceTarget, type BoardOffer } from './boardOffer.js'
import { pieceKey, piecesOn, type MapPiece } from './mapView.js'
import type { StepsTakenBack } from './moveDraft.svelte.js'
import { shownOn } from './spaceChips.js'

export interface UndoPreview {
    readonly pieces: readonly {
        readonly piece: MapPiece
        readonly at: Point
        readonly raised: boolean
    }[]
    readonly roads: readonly RouteId[]
}

interface PutBack {
    readonly piece: MapPiece
    readonly spaceId: SpaceId
}

function pieceNow(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    ref: PieceRef
): PutBack | undefined {
    const key = pieceTarget(ref)
    return Spaces.flatMap(({ id }) =>
        piecesOn(state, id, offer.staged).map((piece) => ({ piece, spaceId: id }))
    ).find(({ piece }) => pieceKey(piece) === key)
}

function riding(piece: MapPiece, vessel: VesselType | undefined): MapPiece {
    if (piece.kind === 'monster') {
        return piece
    }
    const { vessel: _now, ...pawn } = piece
    return vessel ? { ...pawn, vessel } : pawn
}

function previewOf(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    back: readonly PutBack[],
    roads: readonly (RouteId | undefined)[],
    raised: boolean
): UndoPreview {
    const pieces = back.flatMap(({ piece, spaceId }, index) => {
        const before = back.slice(0, index).filter((one) => one.spaceId === spaceId).length
        const at = spaceGeometry(spaceId).pieceSlots.at(
            shownOn(state, offer, spaceId).shown.length + before
        )
        return at ? [{ piece, at, raised }] : []
    })
    return { pieces, roads: roads.filter((road) => road !== undefined) }
}

/** R-3.7.1 */
export function stagedUndoPreview(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    { piece, steps, to, vessel }: StepsTakenBack
): UndoPreview {
    const now = pieceNow(state, offer, piece)
    return previewOf(
        state,
        offer,
        now ? [{ piece: riding(now.piece, vessel), spaceId: to }] : [],
        steps.map(routeOfStep),
        true
    )
}

/** R-3.7 */
function movedBack(state: HydratedFeudumGameState, offer: BoardOffer, move: Move): PutBack[] {
    const { playerId, godspeed, metadata } = move
    const steps = [
        ...move.steps.map((step, index) => ({ step, record: metadata?.steps[index] })),
        ...(godspeed
            ? [
                  {
                      step: {
                          ...godspeed,
                          piece: { kind: 'pawn', playerId, n: godspeed.pawn } satisfies PieceRef
                      },
                      record: metadata?.godspeed
                  }
              ]
            : [])
    ]
    const first = new Map<string, PutBack>()
    for (const { step, record } of steps) {
        const now = pieceNow(state, offer, step.piece)
        const key = pieceTarget(step.piece)
        if (now && record && !first.has(key)) {
            // R-4.2.2 A step that neither placed nor boarded a vessel was ridden on the pawn's own.
            const rode = record.left ?? (step.vessel ? undefined : record.vessel)
            first.set(key, { piece: riding(now.piece, rode), spaceId: record.from })
        }
    }
    return [...first].flatMap(([key, put]) =>
        piecesOn(state, put.spaceId).some((piece) => pieceKey(piece) === key) ? [] : [put]
    )
}

/** Told from its Action as this seat holds it. */
export function sentUndoPreview(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    action: GameAction
): UndoPreview | undefined {
    if (isMove(action)) {
        const { metadata } = action
        const records = [
            ...(metadata?.steps ?? []),
            ...(metadata?.godspeed ? [metadata.godspeed] : [])
        ]
        return previewOf(
            state,
            offer,
            movedBack(state, offer, action),
            records.map(({ routeId }) => routeId),
            false
        )
    }
    if (isMigrate(action) && action.metadata?.left) {
        const { spaceId, character, vessel } = action.metadata.left
        const { playerId, pawn: n } = action
        return previewOf(
            state,
            offer,
            [
                {
                    piece: {
                        kind: 'pawn',
                        playerId,
                        n,
                        character,
                        drunk: false,
                        ...(vessel ? { vessel } : {})
                    },
                    spaceId
                }
            ],
            [],
            false
        )
    }
    return undefined
}
