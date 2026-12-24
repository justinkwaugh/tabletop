import type { HydratedAction } from '@tabletop/common'
import { DeclareLoyalties } from '../actions/loyalty.js'
import { RefreshMarket, ResolveTopple } from '../actions/turn.js'
import { SpecialAction } from '../components/modes.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedPaxGameState } from '../model/gameState.js'
import { nextState, waitingPlayer } from '../model/flow.js'
import { buyProblem } from '../model/limits.js'
import { marketSlots } from '../model/market.js'
import { availableSpecials } from '../model/specials.js'
import { mustAct } from '../model/turn.js'
import { PaxStateHandler, type PaxContext } from './handler.js'

export class ChoosingLoyaltyStateHandler extends PaxStateHandler {
    protected readonly accepts = [ActionType.ChooseLoyalty, ActionType.DeclareLoyalties]

    protected override available(playerId: string, state: HydratedPaxGameState) {
        return state.activePlayerIds.includes(playerId) ? [ActionType.ChooseLoyalty] : []
    }

    enter(context: PaxContext) {
        if (context.gameState.activePlayerIds.length === 0) {
            context.addSystemAction(DeclareLoyalties)
        }
    }

    onAction(action: HydratedAction, _context: PaxContext): MachineState {
        return action.type === ActionType.DeclareLoyalties
            ? MachineState.Acting
            : MachineState.ChoosingLoyalty
    }
}

const ACTIONS_OF_SPECIAL: Record<SpecialAction, readonly ActionType[]> = {
    [SpecialAction.Campaign]: [ActionType.Campaign],
    [SpecialAction.Assassinate]: [ActionType.Assassinate],
    [SpecialAction.Bribe]: [ActionType.Bribe],
    [SpecialAction.CounterEspionage]: [ActionType.CounterEspionage],
    [SpecialAction.Travel]: [ActionType.Travel],
    [SpecialAction.Tax]: [ActionType.Tax],
    [SpecialAction.Commerce]: [ActionType.Commerce],
    [SpecialAction.Gift]: [ActionType.BuyGift, ActionType.GiveRupees]
}

export class ActingStateHandler extends PaxStateHandler {
    protected readonly accepts = [
        ActionType.DiscardCard,
        ActionType.BuyCard,
        ActionType.PlayCard,
        ...Object.values(ACTIONS_OF_SPECIAL).flat(),
        ActionType.AskPlayer,
        ActionType.DeclineOffer,
        ActionType.EndTurn
    ]

    protected override available(playerId: string, state: HydratedPaxGameState): ActionType[] {
        if (state.turnPlayerId() !== playerId) return []
        const holdsCards = state.getPlayerState(playerId).hand.length > 0
        const standard = state.turn.actionsLeft > 0
        const buys = marketSlots(state.market).some(
            ({ card }) => !buyProblem(state, playerId, card.cardId)
        )
        const specials = availableSpecials(state, playerId).flatMap(
            ({ action }) => ACTIONS_OF_SPECIAL[action]
        )
        return [
            ...(standard && holdsCards ? [ActionType.DiscardCard, ActionType.PlayCard] : []),
            ...(buys ? [ActionType.BuyCard] : []),
            ...new Set(specials),
            ActionType.AskPlayer,
            ...(state.turn.offers.length > 0 ? [ActionType.DeclineOffer] : []),
            ...(mustAct(state, playerId) ? [] : [ActionType.EndTurn])
        ]
    }

    enter(context: PaxContext) {
        const playerId = context.gameState.turnPlayerId()
        context.gameState.activePlayerIds = playerId === undefined ? [] : [playerId]
    }

    onAction(_action: HydratedAction, context: PaxContext): MachineState {
        return nextState(context.gameState)
    }
}

// Waits for one player to make the choice at the head of the state's tasks.
export class TaskStateHandler extends PaxStateHandler {
    protected readonly accepts: readonly ActionType[]

    constructor(action: ActionType) {
        super()
        this.accepts = [action]
    }

    enter(context: PaxContext) {
        const playerId = waitingPlayer(context.gameState)
        context.gameState.activePlayerIds = playerId === undefined ? [] : [playerId]
    }

    onAction(_action: HydratedAction, context: PaxContext): MachineState {
        return nextState(context.gameState)
    }
}

export class ResolvingToppleStateHandler extends PaxStateHandler {
    protected readonly accepts = [ActionType.ResolveTopple]

    protected override available() {
        return []
    }

    enter(context: PaxContext) {
        context.addSystemAction(ResolveTopple)
    }

    onAction(_action: HydratedAction, context: PaxContext): MachineState {
        return nextState(context.gameState)
    }
}

export class CleaningUpStateHandler extends PaxStateHandler {
    protected readonly accepts = [ActionType.RefreshMarket]

    protected override available() {
        return []
    }

    enter(context: PaxContext) {
        context.addSystemAction(RefreshMarket)
    }

    onAction(_action: HydratedAction, context: PaxContext): MachineState {
        return nextState(context.gameState)
    }
}

export class EndOfGameStateHandler extends PaxStateHandler {
    protected readonly accepts = []

    enter(context: PaxContext) {
        context.gameState.activePlayerIds = []
    }

    onAction(_action: HydratedAction, _context: PaxContext): MachineState {
        return MachineState.EndOfGame
    }
}
