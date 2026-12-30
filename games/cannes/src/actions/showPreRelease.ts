import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedCannesGameState } from '../model/gameState.js'
import { PlayerAction } from './playerAction.js'
import { type PreReleaseGood, PreReleaseGoodSchema } from '../components/goods.js'
import { PRE_RELEASE_PROFIT } from '../components/setup.js'

export type ShowPreRelease = Type.Static<typeof ShowPreRelease>
export const ShowPreRelease = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.ShowPreRelease),
            good: PreReleaseGoodSchema
        })
    ])
)

const ShowPreReleaseValidator = Compile(ShowPreRelease)

export function isShowPreRelease(action?: GameAction): action is ShowPreRelease {
    return action?.type === ActionType.ShowPreRelease
}

export class HydratedShowPreRelease
    extends HydratableAction<typeof ShowPreRelease>
    implements ShowPreRelease
{
    declare type: ActionType.ShowPreRelease
    declare playerId: string
    declare good: PreReleaseGood

    constructor(data: ShowPreRelease) {
        super(data, ShowPreReleaseValidator)
    }

    apply(state: HydratedCannesGameState) {
        assert(
            state.canShowPreRelease(this.playerId, this.good),
            'The player cannot show this on the pirate ship'
        )
        const player = state.getPlayerState(this.playerId)
        player.spend({ [this.good]: 1 })
        player.score += PRE_RELEASE_PROFIT
    }
}
