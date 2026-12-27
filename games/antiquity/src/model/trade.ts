import { BuildingType } from '../components/buildings.js'
import {
    Good,
    addGoods,
    countGoods,
    holdsGoods,
    removeGoods,
    totalGoods,
    type GoodCounts
} from '../components/goods.js'
import { MARKET_RATE } from '../components/setup.js'
import { assertExists } from '@tabletop/common'
import { manProblem } from './building.js'
import type { Building } from './estate.js'
import type { HydratedAntiquityGameState, TradeOffer } from './gameState.js'
import type { HydratedAntiquityPlayerState } from './playerState.js'

export function hasMarket(player: HydratedAntiquityPlayerState): boolean {
    return player.cities.works(BuildingType.Market)
}

export function bankProblem(
    player: HydratedAntiquityPlayerState,
    give: readonly Good[]
): string | undefined {
    if (!hasMarket(player)) return 'You need a man at the Market'
    if (give.length !== MARKET_RATE) return `The Market takes ${MARKET_RATE} goods for one`
    return holdsGoods(player.cities.goods, countGoods(give))
        ? undefined
        : 'You do not have those goods'
}

export type OfferTerms = { toId: string; give: GoodCounts; take: GoodCounts }

function isWholeAmount(goods: GoodCounts): boolean {
    return Object.values(goods).every((count) => Number.isInteger(count) && count >= 0)
}

// One built this round is still behind the screen.
export function showsMarket({ estate }: HydratedAntiquityPlayerState): boolean {
    return estate.ofType(BuildingType.Market).some((market) => estate.isSound(market))
}

export function partnerProblem(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState,
    toId: string
): string | undefined {
    const other = state.players.find(({ playerId }) => playerId === toId)
    if (!other || other.isEliminated || toId === player.playerId) {
        return 'Choose another player to trade with'
    }
    if (!hasMarket(player) && !showsMarket(other)) return 'One of you needs a Market'
    return state.offers.some(({ fromId, toId: to }) => fromId === player.playerId && to === toId)
        ? 'They have not answered your last offer yet'
        : undefined
}

export function offerProblem(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState,
    { toId, give, take }: OfferTerms
): string | undefined {
    const problem = partnerProblem(state, player, toId)
    if (problem) return problem
    if (!isWholeAmount(give) || !isWholeAmount(take)) return 'Goods are traded whole'
    if (totalGoods(give) + totalGoods(take) === 0) return 'Choose what to trade'
    return holdsGoods(player.cities.goods, give) ? undefined : 'You do not have those goods'
}

export function marketToMan(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState,
    offer: TradeOffer
): Building | undefined {
    if (offer.market || hasMarket(player)) return undefined
    return player.cities
        .ofType(BuildingType.Market)
        .find((market) => manProblem(state, player, market) === undefined)
}

export function acceptProblem(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState,
    offer: TradeOffer | undefined
): string | undefined {
    if (offer?.toId !== player.playerId) return 'There is no such offer to you'
    if (!offer.market && !hasMarket(player) && !marketToMan(state, player, offer)) {
        return 'You need a man at your Market'
    }
    return holdsGoods(player.cities.goods, offer.take) ? undefined : 'You do not have those goods'
}

export function findOffer(state: HydratedAntiquityGameState, offerId: string): TradeOffer {
    const offer = state.offers.find(({ id }) => id === offerId)
    assertExists(offer, 'That offer is no longer open')
    return offer
}

export function closeOffer(state: HydratedAntiquityGameState, offer: TradeOffer) {
    state.offers = state.offers.filter(({ id }) => id !== offer.id)
}

export function returnOffer(state: HydratedAntiquityGameState, offer: TradeOffer) {
    closeOffer(state, offer)
    addGoods(state.getPlayerState(offer.fromId).startPlan().estate.goods, offer.give)
}

export function settleOffer(state: HydratedAntiquityGameState, offer: TradeOffer) {
    closeOffer(state, offer)
    const from = state.getPlayerState(offer.fromId).startPlan()
    const to = state.getPlayerState(offer.toId).startPlan()
    const host = offer.market ? from : to
    host.hostedTrade = true
    addGoods(from.estate.goods, offer.take)
    removeGoods(to.estate.goods, offer.take)
    addGoods(to.estate.goods, offer.give)
}
