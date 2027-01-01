import {
    type HydratedFeudumGameState,
    type MonsterId,
    type MovePieceOffer,
    pinningMonsters
} from '@tabletop/feudum'
import { pieceTarget, type ChipNote, type PickTarget, type StagedPiece } from './boardOffer.js'
import { monsterName } from './siteCard.js'

/** R-4.2.4 */
export function heldNote(monster: MonsterId): ChipNote {
    return {
        kind: 'threat',
        label: `Held by the ${monsterName(monster)}`,
        art: [{ kind: 'monster', monster }, { kind: 'lock' }]
    }
}

/** R-4.2.4 */
export function heldPawns(
    state: HydratedFeudumGameState,
    pieces: readonly MovePieceOffer[],
    staged: readonly StagedPiece[] = []
): readonly PickTarget[] {
    return pieces.flatMap(({ piece, pinned }): PickTarget[] => {
        if (!pinned || piece.kind !== 'pawn') {
            return []
        }
        const target = pieceTarget(piece)
        const { pawns } = state.getPlayerState(piece.playerId)
        const spaceId =
            staged.find((moved) => moved.target === target)?.to ??
            pawns.find(({ n }) => n === piece.n)?.spaceId
        const [monster] = spaceId ? pinningMonsters(state, piece.playerId, spaceId) : []
        return monster ? [{ target, notes: [heldNote(monster)], unlit: true }] : []
    })
}
