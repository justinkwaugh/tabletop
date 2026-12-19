import { Color, Hydratable, PlayerState } from '@tabletop/common'
import { Compile } from 'typebox/compile'

export type TakPlayerState = PlayerState
export const TakPlayerState = PlayerState

export const TakPlayerStateValidator = Compile(TakPlayerState)

export class HydratedTakPlayerState
    extends Hydratable<typeof TakPlayerState>
    implements TakPlayerState
{
    declare playerId: string
    declare color: Color

    constructor(data: TakPlayerState) {
        super(data, TakPlayerStateValidator)
    }
}
