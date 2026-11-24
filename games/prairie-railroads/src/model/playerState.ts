import { Hydratable, PlayerState } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Color } from '@tabletop/common'

export type PrairiePlayerState = Type.Static<typeof PrairiePlayerState>
export const PrairiePlayerState = Type.Evaluate(Type.Intersect([PlayerState, Type.Object({})]))

export const PrairiePlayerStateValidator = Compile(PrairiePlayerState)

export class HydratedPrairiePlayerState
    extends Hydratable<typeof PrairiePlayerState>
    implements PrairiePlayerState
{
    declare playerId: string
    declare color: Color

    constructor(data: PrairiePlayerState) {
        super(data, PrairiePlayerStateValidator)
    }
}
