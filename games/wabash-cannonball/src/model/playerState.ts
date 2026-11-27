import { Compile } from 'typebox/compile'
import { Color, Hydratable, PlayerState } from '@tabletop/common'

export type WabashPlayerState = PlayerState
export const WabashPlayerState = PlayerState

export const WabashPlayerStateValidator = Compile(WabashPlayerState)

export class HydratedWabashPlayerState
    extends Hydratable<typeof WabashPlayerState>
    implements WabashPlayerState
{
    declare playerId: string
    declare color: Color

    constructor(data: WabashPlayerState) {
        super(data, WabashPlayerStateValidator)
    }
}
