import { ARTWORKS, GOODS, Good, addGood, totalIn } from '../components/goods.js'
import { Module } from '../components/modules.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'

type State = HydratedRoadsAndBoatsGameState

export const GOODS_PER_PLAYER = 5
export const BID_STEP = 5
export const SMALLEST_AUCTION = 3

const MODULE_GOODS: Partial<Record<Module, readonly Good[]>> = {
    [Module.Management]: [Good.Manager],
    [Module.Art]: [Good.Pearl, Good.Marble, ...ARTWORKS],
    [Module.Bombs]: [Good.Bomb]
}

export function goodsInPlay(state: Pick<State, 'modules'>): Good[] {
    const absent = Object.values(Module)
        .filter((module) => !state.modules.includes(module))
        .flatMap((module) => MODULE_GOODS[module] ?? [])
    return GOODS.filter((good) => !absent.includes(good))
}

function goodsAdded(state: State): number {
    return state.lots.reduce((sum, { goods }) => sum + totalIn(goods), 0)
}

export function isFillingLots(state: State): boolean {
    return goodsAdded(state) < state.players.length * GOODS_PER_PLAYER
}

export function isAuctionOver(state: State): boolean {
    return !isFillingLots(state) && state.lots.every(({ bidderId }) => bidderId !== undefined)
}

export function nextToFill(state: State): string {
    const { turnOrder } = state.turnManager
    return turnOrder[goodsAdded(state) % turnOrder.length]
}

// Clockwise from whoever bid last, the next without a standing bid (&Cetera, Jumpstart).
export function nextToBid(state: State, lastBidderId?: string): string | undefined {
    const { turnOrder } = state.turnManager
    const from = lastBidderId === undefined ? 0 : turnOrder.indexOf(lastBidderId) + 1
    return [...turnOrder.slice(from), ...turnOrder.slice(0, from)].find(
        (playerId) => !state.lots.some(({ bidderId }) => bidderId === playerId)
    )
}

export function addToLot(state: State, lotId: string, good: Good) {
    const lot = state.lot(lotId)
    lot.goods = addGood(lot.goods, good)
}

export function lowestBid(state: State, lotId: string): number {
    const { price, bidderId } = state.lot(lotId)
    return bidderId === undefined ? price : price + BID_STEP
}

export function bidProblem(state: State, lotId: string, price: number): string | undefined {
    if (price % BID_STEP !== 0) return 'Bids go up in steps of five'
    return price < lowestBid(state, lotId) ? 'That bid is too low' : undefined
}

export function bidOn(state: State, lotId: string, playerId: string, price: number) {
    const lot = state.lot(lotId)
    lot.price = price
    lot.bidderId = playerId
}

export function settleAuction(state: State) {
    for (const { bidderId, price } of state.lots) {
        if (bidderId !== undefined) state.getPlayerState(bidderId).debt = price
    }
}
