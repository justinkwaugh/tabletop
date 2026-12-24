import * as Type from 'typebox'
import { EMPIRES, Empire } from '../components/empires.js'
import {
    Connection,
    REGIONS,
    Region,
    connectionBetween,
    connectionsOf
} from '../components/regions.js'
import { cardDefinition } from '../components/cards.js'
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

export const HIGHEST_RANK = 3
export const BAGGAGE_COST = 2

export function baggageDue(state: HydratedPaxGameState, favored: boolean): Due {
    return favored ? rowEndDue(state.market) : rightmostDue(state.market, BAGGAGE_COST)
}

export type March = { from: Region; to?: Region; armies?: number }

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
    favors: boolean
): boolean {
    return (
        cardDefinition(cardId).rank < HIGHEST_RANK &&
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

// The armies in the battle group once it stands where it will fight.
export function battleGroup(state: HydratedPaxGameState, empire: Empire, march: March): number {
    if (march.to === undefined) return state.armies(march.from, empire)
    return state.armies(march.to, empire) + (march.armies ?? 0)
}

export type Defenses = {
    armies: number
    tribes: Record<string, number>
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
    return { armies: state.armies(region, defender), tribes, roads }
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

export type Battle = { attackers: number; hits: number; defenses: Defenses; intel: boolean }

export function targetProblem(battle: Battle, target: Target): string | undefined {
    if (battle.hits <= 0) return 'The campaign can eliminate no more units'
    if (battle.attackers <= 0) return 'No attacking armies are left'
    const { armies, tribes, roads } = battle.defenses
    if (target.kind === TargetKind.Army) {
        return armies > 0 ? undefined : 'There is no enemy army left there'
    }
    if (armies > 0 && !battle.intel) return 'The defending armies must be eliminated first'
    const count =
        target.kind === TargetKind.Tribe
            ? (tribes[target.playerId] ?? 0)
            : (roads[target.connection] ?? 0)
    return count > 0 ? undefined : 'There is nothing left to attack there'
}

// The battle after one more unit falls; an army takes one of the attackers with it.
export function strike(battle: Battle, target: Target): Battle {
    const { armies, tribes, roads } = battle.defenses
    const hits = battle.hits - 1
    switch (target.kind) {
        case TargetKind.Army:
            return {
                ...battle,
                hits,
                attackers: battle.attackers - 1,
                defenses: { armies: armies - 1, tribes, roads }
            }
        case TargetKind.Tribe: {
            const left = (tribes[target.playerId] ?? 0) - 1
            return {
                ...battle,
                hits,
                defenses: { armies, tribes: { ...tribes, [target.playerId]: left }, roads }
            }
        }
        case TargetKind.Road: {
            const left = (roads[target.connection] ?? 0) - 1
            return {
                ...battle,
                hits,
                defenses: { armies, tribes, roads: { ...roads, [target.connection]: left } }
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

export function regionsWithArmies(state: HydratedPaxGameState, empire: Empire): Region[] {
    return REGIONS.filter((region) => state.armies(region, empire) > 0)
}
