import type { GameAction } from '@tabletop/common'
import {
    ProducerKind,
    isAcceptOffer,
    isBuild,
    isBuildCity,
    isBuildInn,
    isBuildProducer,
    isCleanLand,
    isClearGraves,
    isDeclineOffer,
    isEndFieldTurn,
    isFinishCities,
    isManBuilding,
    isOfferTrade,
    isOrderHarvest,
    isPlaceFirstCity,
    isPlaceGraves,
    isPlacePollution,
    isRazeCathedral,
    isRearrange,
    isRecallMan,
    isSkipExploring,
    isStoreGoods,
    isTradeWithBank,
    isWithdrawOffer
} from '@tabletop/antiquity'
import { BUILDING_WORDS } from './buildingWords.js'
import { GOOD_NAMES, counted, producerName } from './goodWords.js'

export function actionWords(action: GameAction): string | undefined {
    if (isBuild(action)) {
        const { building, house } = action.order
        const { short } = BUILDING_WORDS[building]
        return house === undefined ? `Built ${short}` : `Built house ${house}`
    }
    if (isManBuilding(action)) return 'Sent a man to work'
    if (isRecallMan(action)) return 'Took a man back'
    if (isClearGraves(action)) return `Cleared ${counted(action.squares.length, 'grave')}`
    if (isRazeCathedral(action)) return 'Razed the cathedral'
    if (isRearrange(action)) return 'Rearranged the cities'
    if (isTradeWithBank(action)) return `Traded for ${GOOD_NAMES[action.take].toLowerCase()}`
    if (isOfferTrade(action)) return 'Offered a trade'
    if (isWithdrawOffer(action)) return 'Withdrew an offer'
    if (isAcceptOffer(action)) return 'Accepted an offer'
    if (isDeclineOffer(action)) return 'Declined an offer'
    if (isFinishCities(action)) return 'Finished building'
    if (isBuildProducer(action)) {
        const name = producerName(action.good)
        return action.kind === ProducerKind.Farm && action.metadata?.freeSeed
            ? `Built ${name}, without seed`
            : `Built ${name}`
    }
    if (isBuildInn(action)) return 'Built an inn'
    if (isBuildCity(action)) return 'Founded a city'
    if (isCleanLand(action)) return 'Cleaned the land'
    if (isEndFieldTurn(action)) return 'Ended the turn'
    if (isPlaceFirstCity(action)) return 'Founded the first city'
    if (isStoreGoods(action)) return 'Stored goods'
    if (isPlaceGraves(action)) return `Dug ${counted(action.squares.length, 'grave')}`
    if (isPlacePollution(action)) {
        return `Polluted ${counted(action.hexes.length, 'hex', 'hexes')}`
    }
    if (isOrderHarvest(action)) return 'Set the order of a harvest'
    if (isSkipExploring(action)) return 'Explored nothing'
    return undefined
}
