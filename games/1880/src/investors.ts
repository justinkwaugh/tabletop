import { foreignInvestors, type InvestorMerger } from '@tabletop/18xx'
import { ForeignInvestors1880 } from './companies.js'
import { Map1880 } from './map.js'
import { BankPoolId1880 } from './names.js'
import type { HydratedState1880 } from './state.js'
import { MajorIds1880 } from './stock.js'
import { TileSet1880 } from './tiles.js'
import { investorsActive } from './track.js'
import { TrainDepot1880 } from './trains.js'
import { trainOnSale } from './trainRules.js'

export {
    ChooseInvestor,
    ConnectionPremium,
    LeaseTrain,
    MergeInvestor,
    ReplaceInvestorStation,
    ReturnLeasedTrain,
    isChooseInvestor,
    isJoinInvestor,
    isLeaseTrain,
    isMergeInvestor,
    isReplaceInvestorStation,
    isReturnLeasedTrain,
    ownerShareOfTreasury
} from '@tabletop/18xx'

/**
 * The foreign investors (§VII): chosen free after the auction, each leases the train on sale and
 * lays a tile until the first 4-train, always withholding, and merges once joined to the company
 * whose share it holds.
 */
export const Investors1880 = foreignInvestors<HydratedState1880>({
    investors: ForeignInvestors1880,
    get majorIds() {
        return MajorIds1880
    },
    map: Map1880,
    tileSet: TileSet1880,
    depot: TrainDepot1880,
    onSalePoolId: BankPoolId1880,
    active: (state) => investorsActive(state),
    trainOnSale: (state) => trainOnSale(state)
})

export const playerInvestor = Investors1880.playerInvestor
export const associatedCompany = Investors1880.associatedCompany
export const investorChoiceDone = Investors1880.investorChoiceDone
export const investorChooser = Investors1880.investorChooser
export const investorsInGame = Investors1880.investorsInGame
export const unchosenInvestors = Investors1880.unchosenInvestors
export const joinedNetworks = Investors1880.joinedNetworks
export const mergerReplaces = (state: HydratedState1880, merger: InvestorMerger) =>
    Investors1880.mergerReplaces(state, merger)
export const ownerDirectsMerger = (state: HydratedState1880, merger: InvestorMerger) =>
    Investors1880.ownerDirectsMerger(state, merger)
export const replacementStation = Investors1880.replacementStation
export const ChoosingInvestorsHandler = Investors1880.ChoosingInvestorsHandler
export const choosesInvestors = Investors1880.choosesInvestors
export const mergesInvestors = Investors1880.mergesInvestors
export const investorLeases = {
    leaseDue: Investors1880.leaseDue,
    returnDue: Investors1880.returnDue
}
export const InvestorActions1880 = Investors1880.actions
