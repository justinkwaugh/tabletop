import { ActionType } from './actions.js'
import { MovePiece } from '../actions/movePiece.js'
import { PushPillar } from '../actions/pushPillar.js'

export const KingsValleyApiActions = {
    [ActionType.MovePiece]: MovePiece,
    [ActionType.PushPillar]: PushPillar
}
