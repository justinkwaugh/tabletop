import { assertExists } from '@tabletop/common'
import type { GuildId, HydratedFeudumGameState } from '@tabletop/feudum'

/** R-4.5.3, R-4.7 Real stars, so a recompute keeps it. */
export function holdRank(
    state: HydratedFeudumGameState,
    seat: string,
    guild: GuildId,
    reeve: boolean
): void {
    const { pawns } = state.getPlayerState(seat)
    const standing = pawns.find((pawn) => pawn.spaceId !== undefined)
    assertExists(standing?.spaceId, `R-1.1 ${seat} has a pawn on the map`)
    const spare =
        pawns.find((pawn) => pawn.spaceId === undefined) ??
        pawns.find(
            (pawn) =>
                pawn.character !== undefined &&
                pawns.filter(({ character }) => character === pawn.character).length > 1
        )
    assertExists(spare, `R-1.1 ${seat} has a pawn to spare`)
    spare.character = guild
    spare.spaceId = standing.spaceId
    state.recomputeRanks(seat)
    const track = state.guilds.tracks[guild]
    assertExists(
        track.master?.playerId === seat ? track.master : undefined,
        `${seat} masters ${guild}`
    )
    track.master = { playerId: seat, reeve }
}
