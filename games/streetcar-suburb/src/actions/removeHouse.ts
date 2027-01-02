import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { HydratedStreetcarGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { Cell, CELL_COUNT } from '../model/geometry.js'
import { Building, HouseId } from '../model/board.js'

export type RemoveHouseMetadata = Type.Static<typeof RemoveHouseMetadata>
export const RemoveHouseMetadata = Type.Object({
    houseId: HouseId,
    built: Type.Array(Building, { maxItems: CELL_COUNT })
})

export type RemoveHouse = Type.Static<typeof RemoveHouse>
export const RemoveHouse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.RemoveHouse),
            playerId: Type.String(),
            cell: Cell,
            metadata: Type.Optional(RemoveHouseMetadata)
        })
    ])
)

export const RemoveHouseValidator = Compile(RemoveHouse)

export function isRemoveHouse(action?: GameAction): action is RemoveHouse {
    return action?.type === ActionType.RemoveHouse
}

export class HydratedRemoveHouse
    extends HydratableAction<typeof RemoveHouse>
    implements RemoveHouse
{
    declare type: ActionType.RemoveHouse
    declare playerId: string
    declare cell: Cell
    declare metadata?: RemoveHouseMetadata

    constructor(data: RemoveHouse) {
        super(data, RemoveHouseValidator)
    }

    apply(state: HydratedStreetcarGameState, _context?: MachineContext) {
        if (!this.isValid(state)) {
            throw Error('Invalid RemoveHouse action')
        }
        const { house, built } = state.removeHouse(this.playerId, this.cell)
        this.metadata = { houseId: house.id, built: built.map((building) => ({ ...building })) }
    }

    isValid(state: HydratedStreetcarGameState): boolean {
        return state.mayRemove() && state.board.isRemovable(this.cell)
    }
}
