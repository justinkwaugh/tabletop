import { GameAction, HydratableAction } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { CardIdSchema } from '../components/cards.js'
import { Contract, GameKind, NormalGame } from '../components/gameKinds.js'
import { ActionType } from '../definition/actions.js'
import type { HydratedDoppelkopfGameState } from '../model/gameState.js'
import { Said } from '../model/playerState.js'

export type ResolveReservationsResult = Type.Static<typeof ResolveReservationsResult>
export const ResolveReservationsResult = Type.Object({
    answers: Type.Array(Type.Object({ playerId: Type.String(), said: Type.Enum(Said) })),
    named: Type.Array(Contract),
    contract: Contract,
    // A Neu geben shows the nines it was named for.
    nines: Type.Optional(Type.Array(CardIdSchema))
})

// Tells everyone's answers and the reservations named in seat order, and starts the hand.
export type ResolveReservations = Type.Static<typeof ResolveReservations>
export const ResolveReservations = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.ResolveReservations),
            metadata: Type.Optional(ResolveReservationsResult)
        })
    ])
)

export const ResolveReservationsValidator = Compile(ResolveReservations)

export function isResolveReservations(action?: GameAction): action is ResolveReservations {
    return action?.type === ActionType.ResolveReservations
}

export class HydratedResolveReservations
    extends HydratableAction<typeof ResolveReservations>
    implements ResolveReservations
{
    declare type: ActionType.ResolveReservations
    declare metadata?: ResolveReservationsResult

    constructor(data: ResolveReservations) {
        super(data, ResolveReservationsValidator)
    }

    apply(state: HydratedDoppelkopfGameState) {
        const answers = state.answers()
        const named = state.namedReservations()
        const contract = named.at(-1) ?? NormalGame
        const nines =
            contract.kind === GameKind.NeuGeben && contract.playerId !== undefined
                ? state.nines(contract.playerId)
                : undefined
        state.settle(contract)
        this.metadata = { answers, named, contract, ...(nines ? { nines } : {}) }
    }
}
