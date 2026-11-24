import { ActionType } from './actions.js'
import { BuildTrack } from '../actions/buildTrack.js'
import { BuildWesternBuild } from '../actions/buildWesternBuild.js'
import { ChooseGrowth } from '../actions/chooseGrowth.js'
import { DelegateBuild } from '../actions/delegateBuild.js'
import { DrawCard } from '../actions/drawCard.js'
import { OfferShare } from '../actions/offerShare.js'
import { PassBid } from '../actions/passBid.js'
import { PlaceBid } from '../actions/placeBid.js'
import { PlayCard } from '../actions/playCard.js'

export const PrairieApiActions = {
    [ActionType.PlaceBid]: PlaceBid,
    [ActionType.PassBid]: PassBid,
    [ActionType.BuildTrack]: BuildTrack,
    [ActionType.BuildWesternBuild]: BuildWesternBuild,
    [ActionType.PlayCard]: PlayCard,
    [ActionType.DrawCard]: DrawCard,
    [ActionType.ChooseGrowth]: ChooseGrowth,
    [ActionType.DelegateBuild]: DelegateBuild,
    [ActionType.OfferShare]: OfferShare
}
