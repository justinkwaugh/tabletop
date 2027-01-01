import {
    Goods,
    MonsterIds,
    VesselTypes,
    type Character,
    type Good,
    type GoodCounts,
    type HydratedFeudumGameState,
    type MonsterId,
    type PawnNumber,
    type SpaceId,
    type VesselCounts,
    type VesselType
} from '@tabletop/feudum'
import { GoodsShownSingly, PieceSlotCount } from '$lib/utils/boardGeometry.js'
import type { StagedPiece, VesselMoved } from './boardOffer.js'

export interface GoodStack {
    readonly good: Good
    readonly tokens: number
    readonly count?: number
}

/** R-1.1 In the barn, one token per good up to four, then one token with a count. */
export function goodStacks(goods: Readonly<GoodCounts>): readonly GoodStack[] {
    return Goods.filter((good) => goods[good] > 0).map((good) =>
        goods[good] <= GoodsShownSingly
            ? { good, tokens: goods[good] }
            : { good, tokens: 1, count: goods[good] }
    )
}

export interface GoodKind {
    readonly good: Good
    readonly count: number
}

/** R-1.1 */
export function goodKinds(goods: Readonly<GoodCounts>): readonly GoodKind[] {
    return Goods.filter((good) => goods[good] > 0).map((good) => ({ good, count: goods[good] }))
}

export interface AbandonedVessels {
    readonly vessel: VesselType
    readonly count: number
}

/** R-4.2.2 */
export function vesselsOn(
    state: HydratedFeudumGameState,
    spaceId: SpaceId,
    moved: readonly VesselMoved[] = []
): VesselCounts {
    const counts = { ...state.spaces[spaceId].vessels }
    for (const { spaceId: on, vessel, by } of moved) {
        counts[vessel] += on === spaceId ? by : 0
    }
    return counts
}

/** R-4.2.2 */
export function abandonedVessels(vessels: Readonly<VesselCounts>): readonly AbandonedVessels[] {
    return VesselTypes.filter((vessel) => vessels[vessel] > 0).map((vessel) => ({
        vessel,
        count: vessels[vessel]
    }))
}

export type MapPiece =
    | {
          readonly kind: 'pawn'
          readonly playerId: string
          readonly n: PawnNumber
          readonly character: Character
          readonly vessel?: VesselType
          readonly drunk: boolean
      }
    | { readonly kind: 'monster'; readonly monster: MonsterId; readonly playerId?: string }

/** R-1.1 */
export function pieceKey(piece: MapPiece): string {
    return piece.kind === 'pawn' ? `pawn:${piece.playerId}:${piece.n}` : `monster:${piece.monster}`
}

/** R-4.1, R-3.7.1 */
export function piecesOn(
    state: HydratedFeudumGameState,
    spaceId: SpaceId,
    staged: readonly StagedPiece[] = []
): readonly MapPiece[] {
    const stagedOf = (key: string) => staged.find(({ target }) => target === key)
    const pawns = state.players.flatMap((player) =>
        player.pawns.flatMap((pawn): MapPiece[] => {
            const moved = stagedOf(`pawn:${player.playerId}:${pawn.n}`)
            const vessel = moved ? moved.vessel : pawn.vessel
            return (moved?.to ?? pawn.spaceId) === spaceId && pawn.character
                ? [
                      {
                          kind: 'pawn',
                          playerId: player.playerId,
                          n: pawn.n,
                          character: pawn.character,
                          ...(vessel ? { vessel } : {}),
                          drunk: pawn.wine === 'drunk'
                      }
                  ]
                : []
        })
    )
    const monsters = MonsterIds.flatMap((monster): MapPiece[] => {
        const { spaceId: at, playerId } = state.monsters[monster]
        return (stagedOf(`monster:${monster}`)?.to ?? at) === spaceId
            ? [{ kind: 'monster', monster, ...(playerId ? { playerId } : {}) }]
            : []
    })
    return [...pawns, ...monsters]
}

/** R-4.1 */
export function firstOf(
    pieces: readonly MapPiece[],
    goesFirst: (piece: MapPiece) => boolean
): readonly MapPiece[] {
    return [...pieces.filter(goesFirst), ...pieces.filter((piece) => !goesFirst(piece))]
}

export function slottedPieces(pieces: readonly MapPiece[]): {
    readonly shown: readonly MapPiece[]
    readonly folded: readonly MapPiece[]
    readonly more: number
} {
    const folded = pieces.slice(PieceSlotCount)
    return { shown: pieces.slice(0, PieceSlotCount), folded, more: folded.length }
}
