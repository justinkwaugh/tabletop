import { assertExists, type HydratedAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedHorselessGameState } from '../model/gameState.js'
import { BuildStatus } from '../model/playerState.js'
import {
    afterMarket,
    continueBuilding,
    continueCards,
    continueFocus,
    continueResearch,
    continueSelling,
    openCards,
    openFactories,
    openResearch,
    openSelling,
    startYear
} from './flow.js'
import { HorselessStateHandler, type HorselessContext } from './handler.js'

abstract class TurnStateHandler extends HorselessStateHandler {
    protected override available(
        playerId: string,
        { activePlayerIds }: HydratedHorselessGameState
    ): readonly ActionType[] {
        return activePlayerIds.includes(playerId) ? this.accepts : []
    }

    onAction({ playerId }: HydratedAction, context: HorselessContext): MachineState {
        assertExists(playerId, 'A turn belongs to a player')
        return this.afterTurn(context, playerId)
    }

    protected abstract afterTurn(context: HorselessContext, playerId: string): MachineState
}

export class BuildingStateHandler extends HorselessStateHandler {
    protected readonly accepts = [
        ActionType.SubmitBuild,
        ActionType.WithdrawBuild,
        ActionType.FinishBuild,
        ActionType.ReturnBuild
    ]

    protected override available(
        playerId: string,
        state: HydratedHorselessGameState
    ): readonly ActionType[] {
        if (state.activePlayerIds.includes(playerId)) return [ActionType.SubmitBuild]
        const isWaiting = state.findPlayerState(playerId)?.building === BuildStatus.Submitted
        return isWaiting ? [ActionType.WithdrawBuild] : []
    }

    onAction(_action: HydratedAction, context: HorselessContext): MachineState {
        return continueBuilding(context)
    }
}

export class ResearchingStateHandler extends TurnStateHandler {
    protected readonly accepts = [ActionType.AdvanceResearch]
    protected readonly afterTurn = continueResearch
}

export class SettingFocusStateHandler extends TurnStateHandler {
    protected readonly accepts = [ActionType.SetFocus, ActionType.PassFocus]
    protected readonly afterTurn = continueFocus
}

export class SellingStateHandler extends TurnStateHandler {
    protected readonly accepts = [ActionType.SellCars]
    protected readonly afterTurn = continueSelling
}

export class PlayingCardsStateHandler extends TurnStateHandler {
    protected readonly accepts = [ActionType.PlayCard]
    protected readonly afterTurn = continueCards
}

const AFTER: Partial<Record<string, (context: HorselessContext) => MachineState>> = {
    [ActionType.OpenMarket]: startYear,
    [ActionType.StartYear]: openResearch,
    [ActionType.SettleFocus]: openFactories,
    [ActionType.PrintBrochures]: openSelling,
    [ActionType.CloseMarket]: afterMarket,
    [ActionType.AdvanceExpectations]: openCards,
    [ActionType.GrowDemand]: startYear
}

export class ResolvingStateHandler extends HorselessStateHandler {
    protected readonly accepts = [
        ActionType.OpenMarket,
        ActionType.StartYear,
        ActionType.SettleFocus,
        ActionType.PrintBrochures,
        ActionType.CloseMarket,
        ActionType.AdvanceExpectations,
        ActionType.GrowDemand
    ]

    onAction({ type }: HydratedAction, context: HorselessContext): MachineState {
        const next = AFTER[type]
        assertExists(next, `Nothing follows ${type}`)
        return next(context)
    }
}

export class EndOfGameStateHandler extends HorselessStateHandler {
    protected readonly accepts = []

    onAction({ type }: HydratedAction): MachineState {
        throw Error(`The game is over, so nothing follows ${type}`)
    }
}
