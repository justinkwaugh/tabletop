import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { PyramidColor } from '@tabletop/homeworlds'
import type { ActionDetail, ActionEntry, HistoryEntry } from '$lib/history/historyEntries.js'
import { lastTurnOf } from './lastTurn.js'

let counter = 0
function step(playerId: string, detail: ActionDetail, turnEnded = false): ActionEntry {
    counter += 1
    return {
        id: `a${counter}`,
        firstIndex: counter,
        lastIndex: counter,
        playerId,
        turnEnded,
        ...detail
    }
}

const star = (piece: number) => ({ kind: 'star' as const, piece })
const home = (playerId: string) => ({ kind: 'homeworld' as const, playerId })

function move(from: number, to: number, ship: number, abandoned = false): ActionDetail {
    return { kind: 'move', ship, from: star(from), to: star(to), abandoned }
}

describe('lastTurnOf', () => {
    it('marks only the latest turn, in the colour of each power used', () => {
        const turn = lastTurnOf([
            step('a', { kind: 'build', piece: 5, at: home('a') }, true),
            step('b', { kind: 'build', piece: 6, at: home('b') }),
            step('b', { kind: 'capture', ship: 7, fromOwnerId: 'a', at: home('b') }),
            step('b', { kind: 'trade', ship: 8, piece: 9, at: home('b') }, true)
        ])
        expect([...turn.ships]).toEqual([
            [6, PyramidColor.Green],
            [7, PyramidColor.Red],
            [9, PyramidColor.Blue]
        ])
        expect(turn.routes).toEqual([])
    })

    it('marks each lane a ship travelled', () => {
        const turn = lastTurnOf([
            step('a', { kind: 'build', piece: 5, at: home('a') }, true),
            step('b', { kind: 'sacrifice', ship: 30, at: home('b'), abandoned: false }),
            step('b', move(40, 41, 10)),
            step(
                'b',
                { kind: 'discover', ship: 10, from: star(41), star: 42, abandoned: false },
                true
            )
        ])
        expect([...turn.ships]).toEqual([[10, PyramidColor.Yellow]])
        expect(turn.routes).toEqual([
            { from: 'star-40', to: 'star-41' },
            { from: 'star-41', to: 'star-42' }
        ])
    })

    it('keeps the last finished turn while the next is played, but not on a ship since acted on', () => {
        const turn = lastTurnOf([
            step('a', move(40, 41, 10)),
            step('a', { kind: 'build', piece: 5, at: home('a') }, true),
            step('b', { kind: 'capture', ship: 10, fromOwnerId: 'a', at: star(41) })
        ])
        expect([...turn.ships]).toEqual([[5, PyramidColor.Green]])
        expect(turn.routes).toEqual([{ from: 'star-40', to: 'star-41' }])
        expect(lastTurnOf([step('a', move(40, 41, 10))]).ships.size).toBe(0)
    })

    it('forgets lanes and ripples at a system the next turn has removed since', () => {
        const turn = lastTurnOf([
            step('a', move(40, 41, 10)),
            step(
                'a',
                {
                    kind: 'catastrophe',
                    at: star(42),
                    color: PyramidColor.Red,
                    stars: [],
                    ships: [{ piece: 20, ownerId: 'b' }],
                    emptied: false,
                    removed: false
                },
                true
            ),
            step('b', move(41, 43, 11, true)),
            step('b', {
                kind: 'catastrophe',
                at: star(42),
                color: PyramidColor.Red,
                stars: [42],
                ships: [{ piece: 21, ownerId: 'a' }],
                emptied: false,
                removed: true
            }),
            step('b', { kind: 'discover', ship: 11, from: star(43), star: 41, abandoned: true })
        ])
        expect(turn.routes).toEqual([])
        expect([...turn.blasts]).toEqual([])
        expect([...turn.ships]).toEqual([[10, PyramidColor.Yellow]])
    })

    it('draws no lane to or from a system the turn left empty', () => {
        const turn = lastTurnOf([
            step('b', { kind: 'sacrifice', ship: 30, at: star(40), abandoned: false }),
            step('b', move(40, 41, 10)),
            step('b', move(41, 42, 11, true), true)
        ])
        expect(turn.routes).toEqual([])
        expect([...turn.ships.keys()]).toEqual([10, 11])
    })

    it('marks a traded ship as the piece it became', () => {
        const turn = lastTurnOf([
            step('b', { kind: 'sacrifice', ship: 30, at: star(40), abandoned: false }),
            step('b', move(40, 41, 10)),
            step('b', { kind: 'trade', ship: 10, piece: 12, at: star(41) }, true)
        ])
        expect([...turn.ships]).toEqual([[12, PyramidColor.Blue]])
        expect(turn.routes).toEqual([{ from: 'star-40', to: 'star-41' }])
    })

    it('rings a system a catastrophe left standing, and forgets what it destroyed', () => {
        const turn = lastTurnOf([
            step('b', move(40, 41, 10)),
            step('b', {
                kind: 'catastrophe',
                at: star(41),
                color: PyramidColor.Yellow,
                stars: [],
                ships: [{ piece: 10, ownerId: 'b' }],
                emptied: false,
                removed: false
            }),
            step(
                'b',
                {
                    kind: 'catastrophe',
                    at: home('a'),
                    color: PyramidColor.Red,
                    stars: [],
                    ships: [{ piece: 20, ownerId: 'a' }],
                    emptied: false,
                    removed: false
                },
                true
            )
        ])
        expect([...turn.ships]).toEqual([])
        expect([...turn.blasts]).toEqual([
            ['star-41', PyramidColor.Yellow],
            ['home-a', PyramidColor.Red]
        ])
        expect(turn.routes).toEqual([{ from: 'star-40', to: 'star-41' }])
    })

    it('marks nothing where a catastrophe removed the system', () => {
        const turn = lastTurnOf([
            step('b', move(40, 41, 10)),
            step(
                'b',
                {
                    kind: 'catastrophe',
                    at: star(41),
                    color: PyramidColor.Yellow,
                    stars: [41],
                    ships: [{ piece: 10, ownerId: 'b' }],
                    emptied: false,
                    removed: true
                },
                true
            )
        ])
        expect([...turn.blasts]).toEqual([])
        expect(turn.routes).toEqual([])
    })

    it('marks nothing for a pass, and keeps the last turn when the game is called', () => {
        const entries: HistoryEntry[] = [
            step('a', { kind: 'build', piece: 5, at: home('a') }, true)
        ]
        expect([
            ...lastTurnOf([
                ...entries,
                step('b', { kind: 'endTurn', passed: true, unused: 0 }, true)
            ]).ships
        ]).toEqual([])
        const call: HistoryEntry = {
            kind: 'call',
            id: 'c',
            firstIndex: 99,
            lastIndex: 99,
            action: { id: 'c', gameId: 'g', type: 'call', source: ActionSource.System }
        }
        expect([...lastTurnOf([...entries, call]).ships]).toEqual([[5, PyramidColor.Green]])
    })
})
