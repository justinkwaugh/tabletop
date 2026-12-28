import { assertExists } from '@tabletop/common'
import { mergeGoods, totalIn, type Goods } from '../components/goods.js'
import { buildersAt } from './access.js'
import type { HydratedRoadsAndBoatsGameState, TradeOffer } from './gameState.js'
import type { Land } from './land.js'
import { pay, paidGoods, asIngredients, sourcesAt, suggestPayment } from './payment.js'
import { holds } from './stacks.js'

type State = HydratedRoadsAndBoatsGameState

export type Bargain = {
    readonly fromId: string
    readonly toId: string
    readonly give: Goods
    readonly take: Goods
}

export function goodsToTrade(state: State, playerId: string, land: Land = state.land()): Goods {
    const { home } = state.getPlayerState(playerId)
    if (home === undefined) return []
    return mergeGoods(
        ...sourcesAt(state, playerId, home, land, buildersAt).map(({ goods }) => goods)
    )
}

// A player trades with a transporter at home (&Cetera, Trade).
export function canTrade(state: State, playerId: string, land: Land = state.land()): boolean {
    const { home } = state.getPlayerState(playerId)
    return home !== undefined && buildersAt(state, playerId, home, land).length > 0
}

export function traders(state: State): string[] {
    const land = state.land()
    const ready = state
        .inOrder()
        .map(({ playerId }) => playerId)
        .filter((playerId) => canTrade(state, playerId, land))
    const anyGoods = ready.some((playerId) => totalIn(goodsToTrade(state, playerId, land)) > 0)
    return ready.length > 1 && anyGoods ? ready : []
}

export function bargainProblem(
    state: State,
    { fromId, toId, give, take }: Bargain
): string | undefined {
    if (fromId === toId) return 'Choose another player'
    if (totalIn(give) + totalIn(take) === 0) return 'Choose the goods'
    const land = state.land()
    if (!canTrade(state, fromId, land) || !canTrade(state, toId, land)) {
        return 'Both need a transporter at home'
    }
    if (!holds(goodsToTrade(state, fromId, land), give)) return 'Those goods are not at your home'
    return holds(goodsToTrade(state, toId, land), take)
        ? undefined
        : 'Those goods are not at their home'
}

export function findOffer(state: State, offerId: string): TradeOffer {
    const offer = state.offers.find(({ id }) => id === offerId)
    assertExists(offer, 'That offer is no longer open')
    return offer
}

export function closeOffer(state: State, offerId: string) {
    state.offers = state.offers.filter(({ id }) => id !== offerId)
}

// An offer lapses once its player is done, or when the goods are gone.
export function lapseOffers(state: State) {
    const { trading } = state
    assertExists(trading, 'The trading has begun')
    state.offers = state.offers.filter(
        (offer) => trading.includes(offer.fromId) && bargainProblem(state, offer) === undefined
    )
}

export function strikeBargain(state: State, { fromId, toId, give, take }: Bargain) {
    const given = handOver(state, fromId, give)
    const taken = handOver(state, toId, take)
    receive(state, toId, given)
    receive(state, fromId, taken)
}

function handOver(state: State, playerId: string, goods: Goods): Goods {
    if (goods.length === 0) return []
    const { home } = state.getPlayerState(playerId)
    assertExists(home, 'A trader has a home')
    const payment = suggestPayment(
        sourcesAt(state, playerId, home, state.land(), buildersAt),
        asIngredients(goods)
    )
    assertExists(payment, 'The goods are at home')
    pay(state, payment)
    return paidGoods(payment)
}

function receive(state: State, playerId: string, goods: Goods) {
    const { home } = state.getPlayerState(playerId)
    assertExists(home, 'A trader has a home')
    state.drop(home, goods)
}
