import { Hydratable, PlayerState } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { AmazonColor } from './board.js'

// A player plays the amazons of one colour, White or Black.
export type AmazonsPlayerState = Type.Static<typeof AmazonsPlayerState>
export const AmazonsPlayerState = Type.Evaluate(
    Type.Intersect([Type.Omit(PlayerState, ['color']), Type.Object({ color: AmazonColor })])
)

export const AmazonsPlayerStateValidator = Compile(AmazonsPlayerState)

export class HydratedAmazonsPlayerState
    extends Hydratable<typeof AmazonsPlayerState>
    implements AmazonsPlayerState
{
    declare playerId: string
    declare color: AmazonColor

    constructor(data: AmazonsPlayerState) {
        super(data, AmazonsPlayerStateValidator)
    }
}
