import type { GameAction } from '@tabletop/common'
import {
    isBoard,
    isBreedDonkeys,
    isDropGoods,
    isFly,
    isLandPlane,
    isMakeTransporter,
    isMove,
    isMoveGoods,
    isTakeTrain,
    isUnload,
    nameOfNext,
    type DropGoods,
    type Fly,
    type HydratedRoadsAndBoatsGameState,
    type LandPlane,
    type Move,
    type MoveGoods,
    type TakeTrain,
    type Unload
} from '@tabletop/roads-and-boats'

type OfTransporter = Move | Fly | DropGoods | LandPlane | TakeTrain | Unload | MoveGoods

const KINDS = [isMove, isFly, isDropGoods, isLandPlane, isTakeTrain, isUnload, isMoveGoods]

export function isOfTransporter(action: GameAction): action is OfTransporter {
    return KINDS.some((isOne) => isOne(action))
}

export function moverOf(action: GameAction): string | undefined {
    return isOfTransporter(action) || isBoard(action) ? action.transporterId : undefined
}

// The one that an action brings, or would bring if it could be played.
export function newTransporterOf(
    action: GameAction,
    state: HydratedRoadsAndBoatsGameState
): string | undefined {
    if (isMakeTransporter(action)) {
        return nameOfNext(state, action.playerId, action.buildingId, action.nth)
    }
    if (isBreedDonkeys(action)) return nameOfNext(state, action.playerId, action.tile)
    return undefined
}

// Whether a transporter has any part in it: as the one that moves, carries, pays or is given up.
export function isAbout(action: GameAction, transporterId: string): boolean {
    const names = (value: unknown): boolean =>
        typeof value === 'object' && value !== null
            ? Object.values(value).some(names)
            : value === transporterId
    return names(action)
}
