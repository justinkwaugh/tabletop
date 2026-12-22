import type { AxialCoordinates, GameAction } from '@tabletop/common'
import {
    isCapture,
    isPlaceMarble,
    type Capture,
    type MarbleColor,
    type PlaceMarble
} from '@tabletop/zertz'

export type Taken = { coords: AxialCoordinates; color: MarbleColor; seed?: number }

export type LastTurn = {
    // The ring a marble was placed on, or a capture's way: the ring the jumper left, then each
    // ring it landed on.
    path: AxialCoordinates[]
    // Each marble taken, where it stood: jumped over, or claimed with the rings cut off.
    taken: Taken[]
    // The rings taken off the board: the one removed after a placing, and any cut off with it.
    ringsTaken: AxialCoordinates[]
}

// The latest placing, or the latest capture with the jumps that led up to it in the same turn.
export function lastTurnOf(actions: readonly GameAction[]): LastTurn | undefined {
    const moves = actions.filter(
        (action): action is Capture | PlaceMarble => isCapture(action) || isPlaceMarble(action)
    )
    const last = moves.at(-1)
    if (isPlaceMarble(last)) {
        const claimed = [
            ...(last.metadata?.claimedOnPlacing ?? []),
            ...(last.metadata?.claimedOnRemoving ?? [])
        ]
        return {
            path: [last.coords],
            taken: claimed.flatMap(({ coords, marble, marbleSeed }) =>
                marble === undefined ? [] : [{ coords, color: marble, seed: marbleSeed }]
            ),
            ringsTaken: [
                ...(last.remove ? [last.remove] : []),
                ...claimed.map((ring) => ring.coords)
            ]
        }
    }
    if (!isCapture(last)) return undefined
    const jumps = [last]
    for (let index = moves.length - 2; index >= 0; index--) {
        const jump = moves[index]
        if (!isCapture(jump) || jump.playerId !== last.playerId || !jump.metadata?.continues) break
        jumps.unshift(jump)
    }
    return {
        path: [jumps[0].from, ...jumps.map((jump) => jump.to)],
        taken: jumps.flatMap(({ metadata }) =>
            metadata
                ? [{ coords: metadata.over, color: metadata.captured, seed: metadata.capturedSeed }]
                : []
        ),
        ringsTaken: []
    }
}
