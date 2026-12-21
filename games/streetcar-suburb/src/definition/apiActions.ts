import { ActionType } from './actions.js'
import { DrawLine } from '../actions/drawLine.js'
import { RemoveHouse } from '../actions/removeHouse.js'

export const StreetcarApiActions = {
    [ActionType.DrawLine]: DrawLine,
    [ActionType.RemoveHouse]: RemoveHouse
}
