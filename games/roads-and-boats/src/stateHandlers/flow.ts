import { PlanStanding, assertExists } from '@tabletop/common'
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
import { holdupOf } from '../model/conflicts.js'
import { lapseExchanges } from '../model/exchange.js'
import { couldSaveSomething } from '../model/flood.js'
import type { HydratedRoadsAndBoatsGameState } from '../model/gameState.js'
import { nextToSettle } from '../model/homes.js'
import {
    actingNow,
    announcesNext,
    closeSetting,
    dropIdleCalls,
    dueCall,
    firstToPlay,
    isPaused,
    nextToChoose,
    openSetting,
    playersToAct
} from '../model/order.js'
import { Phase, phaseRank } from '../model/phases.js'
import type { HydratedRoadsAndBoatsPlayerState } from '../model/playerState.js'
import { leavesOreToChance } from '../model/production.js'
import { activeWhilePlanning, machineStateWhilePlanning } from '../model/planning.js'
import { lapseOffers, traders } from '../model/trade.js'
import { dropNeedlessPlants, plantsAskedNow, plantsToAskFor } from '../model/turn.js'
import { canBuyBrick, isLastTurn, isWonderComplete } from '../model/wonder.js'
import type { RoadsAndBoatsContext } from './handler.js'

type State = HydratedRoadsAndBoatsGameState
type Player = HydratedRoadsAndBoatsPlayerState

const BUILDING = phaseRank(Phase.Building)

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
    dropNeedlessPlants(gameState)
    const asked = plantsAskedNow(gameState).map(({ playerId }) => playerId)
    gameState.activePlayerIds = actingNow(
        gameState,
        gameState.turnManager.turnOrder.filter((playerId) => asked.includes(playerId))
    )
    if (asked.length > 0) return MachineState.FiringPlants
    context.addSystemAction(StartTurn, leavesOreToChance(gameState) ? { revealsInfo: true } : {})
    return MachineState.Resolving
}

export function continueWork(context: RoadsAndBoatsContext): MachineState {
    const { gameState } = context
    if (gameState.planner !== undefined) return continuePlan(context, gameState.planner)
    keepBuildersWaiting(gameState)
    callBack(gameState)
    const idle = nextIdle(gameState)
    if (idle) {
        const { playerId, phase } = idle
        gameState.activePlayerIds = [playerId]
        context.addSystemAction(SkipPhase, { playerId, phase })
        return MachineState.Working
    }
    dropIdleCalls(gameState)
    const call = dueCall(gameState)
    if (call) {
        openSetting(gameState, call)
        return continueSetting(context)
    }
    lapseExchanges(gameState)
    const done = gameState.players.every(({ phase }) => phase === Phase.Wonder)
    if (!done && playersToAct(gameState).length === 0) {
        for (const player of gameState.players) player.stopWaiting()
    }
    gameState.activePlayerIds = playersToAct(gameState)
    return done && gameState.activePlayerIds.length === 0
        ? openTrading(context)
        : MachineState.Working
}

// Nobody can tell what the others will do meanwhile, so only the planner goes on.
function continuePlan(context: RoadsAndBoatsContext, plannerId: string): MachineState {
    const { gameState } = context
    const player = gameState.getPlayerState(plannerId)
    const { playerId, phase } = player
    gameState.activePlayerIds = activeWhilePlanning(gameState, player)
    if (hasNothingToDo(gameState, player)) {
        context.addSystemAction(SkipPhase, { playerId, phase })
    }
    return machineStateWhilePlanning(gameState, player)
}

// The next player whose phase ends by itself, which has to wait for a plan to be over.
function nextIdle(state: State): Player | undefined {
    const first = firstToPlay(state)
    const candidates = state.oneAtATime ? (first ? [first] : []) : state.players
    return candidates.find(
        (player) =>
            hasNothingToDo(state, player) &&
            player.plansAhead !== PlanStanding.Waits &&
            (player.phase !== Phase.Building || player.waitingFor.length === 0)
    )
}

// Whoever plays before a player with nothing to build can still bring something to build with. Until
// those are done such a player waits without being asked, and can still ask for a new order as long
// as somebody has not come to the phase.
function keepBuildersWaiting(state: State) {
    if (!state.playsTogether) return
    const land = state.land()
    const hasBegun = state.players.every(({ phase }) => phaseRank(phase) >= BUILDING)
    const builders = state.players.filter(({ phase, begun }) => phase === Phase.Building && !begun)
    const [idle, busy] = [true, false].map((isIdle) =>
        builders.filter((player) => hasNothingToDo(state, player) === isIdle)
    )
    if (hasBegun) {
        for (const player of idle) player.acceptsOrder = true
        for (const player of busy) player.stopWaiting()
    }
    for (const player of idle) {
        const { playerIds, tiles } = holdupOf(state, player.playerId, land)
        player.waitFor(playerIds, tiles)
    }
}

function hasNothingToDo(state: State, { playerId, phase, begun }: Player): boolean {
    if (isPaused(state, playerId)) return false
    if (phase === Phase.Production) return !hasProductionToDo(state, playerId)
    if (phase === Phase.Movement) return state.transportersOf(playerId).length === 0
    return phase === Phase.Building && !begun && !hasBuildingToDo(state, playerId)
}

// A wait is over once one of those waited for is out of the way and that has cleared some ground.
function callBack(state: State) {
    const land = state.land()
    for (const player of state.players) {
        const { playerId, waitingFor, waitingOn } = player
        if (waitingFor.length === 0) continue
        const { playerIds, tiles } = holdupOf(state, playerId, land)
        const isOver =
            announcesNext(state, playerId) ||
            (waitingFor.some((id) => !playerIds.includes(id)) &&
                waitingOn.some((tile) => !tiles.includes(tile)))
        if (isOver) player.stopWaiting()
        else if (waitingFor.some((id) => !playerIds.includes(id))) {
            player.waitFor(playerIds, waitingOn)
        }
    }
}

export function continueSetting(context: RoadsAndBoatsContext): MachineState {
    const { gameState } = context
    const next = nextToChoose(gameState)
    if (next !== undefined) {
        gameState.activePlayerIds = [next]
        return MachineState.SettingOrder
    }
    closeSetting(gameState)
    return continueWork(context)
}

function openTrading(context: RoadsAndBoatsContext): MachineState {
    const { gameState } = context
    gameState.trading = gameState.plays(Module.Trade) ? traders(gameState) : []
    return continueTrading(context)
}

export function continueTrading(context: RoadsAndBoatsContext): MachineState {
    const { gameState } = context
    lapseOffers(gameState)
    const { trading, offers } = gameState
    assertExists(trading, 'The trading has begun')
    if (trading.length === 0) {
        delete gameState.trading
        return continueWonder(context)
    }
    const busy = [...offers.map(({ toId }) => toId), ...trading]
    gameState.activePlayerIds = actingNow(gameState, busy)
    return MachineState.Trading
}

export function continueWonder(context: RoadsAndBoatsContext): MachineState {
    const { gameState } = context
    if (gameState.planner !== undefined) return continuePlan(context, gameState.planner)
    if (gameState.sinking) return continueFlood(context)
    if (gameState.stranded) return continueDrought(context)
    if (isWonderComplete(gameState)) return finish(context)
    const next = nextBuyer(gameState)
    gameState.activePlayerIds = next ? [next.playerId] : []
    if (next) return MachineState.BuildingWonder
    context.addSystemAction(EndTurn)
    return MachineState.Resolving
}

// Whoever cannot buy a brick when their turn comes is done with the wonder, even if a flood moves
// their home to more goods while the others buy.
function nextBuyer(state: State): Player | undefined {
    const land = state.land()
    for (const player of state.inOrder()) {
        if (player.skipsWonder) continue
        if (canBuyBrick(state, player, land)) return player
        player.leaveWonder()
    }
    return undefined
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
