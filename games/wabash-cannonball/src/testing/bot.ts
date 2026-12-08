import { ActionSource, assertExists, type GameAction, type Prng } from '@tabletop/common'
import { mapHex } from '../components/map.js'
import { RAILROAD_IDS } from '../components/railroads.js'
import { Decision } from '../components/rules.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { developableHexes } from '../model/development.js'
import { availableDecisions } from '../model/economy.js'
import { buildChoices } from '../model/expansion.js'
import type { HydratedWabashGameState } from '../model/gameState.js'
import { sharesHeld } from '../model/network.js'
import { offerableRailroads, smallestBid } from '../model/shareAuction.js'

type ActionFields = Record<string, unknown> & { type: ActionType }

// An optional field the bot leaves empty is left out of the action.
function act(state: HydratedWabashGameState, playerId: string, fields: ActionFields): GameAction {
    const { type, ...rest } = fields
    const given = Object.entries(rest).filter(([, value]) => value !== undefined)
    return {
        id: `bot-${state.actionCount}`,
        gameId: state.gameId,
        source: ActionSource.User,
        playerId,
        type,
        ...Object.fromEntries(given)
    }
}

// One of the choices, or none with the given chance, drawn from the bot's own seeded stream.
function pick<T>(random: Prng, choices: readonly T[], noneChance = 0): T | undefined {
    if (choices.length === 0 || random.random() < noneChance) {
        return undefined
    }
    return choices[random.randInt(choices.length)]
}

function bid(state: HydratedWabashGameState, playerId: string, random: Prng): GameAction {
    const smallest = smallestBid(state)
    const cash = state.getPlayerState(playerId).cash
    if (cash < smallest || random.random() < 0.5) {
        return act(state, playerId, { type: ActionType.PassBid })
    }
    const amount = Math.min(cash, smallest + random.randInt(3))
    return act(state, playerId, { type: ActionType.PlaceBid, amount })
}

function decide(state: HydratedWabashGameState, playerId: string, random: Prng): GameAction {
    const available = availableDecisions(state.decisions)
    const expands = available.includes(Decision.Expansion) && random.random() < 0.5
    const decision = expands ? Decision.Expansion : pick(random, available)
    assertExists(decision, 'A Decision is always available on a turn')
    switch (decision) {
        case Decision.Capitalization:
            return act(state, playerId, {
                type: ActionType.Capitalize,
                railroadId: pick(random, offerableRailroads(state), 0.1)
            })
        case Decision.Development:
            return act(state, playerId, {
                type: ActionType.Develop,
                hexId: pick(random, developableHexes(state), 0.1)
            })
        case Decision.Expansion: {
            const held = RAILROAD_IDS.filter(
                (railroadId) => sharesHeld(state.railroad(railroadId), playerId) > 0
            )
            return act(state, playerId, {
                type: ActionType.Expand,
                railroadId: pick(random, held, 0.1)
            })
        }
    }
}

function build(state: HydratedWabashGameState, playerId: string, random: Prng): GameAction {
    const expansion = state.expansion
    assertExists(expansion, 'The bot is expanding without an Expansion')
    const choices = buildChoices(state, expansion.railroadId, expansion.built.length)
    const westward = choices.toSorted((a, b) => mapHex(a).col - mapHex(b).col).slice(0, 1)
    const hexId = pick(random, random.random() < 0.85 ? westward : choices, 0.05)
    return hexId === undefined
        ? act(state, playerId, { type: ActionType.EndExpansion })
        : act(state, playerId, { type: ActionType.BuildTrack, hexId })
}

// Tests only: a legal move for the active player, chosen at random from a seeded stream;
// it leans to Expansion and to building west, so that games reach Chicago and the Wabash.
export function botAction(
    state: HydratedWabashGameState,
    playerId: string,
    random: Prng
): GameAction {
    switch (state.machineState) {
        case MachineState.ShareBidding:
            return bid(state, playerId, random)
        case MachineState.ChoosingDecision:
            return decide(state, playerId, random)
        case MachineState.Expanding:
            return build(state, playerId, random)
        case MachineState.ResolvingEvents:
        case MachineState.EndOfGame:
            throw Error(`The bot cannot act in ${state.machineState}`)
    }
}
