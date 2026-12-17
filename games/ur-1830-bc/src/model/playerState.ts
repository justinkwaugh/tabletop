import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Color, Hydratable, PlayerState } from '@tabletop/common'

export type UrPlayerState = Type.Static<typeof UrPlayerState>
export const UrPlayerState = Type.Evaluate(
    Type.Intersect([
        PlayerState,
        Type.Object({
            money: Type.Integer({ minimum: 0 })
        })
    ])
)

export const UrPlayerStateValidator = Compile(UrPlayerState)

export class HydratedUrPlayerState
    extends Hydratable<typeof UrPlayerState>
    implements UrPlayerState
{
    declare playerId: string
    declare color: Color
    declare money: number

    constructor(data: UrPlayerState) {
        super(data, UrPlayerStateValidator)
    }
}
