import { assertExists, type HydratedAction } from '@tabletop/common'
import { Module } from '../components/modules.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { isFillingLots } from '../model/auction.js'
import type { HydratedRoadsAndBoatsGameState } from '../model/gameState.js'
import { isAnnouncing, isAsked, isAtWork, isOnlyAskedForOrder, settingOf } from '../model/order.js'
import { Phase } from '../model/phases.js'
import type { HydratedRoadsAndBoatsPlayerState } from '../model/playerState.js'
import {
    continueAuction,
    continueDrought,
    continueFiring,
    continueFlood,
    continueSetting,
    continueSettling,
    continueTrading,
    continueWonder,
    continueWork
} from './flow.js'
import { RoadsAndBoatsStateHandler, type RoadsAndBoatsContext } from './handler.js'

export class AuctioningStateHandler extends RoadsAndBoatsStateHandler {
    protected readonly accepts = [ActionType.AddToLot, ActionType.Bid]

    protected override available(
        _player: HydratedRoadsAndBoatsPlayerState,
        state: HydratedRoadsAndBoatsGameState
    ): ActionType[] {
        return [isFillingLots(state) ? ActionType.AddToLot : ActionType.Bid]
    }

    onAction(action: HydratedAction, context: RoadsAndBoatsContext): MachineState {
        return continueAuction(
            context,
            action.type === ActionType.Bid ? action.playerId : undefined
        )
    }
}

export class ChoosingHomesStateHandler extends RoadsAndBoatsStateHandler {
    protected readonly accepts = [ActionType.ChooseHome]

    onAction(_action: HydratedAction, context: RoadsAndBoatsContext): MachineState {
        return continueSettling(context)
    }
}

export class FiringPlantsStateHandler extends RoadsAndBoatsStateHandler {
    protected readonly accepts = [ActionType.FirePlant, ActionType.LeavePlant]

    onAction(_action: HydratedAction, context: RoadsAndBoatsContext): MachineState {
        return continueFiring(context)
    }
}

const ANYWHERE: readonly ActionType[] = [
    ActionType.MoveGoods,
    ActionType.Board,
    ActionType.OfferExchange,
    ActionType.EndPhase,
    ActionType.Wait
]
const ABOUT_ORDER: readonly ActionType[] = [ActionType.CallForOrder, ActionType.LetOrderStand]
const ANSWERS: readonly ActionType[] = [ActionType.AcceptExchange, ActionType.DeclineExchange]

const IN_PHASE: Record<Phase, readonly ActionType[]> = {
    [Phase.Production]: [
        ActionType.Produce,
        ActionType.MakeTransporter,
        ActionType.Research,
        ActionType.UpgradeFactory,
        ActionType.BreedDonkeys,
        ActionType.UseManager,
        ActionType.LeaveManager,
        ActionType.PlanAhead,
        ...ANYWHERE
    ],
    [Phase.Movement]: [
        ActionType.Move,
        ActionType.Fly,
        ActionType.DropGoods,
        ActionType.LandPlane,
        ActionType.TakeTrain,
        ActionType.Unload,
        ActionType.PlanAhead,
        ...ANYWHERE
    ],
    [Phase.Building]: [
        ActionType.Build,
        ActionType.DigShaft,
        ActionType.BuildRoad,
        ActionType.BuildPowerLine,
        ActionType.BuildBridge,
        ActionType.BuildWall,
        ActionType.BreakWall,
        ActionType.Strengthen,
        ActionType.BombBuilding,
        ActionType.PlanAhead,
        ...ANYWHERE
    ],
    [Phase.Wonder]: [ActionType.PlanAhead]
}

const IN_MODULE: Partial<Record<ActionType, Module>> = {
    [ActionType.UseManager]: Module.Management,
    [ActionType.LeaveManager]: Module.Management,
    [ActionType.Fly]: Module.Planes,
    [ActionType.DropGoods]: Module.Planes,
    [ActionType.LandPlane]: Module.Planes,
    [ActionType.BuildPowerLine]: Module.Electricity,
    [ActionType.Strengthen]: Module.Bombs,
    [ActionType.BombBuilding]: Module.Bombs
}

const ABOUT_MANAGERS: readonly ActionType[] = [ActionType.UseManager, ActionType.LeaveManager]

function isInGame(state: HydratedRoadsAndBoatsGameState, type: ActionType): boolean {
    if (type === ActionType.TakeTrain) return state.rails.length > 0
    if (type === ActionType.Wait || type === ActionType.PlanAhead) return state.playsTogether
    if (type === ActionType.OfferExchange) return !state.solo
    const module = IN_MODULE[type]
    return module === undefined || state.plays(module)
}

export class WorkingStateHandler extends RoadsAndBoatsStateHandler {
    protected readonly accepts = [
        ...new Set([
            ...Object.values(IN_PHASE).flat(),
            ...ABOUT_ORDER,
            ...ANSWERS,
            ActionType.WithdrawExchange,
            ActionType.EndPlan,
            ActionType.SkipPhase
        ])
    ]

    protected override available(
        player: HydratedRoadsAndBoatsPlayerState,
        state: HydratedRoadsAndBoatsGameState
    ): ActionType[] {
        if (isAsked(state, player) && state.oneAtATime) return [...ANSWERS]
        if (isAnnouncing(state, player)) return [...ABOUT_MANAGERS]
        if (isOnlyAskedForOrder(state, player)) return [...ABOUT_ORDER]
        const asked = state.exchanges.some(({ fromId }) => fromId === player.playerId)
        const working = isAtWork(state, player)
        return [
            ...(working ? IN_PHASE[player.phase].filter((type) => isInGame(state, type)) : []),
            ...(working && !player.acceptsOrder && !state.solo ? ABOUT_ORDER : []),
            ...(asked ? [ActionType.WithdrawExchange] : []),
            ...(isAsked(state, player) ? ANSWERS : [])
        ]
    }

    onAction(_action: HydratedAction, context: RoadsAndBoatsContext): MachineState {
        return continueWork(context)
    }
}

export class SettingOrderStateHandler extends RoadsAndBoatsStateHandler {
    protected readonly accepts = [ActionType.AnswerPrayer, ActionType.ChooseSlot]

    protected override available(
        _player: HydratedRoadsAndBoatsPlayerState,
        state: HydratedRoadsAndBoatsGameState
    ): ActionType[] {
        const praying = settingOf(state).asked.length > 0
        return [praying ? ActionType.AnswerPrayer : ActionType.ChooseSlot]
    }

    onAction(_action: HydratedAction, context: RoadsAndBoatsContext): MachineState {
        return continueSetting(context)
    }
}

export class TradingStateHandler extends RoadsAndBoatsStateHandler {
    protected readonly accepts = [
        ActionType.OfferTrade,
        ActionType.WithdrawTrade,
        ActionType.AcceptTrade,
        ActionType.DeclineTrade,
        ActionType.MoveGoods,
        ActionType.FinishTrading
    ]

    protected override available(
        { playerId }: HydratedRoadsAndBoatsPlayerState,
        { oneAtATime, offers, trading }: HydratedRoadsAndBoatsGameState
    ): ActionType[] {
        assertExists(trading, 'The trading has begun')
        const answers = [ActionType.AcceptTrade, ActionType.DeclineTrade]
        const isAsked = offers.some(({ toId }) => toId === playerId)
        if (isAsked && (oneAtATime || !trading.includes(playerId))) return answers
        return this.accepts.filter((type) => isAsked || !answers.includes(type))
    }

    onAction(_action: HydratedAction, context: RoadsAndBoatsContext): MachineState {
        return continueTrading(context)
    }
}

export class BuildingWonderStateHandler extends RoadsAndBoatsStateHandler {
    protected readonly accepts = [
        ActionType.BuyBrick,
        ActionType.MoveGoods,
        ActionType.PassWonder,
        ActionType.EndPlan
    ]

    // Among those who are still busy a planner can be asked for an exchange here.
    protected override available(
        player: HydratedRoadsAndBoatsPlayerState,
        state: HydratedRoadsAndBoatsGameState
    ): ActionType[] {
        const own = this.accepts.filter((type) => type !== ActionType.EndPlan)
        return isAsked(state, player) ? [...own, ...ANSWERS] : own
    }

    onAction(_action: HydratedAction, context: RoadsAndBoatsContext): MachineState {
        return continueWonder(context)
    }
}

export class FleeingStateHandler extends RoadsAndBoatsStateHandler {
    protected readonly accepts = [
        ActionType.Flee,
        ActionType.MoveGoods,
        ActionType.Board,
        ActionType.MoveHome,
        ActionType.FinishFleeing
    ]

    onAction(_action: HydratedAction, context: RoadsAndBoatsContext): MachineState {
        return continueFlood(context)
    }
}

export class GivingUpBoatsStateHandler extends RoadsAndBoatsStateHandler {
    protected readonly accepts = [ActionType.GiveUpBoats]

    onAction(_action: HydratedAction, context: RoadsAndBoatsContext): MachineState {
        return continueDrought(context)
    }
}

export class EndOfGameStateHandler extends RoadsAndBoatsStateHandler {
    protected readonly accepts: ActionType[] = []

    onAction(): MachineState {
        throw Error('The game is over')
    }
}
