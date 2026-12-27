import { Color, Hydratable, PlayerState } from '@tabletop/common'
import { Compile } from 'typebox/compile'

export type PontePlayerState = PlayerState
export const PontePlayerState = PlayerState

export const PontePlayerStateValidator = Compile(PontePlayerState)

export class HydratedPontePlayerState
    extends Hydratable<typeof PontePlayerState>
    implements PontePlayerState
{
    declare playerId: string
    declare color: Color

    constructor(data: PontePlayerState) {
        super(data, PontePlayerStateValidator)
    }
}
