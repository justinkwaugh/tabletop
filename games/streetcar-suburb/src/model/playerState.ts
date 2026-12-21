import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Hydratable, PlayerState, Color } from '@tabletop/common'
import { EDGE_COUNT, EdgeId } from './geometry.js'
import { HouseId } from './board.js'
import { CELL_COUNT } from './geometry.js'

export type StreetcarPlayerState = Type.Static<typeof StreetcarPlayerState>
export const StreetcarPlayerState = Type.Evaluate(
    Type.Intersect([
        PlayerState,
        Type.Object({
            // The edges this player's streetcar lines run along, in the order drawn.
            lines: Type.Array(EdgeId, { maxItems: EDGE_COUNT }),
            // The housing limits this player has removed, in the order taken.
            taken: Type.Array(HouseId, { maxItems: CELL_COUNT })
        })
    ])
)

export const StreetcarPlayerStateValidator = Compile(StreetcarPlayerState)

export class HydratedStreetcarPlayerState
    extends Hydratable<typeof StreetcarPlayerState>
    implements StreetcarPlayerState
{
    declare playerId: string
    declare color: Color
    declare lines: EdgeId[]
    declare taken: HouseId[]

    constructor(data: StreetcarPlayerState) {
        super(data, StreetcarPlayerStateValidator)
    }
}
