import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { AxialCoordinates, GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { HydratedVoloGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { BoardBird } from '../model/board.js'

export type KeepRegionMetadata = Type.Static<typeof KeepRegionMetadata>
// `removed` are the opponent's birds cleared from every other region, where they stood;
// `passedPlayerId` names a player whose turn this action's end skipped, as they could not act.
export const KeepRegionMetadata = Type.Object({
    removed: Type.Array(BoardBird, { minItems: 1 }),
    passedPlayerId: Type.Optional(Type.String())
})

// After a move leaves the opponent's birds in two or more regions, the mover keeps the region
// holding the opponent's bird at `coords` and clears the opponent's birds from all the others.
export type KeepRegion = Type.Static<typeof KeepRegion>
export const KeepRegion = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.KeepRegion),
            playerId: Type.String(),
            coords: AxialCoordinates,
            metadata: Type.Optional(KeepRegionMetadata)
        })
    ])
)

export const KeepRegionValidator = Compile(KeepRegion)

export function isKeepRegion(action?: GameAction): action is KeepRegion {
    return action?.type === ActionType.KeepRegion
}

export class HydratedKeepRegion extends HydratableAction<typeof KeepRegion> implements KeepRegion {
    declare type: ActionType.KeepRegion
    declare playerId: string
    declare coords: AxialCoordinates
    declare metadata?: KeepRegionMetadata

    constructor(data: KeepRegion) {
        super(data, KeepRegionValidator)
    }

    apply(state: HydratedVoloGameState, _context?: MachineContext) {
        const kept = this.keptRegion(state)
        if (kept === undefined) {
            throw Error('Invalid KeepRegion action')
        }
        const removed = state.board.birds
            .filter(
                (bird) =>
                    !kept.includes(bird.id) &&
                    state.opponentRegions(this.playerId).some((region) => region.includes(bird.id))
            )
            .map((bird) => ({
                id: bird.id,
                coords: { ...bird.coords },
                ...(bird.heading === undefined ? {} : { heading: bird.heading })
            }))
        state.board.remove(removed.map((bird) => bird.id))
        this.metadata = { removed }
    }

    private keptRegion(state: HydratedVoloGameState): number[] | undefined {
        const id = state.board.birdAt(this.coords)
        if (id === undefined) return undefined
        const regions = state.opponentRegions(this.playerId)
        if (regions.length < 2) return undefined
        return regions.find((region) => region.includes(id))
    }

    isValid(state: HydratedVoloGameState): boolean {
        return this.keptRegion(state) !== undefined
    }
}
