import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { AxialCoordinates, GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { HydratedVoloGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { BirdId } from '../model/birds.js'
import { SKY_RADIUS } from '../model/geometry.js'

export type FlyMetadata = Type.Static<typeof FlyMetadata>
// `birdIds` are the birds that flew, in line order; `passedPlayerId` names a player whose turn
// this action's end skipped, as they could not act.
export const FlyMetadata = Type.Object({
    birdIds: Type.Array(BirdId, { minItems: 1 }),
    passedPlayerId: Type.Optional(Type.String())
})

// A straight line of the player's birds flying `distance` points in one direction (an index into
// DIRECTIONS, clockwise from north).
export type Fly = Type.Static<typeof Fly>
export const Fly = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Fly),
            playerId: Type.String(),
            line: Type.Array(AxialCoordinates, { minItems: 1, maxItems: 2 * SKY_RADIUS }),
            direction: Type.Integer({ minimum: 0, maximum: 5 }),
            distance: Type.Integer({ minimum: 1, maximum: 2 * SKY_RADIUS }),
            metadata: Type.Optional(FlyMetadata)
        })
    ])
)

export const FlyValidator = Compile(Fly)

export function isFly(action?: GameAction): action is Fly {
    return action?.type === ActionType.Fly
}

export class HydratedFly extends HydratableAction<typeof Fly> implements Fly {
    declare type: ActionType.Fly
    declare playerId: string
    declare line: AxialCoordinates[]
    declare direction: number
    declare distance: number
    declare metadata?: FlyMetadata

    constructor(data: Fly) {
        super(data, FlyValidator)
    }

    apply(state: HydratedVoloGameState, _context?: MachineContext) {
        const flight = state.board.findFlight(state.birdsOf(this.playerId), this)
        if (flight === undefined) {
            throw Error('Invalid Fly action')
        }
        this.metadata = { birdIds: state.board.fly(flight) }
    }

    isValid(state: HydratedVoloGameState): boolean {
        return state.board.findFlight(state.birdsOf(this.playerId), this) !== undefined
    }
}
