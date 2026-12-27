import { sameCoordinates, type AxialCoordinates, type GameAction } from '@tabletop/common'
import {
    isExtraMove,
    isMovePotential,
    isPushPiece,
    isRemoveRow,
    PieceKind,
    type Unit
} from '@tabletop/gipf-potentials'

// A push runs from its dot along the spots it moved, up to the last. A potential is lifted: a
// YINSH slides along the ground, the others hop.
export type TurnMove =
    | { kind: 'push'; path: AxialCoordinates[] }
    | { kind: 'slide' | 'hop'; from: AxialCoordinates; to: AxialCoordinates }

export type Taken = { coords: AxialCoordinates; units: Unit[] }

export type LastTurn = {
    playerId: string
    moves: TurnMove[]
    // Where units were taken since, each spot with what it lost.
    taken: Taken[]
}

// The latest push or potential's move, the extra move after it, and the rows taken after them by
// either player.
export function lastTurnOf(actions: readonly GameAction[]): LastTurn | undefined {
    const startIndex = actions.findLastIndex(
        (action) => isPushPiece(action) || isMovePotential(action)
    )
    const start = actions[startIndex]
    if (start?.playerId === undefined) return undefined
    const turn = actions.slice(startIndex)
    return {
        playerId: start.playerId,
        moves: turn.flatMap((action): TurnMove[] => {
            if (isMovePotential(action)) {
                const kind = action.metadata?.kind === PieceKind.Yinsh ? 'slide' : 'hop'
                return [{ kind, from: action.from, to: action.to }]
            }
            if (!isPushPiece(action) && !isExtraMove(action)) return []
            const shifted = action.metadata?.shifted ?? 0
            return [
                { kind: 'push', path: [action.dot, ...pushedLine(action.dot, action.to, shifted)] }
            ]
        }),
        taken: takenIn(turn)
    }
}

function takenIn(turn: readonly GameAction[]): Taken[] {
    const taken: Taken[] = []
    for (const action of turn) {
        if (!isRemoveRow(action)) continue
        for (const { coords, unit } of action.metadata?.removed ?? []) {
            const spot = taken.find((entry) => sameCoordinates(entry.coords, coords))
            if (spot) spot.units.push(unit)
            else taken.push({ coords, units: [unit] })
        }
    }
    return taken
}

function pushedLine(dot: AxialCoordinates, to: AxialCoordinates, shifted: number) {
    const step = { q: to.q - dot.q, r: to.r - dot.r }
    return Array.from({ length: shifted + 1 }, (_, index) => ({
        q: to.q + step.q * index,
        r: to.r + step.r * index
    }))
}
