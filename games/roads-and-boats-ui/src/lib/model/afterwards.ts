import type { GameAction } from '@tabletop/common'
import {
    isBoard,
    isLandPlane,
    isMove,
    isOfferExchange,
    isTakeTrain,
    isUnload,
    tileOf,
    type HydratedRoadsAndBoatsGameState,
    type PlaceId,
    type TileId
} from '@tabletop/roads-and-boats'
import { isOfTransporter } from './ofTransporter.js'

export type Afterwards = { tile?: TileId; hand?: string; shore?: PlaceId }

export function isArrival(action: GameAction): boolean {
    return isMove(action) || isLandPlane(action) || isTakeTrain(action) || isUnload(action)
}

function handAfter(action: GameAction): string | undefined {
    if (isBoard(action)) return action.carrierId
    const hasHand = isOfTransporter(action) || isOfferExchange(action)
    return hasHand ? action.transporterId : undefined
}

export function followUp(
    action: GameAction,
    { transporters }: HydratedRoadsAndBoatsGameState
): Afterwards | undefined {
    const hand = handAfter(action)
    const inHand = transporters.find(({ id }) => id === hand)
    return inHand && { tile: tileOf(inHand.place), hand: inHand.id }
}
