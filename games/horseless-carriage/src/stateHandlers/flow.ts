import { AdvanceExpectations, CloseMarket, PrintBrochures, StartYear } from '../actions/years.js'
import { FinishBuild, ReturnBuild } from '../actions/building.js'
import { GrowDemand, OpenMarket } from '../actions/cards.js'
import { SettleFocus } from '../actions/focus.js'
import { SellCars } from '../actions/selling.js'
import { MachineState } from '../definition/states.js'
import { missingStations, nextToBuild, openBuilding, planners } from '../model/building.js'
import { nextToFocus, openFocus } from '../model/focus.js'
import { BuildStatus } from '../model/playerState.js'
import { researchLeft } from '../model/research.js'
import { canSell, saleOptions } from '../model/selling.js'
import type { HorselessContext } from './handler.js'

function startTurn({ gameState }: HorselessContext, playerId: string) {
    gameState.activePlayerIds = [playerId]
    gameState.turnManager.startTurn(playerId, gameState.actionCount)
}

function endTurn({ gameState }: HorselessContext) {
    gameState.activePlayerIds = []
    gameState.turnManager.endTurn(gameState.actionCount)
}

export function startYear(context: HorselessContext): MachineState {
    context.addSystemAction(StartYear)
    return MachineState.Resolving
}

export function openResearch(context: HorselessContext): MachineState {
    return takeResearchTurn(context, context.gameState.engineeringOrder)
}

function takeResearchTurn(context: HorselessContext, waiting: readonly string[]): MachineState {
    const { gameState } = context
    gameState.researched = []
    const next = waiting.find((playerId) => researchLeft(gameState, playerId) > 0)
    if (!next) return openFocusChoice(context)
    startTurn(context, next)
    return MachineState.Researching
}

export function continueResearch(context: HorselessContext, playerId: string): MachineState {
    const { gameState } = context
    if (researchLeft(gameState, playerId) > 0) return MachineState.Researching
    endTurn(context)
    const order = gameState.engineeringOrder
    return takeResearchTurn(context, order.slice(order.indexOf(playerId) + 1))
}

function openFocusChoice(context: HorselessContext): MachineState {
    openFocus(context.gameState)
    return takeFocusTurn(context)
}

export function continueFocus(context: HorselessContext): MachineState {
    endTurn(context)
    return takeFocusTurn(context)
}

function takeFocusTurn(context: HorselessContext): MachineState {
    const next = nextToFocus(context.gameState)
    if (next) {
        startTurn(context, next)
        return MachineState.SettingFocus
    }
    context.addSystemAction(SettleFocus)
    return MachineState.Resolving
}

export function openFactories({ gameState }: HorselessContext): MachineState {
    openBuilding(gameState)
    gameState.activePlayerIds = planners(gameState)
    return MachineState.Building
}

// A plan becomes final once everyone ahead in engineering order has built, since they have the
// first claim on the last tiles.
export function continueBuilding(context: HorselessContext): MachineState {
    const { gameState } = context
    const next = nextToBuild(gameState)
    if (!next) return closeFactories(context)
    gameState.activePlayerIds = planners(gameState)
    if (next.building !== BuildStatus.Submitted) return MachineState.Building
    const { playerId } = next
    const missing = missingStations(gameState, next)
    const isSeenAlready = gameState.oneAtATime || playerId === gameState.engineeringOrder[0]
    const revealsInfo = isSeenAlready ? {} : { revealsInfo: true }
    if (missing.length > 0) {
        context.addSystemAction(ReturnBuild, { builderId: playerId, missing, ...revealsInfo })
    } else {
        context.addSystemAction(FinishBuild, { builderId: playerId, ...revealsInfo })
    }
    return MachineState.Building
}

function closeFactories(context: HorselessContext): MachineState {
    const { gameState } = context
    gameState.activePlayerIds = []
    if (gameState.year === 0) context.addSystemAction(OpenMarket, { revealsInfo: true })
    else context.addSystemAction(PrintBrochures)
    return MachineState.Resolving
}

export function openSelling(context: HorselessContext): MachineState {
    return takeSalesTurn(context, context.gameState.salesOrder)
}

export function continueSelling(context: HorselessContext, playerId: string): MachineState {
    const order = context.gameState.salesOrder
    const after = order.indexOf(playerId) + 1
    endTurn(context)
    return takeSalesTurn(context, [...order.slice(after), ...order.slice(0, after)])
}

function takeSalesTurn(context: HorselessContext, order: readonly string[]): MachineState {
    const { gameState } = context
    const next = order.find((playerId) => canSell(gameState, playerId))
    if (!next) {
        context.addSystemAction(CloseMarket)
        return MachineState.Resolving
    }
    startTurn(context, next)
    const [only, ...others] = saleOptions(gameState, gameState.getPlayerState(next))
    if (others.length === 0) {
        const { dealerId, rect, niche } = only
        const isPlaced = gameState.windows.some(
            (window) => window.playerId === next && window.dealerId === dealerId
        )
        context.addSystemAction(SellCars, {
            playerId: next,
            dealerId,
            niche,
            ...(isPlaced ? {} : { window: rect })
        })
    }
    return MachineState.Selling
}

export function afterMarket(context: HorselessContext): MachineState {
    if (context.gameState.result !== undefined) return MachineState.EndOfGame
    context.addSystemAction(AdvanceExpectations)
    return MachineState.Resolving
}

export function openCards(context: HorselessContext): MachineState {
    startTurn(context, context.gameState.engineeringOrder[0])
    return MachineState.PlayingCards
}

export function continueCards(context: HorselessContext, playerId: string): MachineState {
    const order = context.gameState.engineeringOrder
    endTurn(context)
    const next = order[order.indexOf(playerId) + 1]
    if (next) {
        startTurn(context, next)
        return MachineState.PlayingCards
    }
    context.addSystemAction(GrowDemand, { revealsInfo: true })
    return MachineState.Resolving
}
