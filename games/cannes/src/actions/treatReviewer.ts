import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedCannesGameState } from '../model/gameState.js'
import { PlayerAction } from './playerAction.js'
import { Genre, Good } from '../components/goods.js'

export type NewPopularity = Type.Static<typeof NewPopularity>
export const NewPopularity = Type.Object({ popularity: Type.Integer() })

export type TreatReviewer = Type.Static<typeof TreatReviewer>
export const TreatReviewer = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.TreatReviewer),
            genre: Type.Enum(Genre),
            metadata: Type.Optional(NewPopularity)
        })
    ])
)

const TreatReviewerValidator = Compile(TreatReviewer)

export function isTreatReviewer(action?: GameAction): action is TreatReviewer {
    return action?.type === ActionType.TreatReviewer
}

export class HydratedTreatReviewer
    extends HydratableAction<typeof TreatReviewer>
    implements TreatReviewer
{
    declare type: ActionType.TreatReviewer
    declare playerId: string
    declare genre: Genre
    declare metadata?: NewPopularity

    constructor(data: TreatReviewer) {
        super(data, TreatReviewerValidator)
    }

    apply(state: HydratedCannesGameState) {
        assert(state.canTreatReviewer(this.playerId, this.genre), 'The reviewer cannot help')
        state.getPlayerState(this.playerId).spend({ [Good.Beer]: 1 })
        state.popularity[this.genre] += 1
        this.metadata = { popularity: state.popularity[this.genre] }
    }
}
