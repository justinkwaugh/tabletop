import { Capitalize } from '../actions/capitalize.js'
import { Develop } from '../actions/develop.js'
import { PassBid } from '../actions/passBid.js'
import { PlaceBid } from '../actions/placeBid.js'
import { ActionType } from './actions.js'

export const WabashApiActions = {
    [ActionType.PlaceBid]: PlaceBid,
    [ActionType.PassBid]: PassBid,
    [ActionType.Capitalize]: Capitalize,
    [ActionType.Develop]: Develop
}
