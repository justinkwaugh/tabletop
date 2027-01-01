import {
    GuildIds,
    rankOf,
    ranksInPlay,
    type GuildId,
    type GuildRank,
    type HydratedFeudumGameState
} from '@tabletop/feudum'
import { seatOrder } from './seatPanel.js'

/** R-4.5-H1 No rank is recomputed: the track holds the places. */

export interface StandingHolder {
    readonly playerId: string
    readonly name: string
    readonly stars: number
}

export interface StandingPlace {
    readonly rank: GuildRank
    readonly holder: StandingHolder | undefined
}

/** R-4.5.2 With no marker in supply a seat cannot join; with one, it is outranked off the track. */
export type PlacelessReason = 'no marker' | 'outranked'

export interface StandingOther {
    readonly playerId: string
    readonly name: string
    readonly stars: number
    readonly reason: PlacelessReason
    readonly label: string
}

export interface StandingRow {
    readonly guild: GuildId
    /** R-4.5.3 From the top, an apprentice only at four or five seats. */
    readonly places: readonly StandingPlace[]
    readonly others: readonly StandingOther[]
}

export function starsSaid(stars: number): string {
    return `${stars} ${stars === 1 ? 'star' : 'stars'}`
}

/** R-4.5.2, R-4.5.3 */
export function placelessIn(
    state: HydratedFeudumGameState,
    guild: GuildId,
    nameOf: (playerId: string) => string
): readonly StandingOther[] {
    const track = state.guilds.tracks[guild]
    return seatOrder(state).flatMap((playerId): StandingOther[] => {
        const stars = state.statusStars(playerId, guild)
        if (stars === 0 || rankOf(track, playerId) !== undefined) {
            return []
        }
        const name = nameOf(playerId)
        const reason: PlacelessReason =
            state.getPlayerState(playerId).influenceSupply > 0 ? 'outranked' : 'no marker'
        return [{ playerId, name, stars, reason, label: `${name}, ${starsSaid(stars)}, ${reason}` }]
    })
}

export function guildStandingsOf(
    state: HydratedFeudumGameState,
    nameOf: (playerId: string) => string
): readonly StandingRow[] {
    const ranks = ranksInPlay(state.players.length)
    return GuildIds.map((guild): StandingRow => {
        const track = state.guilds.tracks[guild]
        const places = ranks.map((rank): StandingPlace => {
            const held = track[rank]
            if (!held) {
                return { rank, holder: undefined }
            }
            const holder = {
                playerId: held.playerId,
                name: nameOf(held.playerId),
                stars: state.statusStars(held.playerId, guild)
            }
            return { rank, holder }
        })
        return { guild, places, others: placelessIn(state, guild, nameOf) }
    })
}
