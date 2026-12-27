import { cardDefinition } from '../components/cards.js'
import { EMPIRES, type Empire } from '../components/empires.js'
import { Capability } from '../components/khyberKnives.js'
import { MODES, Mode, UNIT_OF_MODE } from '../components/modes.js'
import type { Region } from '../components/regions.js'
import type { HydratedPaxGameState } from './gameState.js'
import { SpyPost } from './pieces.js'
import type { HydratedPaxPlayerState } from './playerState.js'

export type InfluenceSources = {
    loyaltyCard: number
    prizes: number
    gifts: number
    patriots: number
    spies: number
}

export function bandEmpire(cardId: number, post: SpyPost): Empire | undefined {
    const card = cardDefinition(cardId)
    if (post === SpyPost.Patriot) return card.patriot
    return post === SpyPost.Prize ? card.prize : undefined
}

export function influenceSources(
    state: HydratedPaxGameState,
    player: HydratedPaxPlayerState,
    empire: Empire
): InfluenceSources {
    const loyal = player.loyalty === empire
    const spies = state
        .spySeats(player.playerId)
        .filter(({ card, post }) => bandEmpire(card.cardId, post) === empire).length
    const worth = (doubling: Capability) => (player.commands(doubling) ? 2 : 1)
    return {
        loyaltyCard: loyal && player.loyaltyCard !== undefined ? 1 : 0,
        prizes: loyal ? player.prizes.length : 0,
        gifts: loyal ? player.gifts.length * worth(Capability.KohINoor) : 0,
        patriots: loyal ? player.patriots().length * worth(Capability.Trustworthy) : 0,
        spies
    }
}

export function influence(
    state: HydratedPaxGameState,
    player: HydratedPaxPlayerState,
    empire: Empire
): number {
    return Object.values(influenceSources(state, player, empire)).reduce(
        (sum, count) => sum + count,
        0
    )
}

export type Rating = {
    player: HydratedPaxPlayerState
    score: number
    stars: number
    rupees: number
}

// Best first: by score, then by the tie-breaker of rule A3, military stars and then rupees.
export function ratings(
    players: readonly HydratedPaxPlayerState[],
    score: (player: HydratedPaxPlayerState) => number
): Rating[] {
    return players
        .map((player) => ({
            player,
            score: score(player),
            stars: player.stars(Mode.Military),
            rupees: player.rupees
        }))
        .toSorted((a, b) => b.score - a.score || b.stars - a.stars || b.rupees - a.rupees)
}

export function level(a: Rating, b: Rating): boolean {
    return a.score === b.score && a.stars === b.stars && a.rupees === b.rupees
}

// More than one when even the tie-breaker cannot part them.
export function leaders(ranked: readonly Rating[]): HydratedPaxPlayerState[] {
    return ranked.filter((rating) => level(rating, ranked[0])).map((rating) => rating.player)
}

function soleLeader(ranked: readonly Rating[]): HydratedPaxPlayerState | undefined {
    const [first, ...others] = leaders(ranked)
    return others.length === 0 ? first : undefined
}

// Rule B7: the player with the most influence holds an empire's Favor card, and nobody does while
// the tie-breaker cannot part the leaders.
export function favorHolder(
    state: HydratedPaxGameState,
    empire: Empire
): HydratedPaxPlayerState | undefined {
    return soleLeader(ratings(state.players, (player) => influence(state, player, empire)))
}

export function unitsIn(
    state: HydratedPaxGameState,
    player: HydratedPaxPlayerState,
    region: Region
): number {
    return state.tribes(region, player.playerId) + state.armies(region, player.empire())
}

// Rule E11.2: the ruler of a region has a tribe there and more tribes and loyal armies than
// anyone else.
export function rulerOf(
    state: HydratedPaxGameState,
    region: Region
): HydratedPaxPlayerState | undefined {
    const ruler = soleLeader(ratings(state.players, (player) => unitsIn(state, player, region)))
    return ruler && state.tribes(region, ruler.playerId) > 0 ? ruler : undefined
}

export type SupremacyCheck = {
    empire: Empire
    units: number
    rivals: number
    // Modes the empire has no unit of.
    missing: Mode[]
    supreme: boolean
}

export function supremacyCheck(
    state: HydratedPaxGameState,
    empire: Empire,
    regime: Mode = state.regime
): SupremacyCheck {
    const counts = state.empiresByUnits(UNIT_OF_MODE[regime])
    const units = counts[empire]
    const rivals = EMPIRES.reduce((sum, other) => sum + counts[other], 0) - units
    const missing = MODES.filter((mode) => state.unitTotal(empire, UNIT_OF_MODE[mode]) === 0)
    return { empire, units, rivals, missing, supreme: units > rivals && missing.length === 0 }
}

export function supremeEmpire(state: HydratedPaxGameState): Empire | undefined {
    return EMPIRES.find((empire) => supremacyCheck(state, empire).supreme)
}
