import { sameCoordinates, type AxialCoordinates, type GameAction } from '@tabletop/common'
import { isCapture, isPass, isPlacePiece, isStack } from '@tabletop/tzaar'

// A space a stack left, which stands empty, or one a stack reached or a piece was placed on.
export type TurnSpot = { coords: AxialCoordinates; kind: 'left' | 'landed' }

export type LastTurn = { spots: TurnSpot[] }

type TurnAction = GameAction & { playerId: string }

function isTurnAction(action: GameAction): action is TurnAction {
    return isCapture(action) || isStack(action) || isPass(action) || isPlacePiece(action)
}

// The latest player's run of moves: a turn's capture and the move after it, or a placing. A space
// marks each once, as it ends the turn: one a stack reached and then left again is left.
export function lastTurnOf(actions: readonly GameAction[]): LastTurn | undefined {
    const moves = actions.filter(isTurnAction)
    const last = moves.at(-1)
    if (last === undefined) return undefined
    const firstOfRun = moves.findLastIndex((action) => action.playerId !== last.playerId) + 1
    const spots: TurnSpot[] = []
    const mark = (coords: AxialCoordinates, kind: TurnSpot['kind']) => {
        const spot = spots.find((spot) => sameCoordinates(spot.coords, coords))
        if (spot) spot.kind = kind
        else spots.push({ coords, kind })
    }
    for (const action of moves.slice(Math.max(firstOfRun, moves.length - 2))) {
        if (isCapture(action) || isStack(action)) {
            mark(action.from, 'left')
            mark(action.to, 'landed')
        } else if (isPlacePiece(action)) {
            mark(action.coords, 'landed')
        }
    }
    return { spots }
}
