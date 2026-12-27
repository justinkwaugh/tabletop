import { SinkLand } from '../actions/flood.js'
import { SkipPhase } from '../actions/phases.js'
import { EndTurn, FinishGame, StartTurn } from '../actions/turns.js'
import { Module } from '../components/modules.js'
import { MachineState } from '../definition/states.js'
import {
    isAuctionOver,
    isFillingLots,
    nextToBid,
    nextToFill,
    settleAuction
} from '../model/auction.js'
import { hasBuildingToDo, hasProductionToDo } from '../model/choices.js'
import { rivals } from '../model/conflicts.js'
import { lapseExchanges } from '../model/exchange.js'
import { couldSaveSomething } from '../model/flood.js'
import type { HydratedRoadsAndBoatsGameState } from '../model/gameState.js'
import { nextToSettle } from '../model/homes.js'
import {
    closeSetting,
    dueCall,
    isAsked,
    isAtWork,
    isPaused,
    nextToChoose,
    openSetting
} from '../model/order.js'
import { Phase } from '../model/phases.js'
import type { HydratedRoadsAndBoatsPlayerState } from '../model/playerState.js'
import { traders } from '../model/trade.js'
import { plantsToAskFor } from '../model/turn.js'
import { canBuyBrick, isLastTurn, isWonderComplete } from '../model/wonder.js'
import type { RoadsAndBoatsContext } from './handler.js'

type State = HydratedRoadsAndBoatsGameState
type Player = HydratedRoadsAndBoatsPlayerState

export function continueAuction(
    context: RoadsAndBoatsContext,
    lastBidderId?: string
): MachineState {
    const { gameState } = context
    if (isAuctionOver(gameState)) {
        settleAuction(gameState)
        return continueSettling(context)
    }
    const next = isFillingLots(gameState)
        ? nextToFill(gameState)
        : nextToBid(gameState, lastBidderId)
    gameState.activePlayerIds = next === undefined ? [] : [next]
    return MachineState.Auctioning
}

export function continueSettling(context: RoadsAndBoatsContext): MachineState {
    const { gameState } = context
    const next = nextToSettle(gameState)
    if (next === undefined) return openTurn(context)
    gameState.activePlayerIds = [next.playerId]
    return MachineState.ChoosingHomes
}

function openTurn(context: RoadsAndBoatsContext): MachineState {
    context.gameState.firing = plantsToAskFor(context.gameState)
    return continueFiring(context)
}

export function continueFiring(context: RoadsAndBoatsContext): MachineState {
    const { gameState } = context
    const asked = gameState.firing.flatMap((firing) => firing.asked.slice(0, 1))
    gameState.activePlayerIds = [...new Set(asked)]
    if (asked.length > 0) return MachineState.FiringPlants
    context.addSystemAction(StartTurn, { revealsInfo: true })
    return MachineState.Resolving
}

export function continueWork(context: RoadsAndBoatsContext): MachineState {
    const { gameState } = context
    const idle = gameState.players.find((player) => hasNothingToDo(gameState, player))
    if (idle) {
        const { playerId, phase } = idle
        gameState.activePlayerIds = [playerId]
        context.addSystemAction(SkipPhase, { playerId, phase })
        return MachineState.Working
    }
    const call = dueCall(gameState)
    if (call) {
        openSetting(gameState, call)
        return continueSetting(context)
    }
    stopWaiting(gameState)
    lapseExchanges(gameState)
    const done = gameState.players.every(({ phase }) => phase === Phase.Wonder)
    if (!done && playersToAct(gameState).length === 0) {
        for (const player of gameState.players) player.waitingFor = []
    }
    gameState.activePlayerIds = playersToAct(gameState)
    return done && gameState.activePlayerIds.length === 0
        ? openTrading(context)
        : MachineState.Working
}

function playersToAct(state: State): string[] {
    return state
        .inOrder()
        .filter((player) => isAtWork(state, player) || isAsked(state, player))
        .map(({ playerId }) => playerId)
}

function hasNothingToDo(state: State, { playerId, phase, acceptsOrder }: Player): boolean {
    if (isPaused(state, playerId)) return false
    if (phase === Phase.Production) return !hasProductionToDo(state, playerId)
    if (phase === Phase.Movement) return state.transportersOf(playerId).length === 0
    return phase === Phase.Building && !acceptsOrder && !hasBuildingToDo(state, playerId)
}

function stopWaiting(state: State) {
    for (const player of state.players) {
        if (player.waitingFor.length === 0) continue
        const ahead = rivals(state, player.playerId)
        if (player.waitingFor.some((playerId) => !ahead.includes(playerId))) player.waitingFor = []
    }
}

export function continueSetting(context: RoadsAndBoatsContext): MachineState {
    const { gameState } = context
    const next = nextToChoose(gameState)
    if (next !== undefined) {
        gameState.activePlayerIds = [next]
        return MachineState.SettingOrder
    }
    const idle = gameState.players.filter((player) => hasNothingToDo(gameState, player))
    closeSetting(gameState, idle)
    return continueWork(context)
}

function openTrading(context: RoadsAndBoatsContext): MachineState {
    const { gameState } = context
    gameState.activePlayerIds = gameState.plays(Module.Trade) ? traders(gameState) : []
    return continueTrading(context)
}

export function continueTrading(context: RoadsAndBoatsContext): MachineState {
    if (context.gameState.activePlayerIds.length > 0) return MachineState.Trading
    context.gameState.offers = []
    return continueWonder(context)
}

export function continueWonder(context: RoadsAndBoatsContext): MachineState {
    const { gameState } = context
    if (gameState.sinking) return continueFlood(context)
    if (gameState.stranded) return continueDrought(context)
    if (isWonderComplete(gameState)) return finish(context)
    const land = gameState.land()
    const next = gameState
        .inOrder()
        .find((player) => !player.skipsWonder && canBuyBrick(gameState, player, land))
    gameState.activePlayerIds = next ? [next.playerId] : []
    if (next) return MachineState.BuildingWonder
    context.addSystemAction(EndTurn)
    return MachineState.Resolving
}

export function continueFlood(context: RoadsAndBoatsContext): MachineState {
    const { gameState } = context
    const waiting = gameState.sinking ?? []
    const first = waiting.findIndex((playerId) => couldSaveSomething(gameState, playerId))
    gameState.sinking = first < 0 ? [] : waiting.slice(first)
    gameState.activePlayerIds = gameState.sinking.slice(0, 1)
    if (first >= 0) return MachineState.Fleeing
    context.addSystemAction(SinkLand)
    return MachineState.Resolving
}

export function continueDrought(context: RoadsAndBoatsContext): MachineState {
    const { gameState } = context
    const [next] = gameState.stranded ?? []
    if (next === undefined) {
        delete gameState.stranded
        return afterIrrigation(context)
    }
    gameState.activePlayerIds = [next]
    return MachineState.GivingUpBoats
}

export function afterIrrigation(context: RoadsAndBoatsContext): MachineState {
    const turnIsOver = context.gameState.wonder.at(-1) === null
    return turnIsOver ? closeTurn(context) : continueWonder(context)
}

export function closeTurn(context: RoadsAndBoatsContext): MachineState {
    const { gameState } = context
    if (gameState.sinking) return continueFlood(context)
    if (gameState.stranded) return continueDrought(context)
    return isWonderComplete(gameState) || isLastTurn(gameState)
        ? finish(context)
        : openTurn(context)
}

function finish(context: RoadsAndBoatsContext): MachineState {
    context.gameState.activePlayerIds = []
    context.addSystemAction(FinishGame)
    return MachineState.Resolving
}
