import { ActionSource, assertExists, getPrng, type GameAction } from '@tabletop/common'
import {
    ActionType,
    DETROIT,
    Decision,
    MachineState,
    RAILROAD_IDS,
    availableDecisions,
    buildChoices,
    buildCost,
    cubesLeft,
    developableHexes,
    mapHex,
    offerableRailroads,
    sharesHeld,
    smallestBid,
    type HexId,
    type HydratedWabashGameState
} from '@tabletop/wabash-cannonball'
import { hydrated, played, startTable, type PlayedTable } from './sessionHarness.js'

type RandomFunction = () => number

// How a scripted seat plays: how often it takes each Decision, offers a share, develops a hex
// (Detroit first, if it may), builds rather than stops and where to, and bids rather than passes
// and how far over the smallest bid.
export type Policy = {
    decisions: Record<Decision, number>
    offerShare: number
    developHex: number
    detroitFirst: boolean
    expandRailroad: number
    keepBuilding: number
    // West, the cheapest hex, or a hex to head for.
    buildToward: 'west' | 'cheapest' | HexId
    // Expand the held railroad with the fewest cubes left, rather than any.
    expandFewestCubes: boolean
    bid: number
    raise: number
}

export const LEANS_TO_EXPANSION: Policy = {
    decisions: {
        [Decision.Capitalization]: 1,
        [Decision.Development]: 1,
        [Decision.Expansion]: 3
    },
    offerShare: 0.6,
    developHex: 0.9,
    detroitFirst: false,
    expandRailroad: 0.95,
    keepBuilding: 0.95,
    buildToward: 'west',
    expandFewestCubes: false,
    bid: 0.5,
    raise: 3
}

// Every seat races its railroads to Chicago and funds them, so games reach the Wabash and
// railroads meet in the cities on the way.
export const RACES_TO_CHICAGO: Policy = {
    ...LEANS_TO_EXPANSION,
    decisions: {
        [Decision.Capitalization]: 2,
        [Decision.Development]: 1,
        [Decision.Expansion]: 6
    },
    offerShare: 0.9,
    developHex: 0.5,
    expandRailroad: 1,
    keepBuilding: 1,
    buildToward: 'chicago',
    bid: 0.7,
    raise: 5
}

// Every seat spends its railroads' cubes: the railroad with the fewest left, on the cheapest hex,
// funded by bids well over the smallest, so three railroads can run out of track.
export const SPENDS_TRACK: Policy = {
    ...RACES_TO_CHICAGO,
    decisions: {
        [Decision.Capitalization]: 2,
        [Decision.Development]: 2,
        [Decision.Expansion]: 8
    },
    offerShare: 0.7,
    developHex: 1,
    buildToward: 'cheapest',
    expandFewestCubes: true,
    bid: 0.8,
    raise: 8
}

// Every seat heads its railroads for one city, so that they meet there.
export function meetsAt(hexId: HexId): Policy {
    return { ...RACES_TO_CHICAGO, buildToward: hexId }
}

function steps(from: HexId, to: HexId): number {
    const a = mapHex(from).coords
    const b = mapHex(to).coords
    const dq = a.q - b.q
    const dr = a.r - b.r
    return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2
}

function pick<T>(random: RandomFunction, choices: readonly T[]): T | undefined {
    return choices.length === 0 ? undefined : choices[Math.floor(random() * choices.length)]
}

function weighted(random: RandomFunction, choices: readonly [Decision, number][]): Decision {
    const total = choices.reduce((sum, [, weight]) => sum + weight, 0)
    let roll = random() * total
    for (const [decision, weight] of choices) {
        roll -= weight
        if (roll < 0) return decision
    }
    const last = choices.at(-1)
    assertExists(last, 'A Decision is always available on a turn')
    return last[0]
}

function decide(state: HydratedWabashGameState, policy: Policy, random: RandomFunction) {
    const playerId = state.turnPlayerId()
    const available = availableDecisions(state.decisions).map((decision): [Decision, number] => [
        decision,
        policy.decisions[decision]
    ])
    const usable = available.filter(([, weight]) => weight > 0)
    const decision = weighted(random, usable.length > 0 ? usable : available)
    switch (decision) {
        case Decision.Capitalization:
            return {
                type: ActionType.Capitalize,
                railroadId:
                    random() < policy.offerShare
                        ? pick(random, offerableRailroads(state))
                        : undefined
            }
        case Decision.Development: {
            const hexes = developableHexes(state)
            const hexId =
                policy.detroitFirst && hexes.includes(DETROIT)
                    ? DETROIT
                    : random() < policy.developHex
                      ? pick(random, hexes)
                      : undefined
            return { type: ActionType.Develop, hexId }
        }
        case Decision.Expansion: {
            const held = RAILROAD_IDS.filter(
                (railroadId) => sharesHeld(state.railroad(railroadId), playerId) > 0
            )
            const fewest = held
                .filter((railroadId) => state.railroad(railroadId).treasury > 0)
                .toSorted((a, b) => cubesLeft(state.railroad(a)) - cubesLeft(state.railroad(b)))
                .filter((railroadId) => cubesLeft(state.railroad(railroadId)) > 0)
                .slice(0, 1)
            const choices = policy.expandFewestCubes && fewest.length > 0 ? fewest : held
            return {
                type: ActionType.Expand,
                railroadId: random() < policy.expandRailroad ? pick(random, choices) : undefined
            }
        }
    }
}

// Builds westward most of the time, so that railroads reach Chicago and the Wabash opens.
function build(state: HydratedWabashGameState, policy: Policy, random: RandomFunction) {
    const expansion = state.expansion
    assertExists(expansion, 'Building needs an Expansion under way')
    const choices = buildChoices(state, expansion.railroadId, expansion.built.length)
    const railroadId = expansion.railroadId
    const toward = policy.buildToward
    const ahead =
        toward === 'west'
            ? choices.toSorted((a, b) => mapHex(a).col - mapHex(b).col).slice(0, 1)
            : toward === 'cheapest'
              ? choices
                    .toSorted(
                        (a, b) => buildCost(state, railroadId, a) - buildCost(state, railroadId, b)
                    )
                    .slice(0, 2)
              : choices.toSorted((a, b) => steps(a, toward) - steps(b, toward)).slice(0, 2)
    const hexId =
        random() < policy.keepBuilding ? pick(random, random() < 0.8 ? ahead : choices) : undefined
    return hexId === undefined
        ? { type: ActionType.EndExpansion }
        : { type: ActionType.BuildTrack, hexId }
}

function bid(
    state: HydratedWabashGameState,
    playerId: string,
    policy: Policy,
    random: RandomFunction
) {
    const smallest = smallestBid(state)
    const cash = state.getPlayerState(playerId).cash
    if (cash < smallest || random() >= policy.bid) {
        return { type: ActionType.PassBid }
    }
    return {
        type: ActionType.PlaceBid,
        amount: Math.min(cash, smallest + Math.floor(random() * policy.raise))
    }
}

// A legal move for the player on the clock, drawn from a seeded stream by the policy.
export function scriptedAction(
    state: HydratedWabashGameState,
    policy: Policy,
    random: RandomFunction
): GameAction {
    const [playerId] = state.activePlayerIds
    assertExists(playerId, `No player is on the clock in ${state.machineState}`)
    const fields =
        state.machineState === MachineState.ShareBidding
            ? bid(state, playerId, policy, random)
            : state.machineState === MachineState.Expanding
              ? build(state, policy, random)
              : decide(state, policy, random)
    const given = Object.entries(fields).filter(([, value]) => value !== undefined)
    return {
        id: '',
        gameId: state.gameId,
        source: ActionSource.User,
        playerId,
        ...Object.fromEntries(given),
        type: fields.type
    }
}

const STEP_LIMIT = 2000

// The first position, in games of four scripted seats from each move stream in turn, where the
// table holds; every move is played through the engine.
export function tableWhere(
    holds: (table: PlayedTable, state: HydratedWabashGameState) => boolean,
    policy: Policy = LEANS_TO_EXPANSION,
    streams = 40,
    first = 1
): PlayedTable {
    for (let stream = first; stream < first + streams; stream++) {
        const random = getPrng(stream)
        let table = startTable(4)
        for (let step = 0; step < STEP_LIMIT; step++) {
            const state = hydrated(table)
            if (holds(table, state)) {
                return table
            }
            if (state.result !== undefined) {
                break
            }
            table = played(table, scriptedAction(state, policy, random))
        }
    }
    throw Error('No scripted game reached the position')
}
