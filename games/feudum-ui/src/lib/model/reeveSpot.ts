import {
    GuildTrackSpaces,
    rankOf,
    type GuildId,
    type GuildTrackSpace,
    type HydratedFeudumGameState
} from '@tabletop/feudum'

export type ReeveSpace = GuildTrackSpace['id']

/** R-4.7 No reeve stands on an apprentice's rank. */
export function reeveSpaceOf(
    state: HydratedFeudumGameState,
    playerId: string,
    guildId: GuildId
): ReeveSpace | undefined {
    const rank = rankOf(state.guilds.tracks[guildId], playerId)
    if (rank !== 'journeyman' && rank !== 'master') {
        return undefined
    }
    return GuildTrackSpaces.find((space) => space.guild === guildId && space.rank === rank)?.id
}

/** R-4.7 */
export function reeveGuildOf(id: string): GuildId | undefined {
    return GuildTrackSpaces.find((space) => space.id === id)?.guild
}

/** R-4.7 */
export function reeveSpaceNamed(id: string): ReeveSpace | undefined {
    return GuildTrackSpaces.find((space) => space.id === id)?.id
}
