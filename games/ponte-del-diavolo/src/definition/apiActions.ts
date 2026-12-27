import { ActionType } from './actions.js'
import { PlaceTile } from '../actions/placeTile.js'
import { BuildBridge } from '../actions/buildBridge.js'
import { Pass } from '../actions/pass.js'
import { SwapColors } from '../actions/swapColors.js'

export const PonteApiActions = {
    [ActionType.PlaceTile]: PlaceTile,
    [ActionType.BuildBridge]: BuildBridge,
    [ActionType.Pass]: Pass,
    [ActionType.SwapColors]: SwapColors
}
