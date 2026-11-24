import { ActionType } from './actions.js'
import { BuildTrack } from '../actions/buildTrack.js'
import { PassBid } from '../actions/passBid.js'
import { PlaceBid } from '../actions/placeBid.js'

export const PrairieApiActions = {
    [ActionType.PlaceBid]: PlaceBid,
    [ActionType.PassBid]: PassBid,
    [ActionType.BuildTrack]: BuildTrack
}
