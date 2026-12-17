import { assertExists, type HydratedAction } from '@tabletop/common'
import {
    HydratedDissolveBarahshum,
    HydratedDissolveCalah,
    HydratedEndStateTurn,
    HydratedRevolt,
    PayTribute,
    assimilableNations,
    idleCrews,
    isEndStateTurn,
    isRevolt,
    requestAnswererId
} from '../actions/development.js'
import { CARD_USES } from '../components/eras.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import {
    barahshumOwnerId,
    canAffordCard,
    canRaiseMoney,
    crewShortfall,
    currentKingdomId,
    developmentOf,
    eriduDiggerId,
    monarchOf,
    needsCrew,
    turnKingdomId
} from '../model/development.js'
import type { HydratedUrGameState } from '../model/gameState.js'
import { assimilationRange } from '../model/nations.js'
import { UrStateHandler, type UrContext } from './handler.js'

// Development phase: Eridu digs first, then the active states take their turns in order, the
// owner of Barahshum being asked before each.
export function afterDevelopmentStep(state: HydratedUrGameState): MachineState {
    const development = developmentOf(state)
    if (!development.eriduDone && eriduDiggerId(state) !== undefined) {
        return MachineState.EriduDigging
    }
    if (currentKingdomId(state) === undefined) return MachineState.FlowingWater
    if (!development.barahshumAsked && barahshumOwnerId(state) !== undefined) {
        return MachineState.BarahshumWindow
    }
    return MachineState.StateTurn
}

export class PayingTributeStateHandler extends UrStateHandler {
    protected readonly accepts = [ActionType.PayTribute]

    enter(context: UrContext) {
        context.gameState.activePlayerIds = []
        context.addSystemAction(PayTribute, {})
    }

    onAction(_action: HydratedAction, context: UrContext): MachineState {
        return afterDevelopmentStep(context.gameState)
    }
}

export class EriduDiggingStateHandler extends UrStateHandler {
    protected readonly accepts = [ActionType.DigCanal, ActionType.SkipEridu]

    protected override available(playerId: string, state: HydratedUrGameState) {
        const digger = eriduDiggerId(state) === playerId
        const result: [ActionType, boolean][] = [
            [ActionType.DigCanal, digger],
            [ActionType.SkipEridu, digger]
        ]
        return result
    }

    enter(context: UrContext) {
        const diggerId = eriduDiggerId(context.gameState)
        assertExists(diggerId, 'Someone digs for Eridu')
        context.gameState.activePlayerIds = [diggerId]
    }

    onAction(_action: HydratedAction, context: UrContext): MachineState {
        return afterDevelopmentStep(context.gameState)
    }
}

export class BarahshumWindowStateHandler extends UrStateHandler {
    protected readonly accepts = [ActionType.DissolveBarahshum, ActionType.KeepBarahshum]

    protected override available(playerId: string, state: HydratedUrGameState) {
        const owner = barahshumOwnerId(state) === playerId
        const result: [ActionType, boolean][] = [
            [ActionType.DissolveBarahshum, owner],
            [ActionType.KeepBarahshum, owner]
        ]
        return result
    }

    enter(context: UrContext) {
        const ownerId = barahshumOwnerId(context.gameState)
        assertExists(ownerId, 'Barahshum has an owner')
        context.gameState.activePlayerIds = [ownerId]
    }

    onAction(_action: HydratedAction, context: UrContext): MachineState {
        return afterDevelopmentStep(context.gameState)
    }
}

export class StateTurnStateHandler extends UrStateHandler {
    protected readonly accepts = [
        ActionType.DigCanal,
        ActionType.BuyCard,
        ActionType.DissolveCalah,
        ActionType.DissolveBarahshum,
        ActionType.ProposeAssimilation,
        ActionType.SellLand,
        ActionType.EndStateTurn,
        ActionType.Revolt
    ]

    protected override available(playerId: string, state: HydratedUrGameState) {
        const kingdomId = turnKingdomId(state)
        if (state.kingdom(kingdomId).monarchId !== playerId) return []
        const treasury = state.kingdom(kingdomId).treasury
        const assimilable = assimilableNations(state, kingdomId).some(
            (nationId) => treasury >= assimilationRange(nationId).min
        )
        const mustSell =
            needsCrew(state, kingdomId) &&
            crewShortfall(state, kingdomId) > 0 &&
            canRaiseMoney(state, kingdomId)
        const result: [ActionType, boolean][] = [
            [ActionType.DigCanal, idleCrews(state, kingdomId).length > 0],
            [ActionType.BuyCard, CARD_USES.some((use) => canAffordCard(state, kingdomId, use))],
            [ActionType.DissolveCalah, HydratedDissolveCalah.owns(state, kingdomId)],
            [ActionType.DissolveBarahshum, HydratedDissolveBarahshum.canDissolve(state, playerId)],
            [ActionType.ProposeAssimilation, assimilable],
            [ActionType.SellLand, mustSell],
            [ActionType.EndStateTurn, HydratedEndStateTurn.canEnd(state, playerId)],
            [ActionType.Revolt, HydratedRevolt.mustRevolt(state, playerId)]
        ]
        return result
    }

    enter(context: UrContext) {
        const state = context.gameState
        state.activePlayerIds = [monarchOf(state, turnKingdomId(state))]
    }

    onAction(action: HydratedAction, context: UrContext): MachineState {
        const state = context.gameState
        if (state.development?.request) return MachineState.AnsweringRequest
        if (isEndStateTurn(action) || isRevolt(action)) return afterDevelopmentStep(state)
        return MachineState.StateTurn
    }
}

export class AnsweringRequestStateHandler extends UrStateHandler {
    protected readonly accepts = [ActionType.AnswerRequest]

    protected override available(playerId: string, state: HydratedUrGameState) {
        const result: [ActionType, boolean][] = [
            [ActionType.AnswerRequest, requestAnswererId(state) === playerId]
        ]
        return result
    }

    enter(context: UrContext) {
        const answererId = requestAnswererId(context.gameState)
        assertExists(answererId, 'A request awaits an answer')
        context.gameState.activePlayerIds = [answererId]
    }

    onAction(_action: HydratedAction, _context: UrContext): MachineState {
        return MachineState.StateTurn
    }
}
