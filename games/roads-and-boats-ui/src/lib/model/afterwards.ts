import type { GameAction } from '@tabletop/common'
import {
    isBoard,
    isFly,
    isMove,
    isMoveGoods,
    isOfferExchange,
    isTakeTrain,
    isUnload,
    tileOf,
    type HydratedRoadsAndBoatsGameState,
    type PlaceId,
    type TileId
} from '@tabletop/roads-and-boats'

export type Afterwards = { tile?: TileId; hand?: string; shore?: PlaceId }

// A press on the map brought it there.
export function isArrival(action: GameAction): boolean {
    return isMove(action) || isFly(action) || isTakeTrain(action) || isUnload(action)
}

function handAfter(action: GameAction): string | undefined {
    if (isBoard(action)) return action.carrierId
    if (isMove(action) || isFly(action) || isTakeTrain(action)) return action.transporterId
    if (isUnload(action) || isMoveGoods(action)) return action.transporterId
    return isOfferExchange(action) ? action.transporterId : undefined
}

export function followUp(
    action: GameAction,
    { transporters }: HydratedRoadsAndBoatsGameState
): Afterwards | undefined {
    const hand = handAfter(action)
    const inHand = transporters.find(({ id }) => id === hand)
    return inHand && { tile: tileOf(inHand.place), hand: inHand.id }
}
