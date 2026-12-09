import { Color, Hydratable, PlayerState } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { BirdColor } from './birds.js'

export type VoloPlayerState = Type.Static<typeof VoloPlayerState>
export const VoloPlayerState = Type.Evaluate(
    Type.Intersect([
        PlayerState,
        Type.Object({
            birds: Type.Enum(BirdColor)
        })
    ])
)

export const VoloPlayerStateValidator = Compile(VoloPlayerState)

export class HydratedVoloPlayerState
    extends Hydratable<typeof VoloPlayerState>
    implements VoloPlayerState
{
    declare playerId: string
    declare color: Color
    declare birds: BirdColor

    constructor(data: VoloPlayerState) {
        super(data, VoloPlayerStateValidator)
    }
}
