import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Color, Hydratable, PlayerState } from '@tabletop/common'

export type ZimbabwePlayerState = Type.Static<typeof ZimbabwePlayerState>
export const ZimbabwePlayerState = Type.Evaluate(
    Type.Intersect([
        PlayerState,
        Type.Object({
            cattle: Type.Integer({ minimum: 0 })
        })
    ])
)

export const ZimbabwePlayerStateValidator = Compile(ZimbabwePlayerState)

export class HydratedZimbabwePlayerState
    extends Hydratable<typeof ZimbabwePlayerState>
    implements ZimbabwePlayerState
{
    declare playerId: string
    declare color: Color
    declare cattle: number

    constructor(data: ZimbabwePlayerState) {
        super(data, ZimbabwePlayerStateValidator)
    }
}
