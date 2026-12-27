import { GameAction, HydratableAction, Visibility } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { ReservationSchema, type Reservation } from '../components/gameKinds.js'
import { ActionType } from '../definition/actions.js'
import type { HydratedDoppelkopfGameState } from '../model/gameState.js'

// Everyone answers at once and in secret; the table learns the answers once all are in.
export type Reserve = Type.Static<typeof Reserve>
export const Reserve = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Reserve),
            playerId: Type.String(),
            reservation: Visibility.protect(Type.Optional(ReservationSchema), {
                policy: Visibility.Policy.Actor
            })
        })
    ])
)

export const ReserveValidator = Compile(Reserve)

export function isReserve(action?: GameAction): action is Reserve {
    return action?.type === ActionType.Reserve
}

export function reservationGroup(state: HydratedDoppelkopfGameState): string {
    return `reservations-${state.dealNumber()}`
}

export class HydratedReserve extends HydratableAction<typeof Reserve> implements Reserve {
    declare type: ActionType.Reserve
    declare playerId: string
    declare reservation?: Reservation

    constructor(data: Reserve) {
        super(data, ReserveValidator)
    }

    apply(state: HydratedDoppelkopfGameState) {
        state.reserve(this.playerId, this.reservation)
    }
}
