import * as Type from 'typebox'
import { EMPIRES, Empire } from '../components/empires.js'
import {
    Connection,
    REGIONS,
    Region,
    connectionBetween,
    connectionsOf
} from '../components/regions.js'
import { Capability } from '../components/khyberKnives.js'
import { HIGHEST_RANK, cardDefinition } from '../components/cards.js'
import { actingRank } from './badal.js'
import type { HydratedPaxGameState } from './gameState.js'
import { rightmostDue, rowEndDue, type Due } from './market.js'
import { favorHolder } from './influence.js'
import type { HydratedPaxPlayerState } from './playerState.js'
import { AskKind } from './tasks.js'

export enum TargetKind {
    Army = 'army',
    Tribe = 'tribe',
    Road = 'road'
}

export type Target = Type.Static<typeof Target>
export const Target = Type.Union([
    Type.Object({ kind: Type.Literal(TargetKind.Army) }),
    Type.Object({ kind: Type.Literal(TargetKind.Tribe), playerId: Type.String() }),
    Type.Object({ kind: Type.Literal(TargetKind.Road), connection: Type.Enum(Connection) })
])

export const BAGGAGE_COST = 2

export function baggageDue(state: HydratedPaxGameState, favored: boolean): Due {
    return favored ? rowEndDue(state.market) : rightmostDue(state.market, BAGGAGE_COST)
}

export type March = { from: Region; to?: Region; armies?: number; tribes?: number }

export function hasFavor(
    state: HydratedPaxGameState,
    playerId: string,
    empire: Empire,
    favors: boolean
): boolean {
    return favors && favorHolder(state, empire)?.playerId === playerId
}

export function mayBoost(
    state: HydratedPaxGameState,
    player: HydratedPaxPlayerState,
    cardId: number,
    favors: boolean,
    badal = 0
): boolean {
    return (
        actingRank(state, cardId, badal) < HIGHEST_RANK &&
        player.rupees > 0 &&
        hasFavor(state, player.playerId, Empire.Russian, favors)
    )
}

export function needsBaggage(
    state: HydratedPaxGameState,
    empire: Empire,
    from: Region,
    to: Region
): boolean {
    const connection = connectionBetween(from, to)
    return connection !== undefined && state.roads(connection, empire) === 0
}

export function hasOwnSpyIn(
    state: HydratedPaxGameState,
    playerId: string,
    region: Region
): boolean {
    return state
        .spySeats(playerId)
        .some(({ card }) => cardDefinition(card.cardId).region === region)
}

// Rule E13.2: a spy on any card of the region, one's own or of a player who consents.
export function hasIntel(state: HydratedPaxGameState, playerId: string, region: Region): boolean {
    return (
        hasOwnSpyIn(state, playerId, region) ||
        state.turn.agreed.some(
            (ask) =>
                ask.kind === AskKind.Intel &&
                ask.region === region &&
                hasOwnSpyIn(state, ask.playerId, region)
        )
    )
}

// The tribes a player has in a region that fight as armies do, for a player with Jihad.
export function fightersIn(
    state: HydratedPaxGameState,
    player: HydratedPaxPlayerState,
    region: Region
): number {
    return player.commands(Capability.Jihad) ? state.tribes(region, player.playerId) : 0
}

// The units in the battle group once it stands where it will fight.
export function battleGroup(
    state: HydratedPaxGameState,
    player: HydratedPaxPlayerState,
    march: March
): number {
    const standing = (region: Region) =>
        state.armies(region, player.empire()) + fightersIn(state, player, region)
    if (march.to === undefined) return standing(march.from)
    return standing(march.to) + (march.armies ?? 0) + (march.tribes ?? 0)
}

// How many tribes can be among the attackers that fall, from a battle group already in place.
export function tribeLosses(
    state: HydratedPaxGameState,
    player: HydratedPaxPlayerState,
    region: Region,
    losses: number
): { least: number; most: number } {
    return {
        least: Math.max(0, losses - state.armies(region, player.empire())),
        most: Math.min(losses, fightersIn(state, player, region))
    }
}

// Whether a campaign of this rank costs no army for those it eliminates.
export function isUnscathed(player: HydratedPaxPlayerState, rank: number): boolean {
    return rank === 1 && player.commands(Capability.GuerrillaWarfare)
}

export type Defenses = {
    armies: number
    tribes: Record<string, number>
    // The players whose tribes defend as armies do.
    fighters: readonly string[]
    roads: Partial<Record<Connection, number>>
}

export function defensesOf(
    state: HydratedPaxGameState,
    region: Region,
    defender: Empire
): Defenses {
    const tribes = Object.fromEntries(
        state
            .loyalPlayers(defender)
            .map((player): [string, number] => [
                player.playerId,
                state.tribes(region, player.playerId)
            ])
            .filter(([, count]) => count > 0)
    )
    const roads = Object.fromEntries(
        connectionsOf(region)
            .map((connection): [Connection, number] => [
                connection,
                state.roads(connection, defender)
            ])
            .filter(([, count]) => count > 0)
    )
    const fighters = Object.keys(tribes).filter((playerId) =>
        state.getPlayerState(playerId).commands(Capability.Jihad)
    )
    return { armies: state.armies(region, defender), tribes, fighters, roads }
}

export function hasDefenses(defenses: Defenses): boolean {
    return (
        defenses.armies > 0 ||
        Object.keys(defenses.tribes).length > 0 ||
        Object.keys(defenses.roads).length > 0
    )
}

export function possibleDefenders(
    state: HydratedPaxGameState,
    region: Region,
    attacker: Empire
): Empire[] {
    return EMPIRES.filter(
        (empire) => empire !== attacker && hasDefenses(defensesOf(state, region, empire))
    )
}

export type Battle = {
    attackers: number
    hits: number
    defenses: Defenses
    intel: boolean
    unscathed: boolean
}

export function targetProblem(battle: Battle, target: Target): string | undefined {
    if (battle.hits <= 0) return 'The campaign can eliminate no more units'
    if (battle.attackers <= 0) return 'No attacking armies are left'
    const { armies, tribes, fighters, roads } = battle.defenses
    if (target.kind === TargetKind.Army) {
        return armies > 0 ? undefined : 'There is no enemy army left there'
    }
    if (armies > 0 && !battle.intel) return 'The defending armies must be eliminated first'
    const fights = target.kind === TargetKind.Tribe && fighters.includes(target.playerId)
    if (!battle.intel && !fights && fighters.some((playerId) => (tribes[playerId] ?? 0) > 0)) {
        return 'The tribes that fight as armies must be eliminated first'
    }
    const count =
        target.kind === TargetKind.Tribe
            ? (tribes[target.playerId] ?? 0)
            : (roads[target.connection] ?? 0)
    return count > 0 ? undefined : 'There is nothing left to attack there'
}

// Whether a unit takes one of the attackers with it.
export function strikesBack({ unscathed, defenses }: Battle, target: Target): boolean {
    if (unscathed) return false
    return (
        target.kind === TargetKind.Army ||
        (target.kind === TargetKind.Tribe && defenses.fighters.includes(target.playerId))
    )
}

// The battle after one more unit falls.
export function strike(before: Battle, target: Target): Battle {
    const battle = {
        ...before,
        attackers: before.attackers - (strikesBack(before, target) ? 1 : 0)
    }
    const { armies, tribes, fighters, roads } = battle.defenses
    const hits = battle.hits - 1
    switch (target.kind) {
        case TargetKind.Army:
            return {
                ...battle,
                hits,
                defenses: { armies: armies - 1, tribes, fighters, roads }
            }
        case TargetKind.Tribe: {
            const left = (tribes[target.playerId] ?? 0) - 1
            return {
                ...battle,
                hits,
                defenses: {
                    armies,
                    tribes: { ...tribes, [target.playerId]: left },
                    fighters,
                    roads
                }
            }
        }
        case TargetKind.Road: {
            const left = (roads[target.connection] ?? 0) - 1
            return {
                ...battle,
                hits,
                defenses: {
                    armies,
                    tribes,
                    fighters,
                    roads: { ...roads, [target.connection]: left }
                }
            }
        }
    }
}

export function availableTargets(battle: Battle): Target[] {
    const targets: Target[] = [
        { kind: TargetKind.Army },
        ...Object.keys(battle.defenses.tribes).map((playerId): Target => ({
            kind: TargetKind.Tribe,
            playerId
        })),
        ...connectionsWithRoads(battle).map((connection): Target => ({
            kind: TargetKind.Road,
            connection
        }))
    ]
    return targets.filter((target) => targetProblem(battle, target) === undefined)
}

function connectionsWithRoads(battle: Battle): Connection[] {
    return Object.values(Connection).filter(
        (connection) => (battle.defenses.roads[connection] ?? 0) > 0
    )
}

// Where a player has units that can set out on a campaign.
export function musteringRegions(
    state: HydratedPaxGameState,
    player: HydratedPaxPlayerState
): Region[] {
    return REGIONS.filter(
        (region) =>
            state.armies(region, player.empire()) > 0 || fightersIn(state, player, region) > 0
    )
}
