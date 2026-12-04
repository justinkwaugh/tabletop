import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Color, Hydratable, PlayerState } from '@tabletop/common'

export type WabashPlayerState = Type.Static<typeof WabashPlayerState>
export const WabashPlayerState = Type.Evaluate(
    Type.Intersect([
        PlayerState,
        Type.Object({
            cash: Type.Integer({ minimum: 0 })
        })
    ])
)

export const WabashPlayerStateValidator = Compile(WabashPlayerState)

export class HydratedWabashPlayerState
    extends Hydratable<typeof WabashPlayerState>
    implements WabashPlayerState
{
    declare playerId: string
    declare color: Color
    declare cash: number

    constructor(data: WabashPlayerState) {
        super(data, WabashPlayerStateValidator)
    }
}
