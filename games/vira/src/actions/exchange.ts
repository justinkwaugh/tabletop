import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, Visibility } from '@tabletop/common'
import { CardIdSchema } from '../components/cards.js'
import { ActionType } from '../definition/actions.js'
import type { HydratedViraGameState } from '../model/gameState.js'

export type ExchangeResult = Type.Static<typeof ExchangeResult>
export const ExchangeResult = Type.Object({
    count: Type.Integer({ minimum: 0 }),
    drawn: Visibility.protect(Type.Array(CardIdSchema), { policy: Visibility.Policy.Actor }),
    // Omköp: the pinnar the declarer paid each opponent before exchanging again.
    omkopPinnar: Type.Optional(Type.Integer({ minimum: 0 }))
})

// A player discards cards and draws as many from the top of the stock; only they see which.
export type Exchange = Type.Static<typeof Exchange>
export const Exchange = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Exchange),
            playerId: Type.String(),
            revealsInfo: Type.Literal(true),
            cardIds: Visibility.protect(Type.Array(CardIdSchema), {
                policy: Visibility.Policy.Actor
            }),
            metadata: Type.Optional(ExchangeResult)
        })
    ])
)

export const ExchangeValidator = Compile(Exchange)

export function isExchange(action?: GameAction): action is Exchange {
    return action?.type === ActionType.Exchange
}

export class HydratedExchange extends HydratableAction<typeof Exchange> implements Exchange {
    declare type: ActionType.Exchange
    declare playerId: string
    declare revealsInfo: true
    declare cardIds: string[]
    declare metadata?: ExchangeResult

    constructor(data: Exchange) {
        super(data, ExchangeValidator)
    }

    apply(state: HydratedViraGameState) {
        const { drawn, omkopPinnar } = state.exchange(this.playerId, this.cardIds)
        this.metadata = {
            count: drawn.length,
            drawn,
            ...(omkopPinnar === undefined ? {} : { omkopPinnar })
        }
    }
}
