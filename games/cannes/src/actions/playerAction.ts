import * as Type from 'typebox'
import { GameAction } from '@tabletop/common'

export const PlayerAction = Type.Evaluate(
    Type.Intersect([Type.Omit(GameAction, ['playerId']), Type.Object({ playerId: Type.String() })])
)
