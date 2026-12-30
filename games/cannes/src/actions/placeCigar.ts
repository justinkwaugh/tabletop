import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedCannesGameState } from '../model/gameState.js'
import { PlayerAction } from './playerAction.js'
import { Good } from '../components/goods.js'
import { Link } from '../components/hexes.js'
import { PEOPLE_PER_CIGAR } from '../components/setup.js'

export type PlaceCigar = Type.Static<typeof PlaceCigar>
export const PlaceCigar = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlaceCigar),
            link: Link
        })
    ])
)

const PlaceCigarValidator = Compile(PlaceCigar)

export function isPlaceCigar(action?: GameAction): action is PlaceCigar {
    return action?.type === ActionType.PlaceCigar
}

export class HydratedPlaceCigar extends HydratableAction<typeof PlaceCigar> implements PlaceCigar {
    declare type: ActionType.PlaceCigar
    declare playerId: string
    declare link: Link

    constructor(data: PlaceCigar) {
        super(data, PlaceCigarValidator)
    }

    apply(state: HydratedCannesGameState) {
        assert(state.canPlaceCigar(this.playerId, this.link), 'The cigar cannot go here')
        state.getPlayerState(this.playerId).spend({ [Good.People]: PEOPLE_PER_CIGAR })
        state.cigars.push(this.link)
    }
}
