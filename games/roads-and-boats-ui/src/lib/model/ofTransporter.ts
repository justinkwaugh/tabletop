import type { GameAction } from '@tabletop/common'
import {
    isBoard,
    isDropGoods,
    isFly,
    isLandPlane,
    isMove,
    isMoveGoods,
    isTakeTrain,
    isUnload,
    type DropGoods,
    type Fly,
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
