import { GameAction, HydratableAction, Visibility } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { CardIdSchema } from '../components/cards.js'
import { ActionType } from '../definition/actions.js'
import type { HydratedDoppelkopfGameState } from '../model/gameState.js'

const HiddenCards = Visibility.protect(Type.Array(CardIdSchema), {
    policy: Visibility.Policy.Actor
})

// House rule: the Armut player passes three cards face down, every trump they hold among them.
export type PassArmut = Type.Static<typeof PassArmut>
export const PassArmut = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.PassArmut),
            playerId: Type.String(),
            cardIds: HiddenCards
        })
    ])
)

export const PassArmutValidator = Compile(PassArmut)

export function isPassArmut(action?: GameAction): action is PassArmut {
    return action?.type === ActionType.PassArmut
}

export class HydratedPassArmut extends HydratableAction<typeof PassArmut> implements PassArmut {
    declare type: ActionType.PassArmut
    declare playerId: string
    declare cardIds: string[]

    constructor(data: PassArmut) {
        super(data, PassArmutValidator)
    }

    apply(state: HydratedDoppelkopfGameState) {
        state.passArmut(this.playerId, this.cardIds)
    }
}

// The player asked picks the cards up, and so partners the Armut player.
export type TakeArmut = Type.Static<typeof TakeArmut>
export const TakeArmut = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId', 'revealsInfo']),
        Type.Object({
            type: Type.Literal(ActionType.TakeArmut),
            playerId: Type.String(),
            revealsInfo: Type.Literal(true)
        })
    ])
)

export const TakeArmutValidator = Compile(TakeArmut)

export function isTakeArmut(action?: GameAction): action is TakeArmut {
    return action?.type === ActionType.TakeArmut
}

export class HydratedTakeArmut extends HydratableAction<typeof TakeArmut> implements TakeArmut {
    declare type: ActionType.TakeArmut
    declare playerId: string
    declare revealsInfo: true

    constructor(data: TakeArmut) {
        super(data, TakeArmutValidator)
    }

    apply(state: HydratedDoppelkopfGameState) {
        state.takeArmut(this.playerId)
    }
}

// When all three decline, the hand is dealt again.
export type DeclineArmut = Type.Static<typeof DeclineArmut>
export const DeclineArmut = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.DeclineArmut),
            playerId: Type.String()
        })
    ])
)

export const DeclineArmutValidator = Compile(DeclineArmut)

export function isDeclineArmut(action?: GameAction): action is DeclineArmut {
    return action?.type === ActionType.DeclineArmut
}

export class HydratedDeclineArmut
    extends HydratableAction<typeof DeclineArmut>
    implements DeclineArmut
{
    declare type: ActionType.DeclineArmut
    declare playerId: string

    constructor(data: DeclineArmut) {
        super(data, DeclineArmutValidator)
    }

    apply(state: HydratedDoppelkopfGameState) {
        state.declineArmut(this.playerId)
    }
}

// The taker gives back any three cards; nobody is told how many trumps.
export type ReturnArmut = Type.Static<typeof ReturnArmut>
export const ReturnArmut = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId', 'revealsInfo']),
        Type.Object({
            type: Type.Literal(ActionType.ReturnArmut),
            playerId: Type.String(),
            revealsInfo: Type.Literal(true),
            cardIds: HiddenCards
        })
    ])
)

export const ReturnArmutValidator = Compile(ReturnArmut)

export function isReturnArmut(action?: GameAction): action is ReturnArmut {
    return action?.type === ActionType.ReturnArmut
}

export class HydratedReturnArmut
    extends HydratableAction<typeof ReturnArmut>
    implements ReturnArmut
{
    declare type: ActionType.ReturnArmut
    declare playerId: string
    declare revealsInfo: true
    declare cardIds: string[]

    constructor(data: ReturnArmut) {
        super(data, ReturnArmutValidator)
    }

    apply(state: HydratedDoppelkopfGameState) {
        state.returnArmut(this.playerId, this.cardIds)
    }
}
