import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType, type Capture, type Pass, type Stack } from '@tabletop/tzaar'
import { lastTurnOf } from './lastTurn.js'

let count = 0
const base = (playerId: string) => {
    count += 1
    return { id: `a${count}`, gameId: 'g', source: ActionSource.User, playerId }
}

const capture = (playerId: string, q: number, r = 0): Capture => ({
    ...base(playerId),
    type: ActionType.Capture,
    from: { q, r },
    to: { q: q + 1, r }
})

const stack = (playerId: string, q: number, r = 1): Stack => ({
    ...base(playerId),
    type: ActionType.Stack,
    from: { q, r },
    to: { q: q + 1, r }
})

const pass = (playerId: string): Pass => ({ ...base(playerId), type: ActionType.Pass })

const left = (q: number, r: number) => ({ coords: { q, r }, kind: 'left' })
const landed = (q: number, r: number) => ({ coords: { q, r }, kind: 'landed' })

describe('lastTurnOf', () => {
    it('marks where both moves of the latest turn left and landed', () => {
        const actions: GameAction[] = [capture('w', 0), capture('b', 1), stack('b', 3)]
        expect(lastTurnOf(actions)).toEqual({
            spots: [left(1, 0), landed(2, 0), left(3, 1), landed(4, 1)]
        })
    })

    it('marks a space the first move reached and the second left as left', () => {
        const actions: GameAction[] = [capture('w', 5), capture('b', 1), capture('b', 2)]
        expect(lastTurnOf(actions)).toEqual({ spots: [left(1, 0), left(2, 0), landed(3, 0)] })
    })

    it('gives the capture alone once the turn is passed on, or while it waits for its second move', () => {
        expect(lastTurnOf([capture('w', 0), capture('b', 1), pass('b')])?.spots).toEqual([
            left(1, 0),
            landed(2, 0)
        ])
        expect(
            lastTurnOf([capture('w', 0), capture('b', 1), stack('b', 3), capture('w', 6)])
        ).toEqual({ spots: [left(6, 0), landed(7, 0)] })
    })

    it('keeps to the last two moves of a player who moves again', () => {
        const actions: GameAction[] = [
            capture('w', 0),
            stack('w', 1),
            capture('w', 4),
            stack('w', 5)
        ]
        expect(lastTurnOf(actions)?.spots).toEqual([
            left(4, 0),
            landed(5, 0),
            left(5, 1),
            landed(6, 1)
        ])
    })
})
