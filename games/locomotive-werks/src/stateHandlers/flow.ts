import { MachineState } from '../definition/states.js'
import type { HydratedLwGameState } from '../model/gameState.js'
import type { FlowLog } from '../actions/flowNotes.js'

export enum PhaseName {
    Development = 'Development',
    ProductionCapacity = 'Production Capacity',
    CapacityAndFirstShipment = 'Capacity and First Shipment',
    Production = 'Production',
    Taxes = 'Taxes',
    MarketDemands = 'Market Demands'
}

// Every transition names the index of the next action to be recorded, where new turns, phases and
// rounds begin, and notes in the log the turns it passes over and how selling ends.

function playersAfter(state: HydratedLwGameState, playerId?: string): string[] {
    const order = state.turnManager.turnOrder
    return playerId === undefined ? [...order] : order.slice(order.indexOf(playerId) + 1)
}

function changePhase(state: HydratedLwGameState, name: PhaseName, at: number) {
    if (state.phaseManager.currentPhase) {
        state.phaseManager.endPhase(at - 1)
    }
    state.phaseManager.startPhase(name, at)
}

export function endTurn(state: HydratedLwGameState) {
    state.turnManager.endTurn(state.actionCount)
}

export function startRound(
    state: HydratedLwGameState,
    at: number,
    buyAndShip: boolean,
    log: FlowLog
): MachineState {
    state.roundManager.startRound(at)
    changePhase(state, PhaseName.Development, at)
    return nextDeveloper(state, at, buyAndShip, log)
}

// Players who can develop nothing are passed over. The record says whether they could afford none
// of the locomotives open to them or had none left to develop.
export function nextDeveloper(
    state: HydratedLwGameState,
    at: number,
    buyAndShip: boolean,
    log: FlowLog,
    after?: string
): MachineState {
    for (const playerId of playersAfter(state, after)) {
        if (state.hasDevelopmentTurn(playerId)) {
            state.turnManager.startTurn(playerId, at)
            return MachineState.Developing
        }
        if (state.developOptions(playerId).length > 0) {
            log.cantAfford(playerId, PhaseName.Development)
        } else {
            log.nothingToDevelop(playerId, PhaseName.Development)
        }
    }
    return startCapacity(state, at, buyAndShip, log)
}

function startCapacity(
    state: HydratedLwGameState,
    at: number,
    buyAndShip: boolean,
    log: FlowLog
): MachineState {
    if (buyAndShip) {
        changePhase(state, PhaseName.CapacityAndFirstShipment, at)
        state.startSellingRound(1)
    } else {
        changePhase(state, PhaseName.ProductionCapacity, at)
    }
    return nextExpander(state, at, buyAndShip, log)
}

// Under Buy and Ship every player takes a turn, buying capacity if they can and then taking their
// first selling turn; otherwise players with nothing to spend are passed over. The record says
// whether they could afford nothing or owned no werk to spend on.
export function nextExpander(
    state: HydratedLwGameState,
    at: number,
    buyAndShip: boolean,
    log: FlowLog,
    after?: string
): MachineState {
    const phase = buyAndShip ? PhaseName.CapacityAndFirstShipment : PhaseName.ProductionCapacity
    for (const playerId of playersAfter(state, after)) {
        if (state.canExpand(playerId)) {
            state.turnManager.startTurn(playerId, at)
            return MachineState.ExpandingCapacity
        }
        if (state.getPlayerState(playerId).plants.length > 0) {
            log.cantAfford(playerId, phase)
        } else {
            log.noWerk(playerId, phase)
        }
        // With nothing to spend, a turn here can only be Buy and Ship's first sale.
        if (state.hasCapacityTurn(playerId, buyAndShip)) {
            state.turnManager.startTurn(playerId, at)
            return MachineState.Shipping
        }
        if (buyAndShip) {
            log.nothingToSell(playerId, phase)
            state.leaveSellingRound(playerId)
        }
    }
    return startProduction(state, at, buyAndShip, log)
}

// Ends a capacity turn: under Buy and Ship the player ships straight away if they can.
export function afterExpanding(
    state: HydratedLwGameState,
    playerId: string,
    buyAndShip: boolean,
    log: FlowLog
): MachineState {
    const at = state.actionCount + 1
    if (buyAndShip) {
        if (state.canShip(playerId)) {
            return MachineState.Shipping
        }
        log.nothingToSell(playerId, PhaseName.CapacityAndFirstShipment)
        state.leaveSellingRound(playerId)
    }
    endTurn(state)
    return nextExpander(state, at, buyAndShip, log, playerId)
}

function startProduction(
    state: HydratedLwGameState,
    at: number,
    buyAndShip: boolean,
    log: FlowLog
): MachineState {
    changePhase(state, PhaseName.Production, at)
    if (buyAndShip) {
        return finishSellingRound(state, at, log)
    }
    state.startSellingRound(1)
    return nextShipper(state, at, log)
}

export function afterShipping(
    state: HydratedLwGameState,
    playerId: string,
    buyAndShip: boolean,
    log: FlowLog
): MachineState {
    const at = state.actionCount + 1
    endTurn(state)
    const round = state.requireSellingRound()
    if (buyAndShip && round.number === 1) {
        return nextExpander(state, at, buyAndShip, log, playerId)
    }
    return nextShipper(state, at, log)
}

function nextShipper(state: HydratedLwGameState, at: number, log: FlowLog): MachineState {
    const round = state.requireSellingRound()
    while (round.waiting.length > 0) {
        const [playerId] = round.waiting
        if (state.canShip(playerId)) {
            state.turnManager.startTurn(playerId, at)
            return MachineState.Shipping
        }
        log.nothingToSell(playerId, PhaseName.Production)
        round.waiting.shift()
    }
    return finishSellingRound(state, at, log)
}

// Selling rounds go on while someone shipped in the last one and orders remain to fill.
function finishSellingRound(state: HydratedLwGameState, at: number, log: FlowLog): MachineState {
    const round = state.requireSellingRound()
    const anyoneCanShip = state.players.some((player) => state.canShip(player.playerId))
    if (round.shipped && anyoneCanShip) {
        state.startSellingRound(round.number + 1)
        return nextShipper(state, at, log)
    }
    log.endSelling(anyoneCanShip)
    for (const player of state.players) {
        for (const plant of player.plants) {
            plant.shipped = 0
        }
        delete player.autoShip
    }
    state.sellingRound = undefined
    changePhase(state, PhaseName.Taxes, at)
    return MachineState.PayingTaxes
}

export function afterTaxes(state: HydratedLwGameState, gameOver: boolean): MachineState {
    const at = state.actionCount + 1
    if (gameOver) {
        state.phaseManager.endPhase(state.actionCount)
        state.roundManager.endRound(state.actionCount)
        return MachineState.EndOfGame
    }
    changePhase(state, PhaseName.MarketDemands, at)
    return MachineState.AdjustingMarket
}

export function afterMarket(
    state: HydratedLwGameState,
    buyAndShip: boolean,
    log: FlowLog
): MachineState {
    const at = state.actionCount + 1
    state.phaseManager.endPhase(state.actionCount)
    state.roundManager.endRound(state.actionCount)
    return startRound(state, at, buyAndShip, log)
}
