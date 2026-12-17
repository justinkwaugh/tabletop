import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    AxialCoordinates,
    GameAction,
    HydratableAction,
    MachineContext,
    sameCoordinates
} from '@tabletop/common'
import { HydratedVoloGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { BirdId } from '../model/birds.js'

export type AddBirdMetadata = Type.Static<typeof AddBirdMetadata>
// `passedPlayerId` names a player whose turn this action's end skipped, as they could not act.
export const AddBirdMetadata = Type.Object({
    birdId: BirdId,
    passedPlayerId: Type.Optional(Type.String())
})

// A new bird added from the player's supply to a vacant point.
export type AddBird = Type.Static<typeof AddBird>
export const AddBird = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.AddBird),
            playerId: Type.String(),
            coords: AxialCoordinates,
            metadata: Type.Optional(AddBirdMetadata)
        })
    ])
)

export const AddBirdValidator = Compile(AddBird)

export function isAddBird(action?: GameAction): action is AddBird {
    return action?.type === ActionType.AddBird
}

export class HydratedAddBird extends HydratableAction<typeof AddBird> implements AddBird {
    declare type: ActionType.AddBird
    declare playerId: string
    declare coords: AxialCoordinates
    declare metadata?: AddBirdMetadata

    constructor(data: AddBird) {
        super(data, AddBirdValidator)
    }

    apply(state: HydratedVoloGameState, _context?: MachineContext) {
        const birdId = state.board.nextBirdOf(state.birdsOf(this.playerId))
        if (birdId === undefined || !this.isValid(state)) {
            throw Error('Invalid AddBird action')
        }
        state.board.add(birdId, this.coords)
        this.metadata = { birdId }
    }

    isValid(state: HydratedVoloGameState): boolean {
        return state
            .placementsFor(this.playerId)
            .some((coords) => sameCoordinates(coords, this.coords))
    }
}
