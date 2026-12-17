import { GameResult, assertExists } from '@tabletop/common'
import { KINGDOM_IDS, KingdomId } from '../components/kingdoms.js'
import { EndReason, type HydratedUrGameState } from './gameState.js'
import { developmentOrder } from './development.js'
import { landValue, readyToActivate } from './land.js'
import { payTribute, type Tribute } from './nations.js'

export enum Phase {
    Settlement = 'settlement',
    Development = 'development',
    Rain = 'rain'
}

export function settlementOf(state: HydratedUrGameState) {
    const settlement = state.settlement
    assertExists(settlement, 'The settlement phase is under way')
    return settlement
}

// Order of play: the holder of the primogeniture starts the settlement phase.
export function startSettlement(state: HydratedUrGameState) {
    const holderId = state.primogeniture.holderId
    state.rounds.startRound(state.actionCount)
    state.phases.startPhase(Phase.Settlement, state.actionCount)
    state.settlement = { passesInRow: 0, sales: [], turn: { bought: false, acted: false } }
    state.turnManager.newFirstPlayer(holderId)
    state.turnManager.startTurn(holderId, state.actionCount)
}

export function endSettlementTurn(state: HydratedUrGameState, { passed }: { passed: boolean }) {
    const settlement = settlementOf(state)
    settlement.passesInRow = passed ? settlement.passesInRow + 1 : 0
    settlement.turn = { bought: false, acted: false }
    state.turnManager.endTurn(state.actionCount)
}

export function settlementOver(state: HydratedUrGameState): boolean {
    return settlementOf(state).passesInRow >= state.players.length
}

// End of the settlement phase: the primogeniture holder takes their bid back, and states with
// six colonized lands become active.
export function endSettlement(state: HydratedUrGameState): {
    refund?: { playerId: string; amount: number }
    activated: KingdomId[]
} {
    const { holderId, bid } = state.primogeniture
    if (bid !== undefined) {
        state.getPlayerState(holderId).money += bid
        delete state.primogeniture.bid
    }
    const activated = KINGDOM_IDS.filter(
        (kingdomId) => !state.kingdom(kingdomId).active && readyToActivate(state, kingdomId)
    )
    for (const kingdomId of activated) {
        state.kingdom(kingdomId).active = true
    }
    delete state.settlement
    state.phases.endPhase(state.actionCount)
    return {
        ...(bid !== undefined ? { refund: { playerId: holderId, amount: bid } } : {}),
        activated
    }
}

export function startDevelopment(state: HydratedUrGameState): {
    order: KingdomId[]
    tributes: Tribute[]
} {
    state.phases.startPhase(Phase.Development, state.actionCount)
    const tributes = payTribute(state)
    const order = developmentOrder(state)
    state.development = {
        order,
        finished: [],
        eriduDone: false,
        barahshumAsked: false,
        building: false
    }
    for (const kingdom of state.kingdoms) {
        for (const crew of kingdom.crews) crew.dug = false
    }
    return { order, tributes }
}

export function endReasons(state: HydratedUrGameState): EndReason[] {
    const reasons: EndReason[] = []
    if (state.revolutions.length > 0) reasons.push(EndReason.Revolution)
    if (state.rain?.outflow === 0) reasons.push(EndReason.Invasion)
    return reasons
}

export function wealth(state: HydratedUrGameState, playerId: string): number {
    return state.money(playerId) + landValue(state, playerId)
}

// End of the game: the player with the most money and land, at the current sale prices, wins.
export function endGame(state: HydratedUrGameState, reasons: EndReason[]) {
    state.endReasons = reasons
    const scores = state.players.map((player) => wealth(state, player.playerId))
    const best = Math.max(...scores)
    state.winningPlayerIds = state.players
        .filter((_, index) => scores[index] === best)
        .map((player) => player.playerId)
    state.result = state.winningPlayerIds.length > 1 ? GameResult.Draw : GameResult.Win
}

export function endRound(state: HydratedUrGameState) {
    state.phases.endPhase(state.actionCount)
    state.rounds.endRound(state.actionCount)
    delete state.development
    delete state.rain
    delete state.harvests
}
