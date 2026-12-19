import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { CardIdSchema } from '../components/cards.js'
import { ActionType } from '../definition/actions.js'
import type { HydratedDoppelkopfGameState } from '../model/gameState.js'

export type DealResult = Type.Static<typeof DealResult>
export const DealResult = Type.Object({
    dealerId: Type.String(),
    deal: Type.Integer({ minimum: 1 }),
    // The same hand number dealt again.
    again: Type.Optional(Type.Literal(true)),
    // House rule: who was dealt five nines or more, shown to all, so it is dealt again.
    fiveNines: Type.Optional(
        Type.Object({ playerId: Type.String(), cardIds: Type.Array(CardIdSchema) })
    )
})

// The deal passes to the next player, who deals a new hand from a fresh shuffle.
export type DealHand = Type.Static<typeof DealHand>
export const DealHand = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.DealHand),
            revealsInfo: Type.Literal(true),
            metadata: Type.Optional(DealResult)
        })
    ])
)

export const DealHandValidator = Compile(DealHand)

export function isDealHand(action?: GameAction): action is DealHand {
    return action?.type === ActionType.DealHand
}

export class HydratedDealHand extends HydratableAction<typeof DealHand> implements DealHand {
    declare type: ActionType.DealHand
    declare revealsInfo: true
    declare metadata?: DealResult

    constructor(data: DealHand) {
        super(data, DealHandValidator)
    }

    apply(state: HydratedDoppelkopfGameState) {
        state.passDeal()
        const again = state.dealAgain
        state.dealHand(state.getProtectedPrng().random)
        state.dealCount += 1
        const holderId = state.redealsAtOnce()
        if (holderId !== undefined) {
            state.dealAgain = true
        }
        this.metadata = {
            dealerId: state.dealerId,
            deal: state.dealNumber(),
            ...(again ? { again } : {}),
            ...(holderId === undefined
                ? {}
                : { fiveNines: { playerId: holderId, cardIds: state.nines(holderId) } })
        }
    }
}
