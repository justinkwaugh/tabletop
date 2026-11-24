import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Color, Hydratable, PlayerState } from '@tabletop/common'
import { CardCounts } from './cards.js'

export type PrairiePlayerState = Type.Static<typeof PrairiePlayerState>
export const PrairiePlayerState = Type.Evaluate(
    Type.Intersect([
        PlayerState,
        Type.Object({
            cash: Type.Number(),
            // The player's personal action cards, by kind. Every hand is public.
            hand: CardCounts
        })
    ])
)

export const PrairiePlayerStateValidator = Compile(PrairiePlayerState)

export class HydratedPrairiePlayerState
    extends Hydratable<typeof PrairiePlayerState>
    implements PrairiePlayerState
{
    declare playerId: string
    declare color: Color
    declare cash: number
    declare hand: CardCounts

    constructor(data: PrairiePlayerState) {
        super(data, PrairiePlayerStateValidator)
    }
}
