import { sameCoordinates, type AxialCoordinates, type GameAction } from '@tabletop/common'
import { isCapture, isPass, isPlacePiece, isStack } from '@tabletop/tzaar'

// A space a stack left, which stands empty, or one a stack reached or a piece was placed on.
export type TurnSpot = { coords: AxialCoordinates; kind: 'left' | 'landed' }

export type LastTurn = { spots: TurnSpot[] }

// Rules D and E: a turn is a placing, or a capture and then a second capture, stack or pass,
// except White's opening capture and a capture left without a second move, which are turns alone.
function turnsOf(actions: readonly GameAction[], placings: boolean): GameAction[][] {
    const turns: GameAction[][] = []
    let awaitingSecond = false
    for (const action of actions) {
        if (isPlacePiece(action)) {
            if (placings) turns.push([action])
            awaitingSecond = false
        } else if (awaitingSecond && (isCapture(action) || isStack(action) || isPass(action))) {
            turns[turns.length - 1].push(action)
            awaitingSecond = false
        } else if (isCapture(action)) {
            turns.push([action])
            awaitingSecond = !action.metadata?.opening && !action.metadata?.noSecondMove
        }
    }
    return turns
}

// The latest turn, each space marked once, as the turn leaves it: one a stack reached and then
// left again is left. `placings` is off where one player sets the whole board, as its pieces are
// setup, not turns.
export function lastTurnOf(
    actions: readonly GameAction[],
    placings: boolean
): LastTurn | undefined {
    const turn = turnsOf(actions, placings).at(-1)
    if (turn === undefined) return undefined
    const spots: TurnSpot[] = []
    const mark = (coords: AxialCoordinates, kind: TurnSpot['kind']) => {
        const spot = spots.find((spot) => sameCoordinates(spot.coords, coords))
        if (spot) spot.kind = kind
        else spots.push({ coords, kind })
    }
    for (const action of turn) {
        if (isCapture(action) || isStack(action)) {
            mark(action.from, 'left')
            mark(action.to, 'landed')
        } else if (isPlacePiece(action)) {
            mark(action.coords, 'landed')
        }
    }
    return { spots }
}
