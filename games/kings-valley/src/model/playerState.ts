import { Hydratable, PlayerState } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { MOON_TOKENS, Side } from './layouts.js'

// A player plays one side: the light pieces, which move first, or the dark. In the Moon
// Labyrinth each also holds moon tokens, one spent for each pillar stone pushed.
export type KingsValleyPlayerState = Type.Static<typeof KingsValleyPlayerState>
export const KingsValleyPlayerState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(PlayerState, ['color']),
        Type.Object({
            color: Side,
            moons: Type.Optional(Type.Integer({ minimum: 0, maximum: MOON_TOKENS }))
        })
    ])
)

export const KingsValleyPlayerStateValidator = Compile(KingsValleyPlayerState)

export class HydratedKingsValleyPlayerState
    extends Hydratable<typeof KingsValleyPlayerState>
    implements KingsValleyPlayerState
{
    declare playerId: string
    declare color: Side
    declare moons?: number

    constructor(data: KingsValleyPlayerState) {
        super(data, KingsValleyPlayerStateValidator)
    }
}
