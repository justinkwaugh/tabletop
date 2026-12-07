import { Capitalize } from '../actions/capitalize.js'
import { BuildTrack } from '../actions/buildTrack.js'
import { Develop } from '../actions/develop.js'
import { EndExpansion } from '../actions/endExpansion.js'
import { Expand } from '../actions/expand.js'
import { PassBid } from '../actions/passBid.js'
import { PlaceBid } from '../actions/placeBid.js'
import { ActionType } from './actions.js'

export const WabashApiActions = {
    [ActionType.PlaceBid]: PlaceBid,
    [ActionType.PassBid]: PassBid,
    [ActionType.Capitalize]: Capitalize,
    [ActionType.Develop]: Develop,
    [ActionType.Expand]: Expand,
    [ActionType.BuildTrack]: BuildTrack,
    [ActionType.EndExpansion]: EndExpansion
}
