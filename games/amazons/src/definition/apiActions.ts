import { ActionType } from './actions.js'
import { MoveAmazon } from '../actions/moveAmazon.js'
import { ShootArrow } from '../actions/shootArrow.js'
import { SwapColors } from '../actions/swapColors.js'

export const AmazonsApiActions = {
    [ActionType.MoveAmazon]: MoveAmazon,
    [ActionType.ShootArrow]: ShootArrow,
    [ActionType.SwapColors]: SwapColors
}
