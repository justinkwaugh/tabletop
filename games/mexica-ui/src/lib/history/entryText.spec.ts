import { describe, expect, it } from 'vitest'
import { Axis, cellAt } from '@tabletop/mexica'
import { plain, turnEnding, turnSegments, withdrawnText } from './entryText.js'
import type { Step, TurnEntry } from './historyEntries.js'

describe('the Emperor withdrawing districts', () => {
    it('names one district and says it can no longer be founded', () => {
        expect(withdrawnText([4])).toBe(
            'The Emperor withdrew a 4-space district, which can no longer be founded'
        )
    })

    it('counts districts of one size rather than listing their sizes', () => {
        expect(withdrawnText([4, 4])).toBe(
            'The Emperor withdrew two 4-space districts, which can no longer be founded'
        )
    })

    it('counts mixed sizes first, then lists them smallest first', () => {
        expect(withdrawnText([8, 4])).toBe(
            'The Emperor withdrew two districts, of 4 and 8 spaces, which can no longer be founded'
        )
        expect(withdrawnText([8, 4, 3, 4])).toBe(
            'The Emperor withdrew four districts, of 3, 4, 4 and 8 spaces, which can no longer be founded'
        )
    })

    it('says "an" before an 8-space district', () => {
        expect(withdrawnText([8])).toBe(
            'The Emperor withdrew an 8-space district, which can no longer be founded'
        )
    })
})

describe('a turn in words', () => {
    // "F2" as a cell: column letter, then row number.
    const cell = (name: string) => cellAt(name.charCodeAt(0) - 65, Number(name.slice(1)) - 1) ?? 0
    const turn = (steps: Step[]): TurnEntry => ({
        id: 'turn',
        kind: 'turn',
        firstIndex: 0,
        lastIndex: steps.length,
        playerId: 'p1',
        steps,
        ended: true
    })
    const words = (entry: TurnEntry) => plain(turnSegments(entry), (playerId) => `@${playerId}`)

    const canal = (...at: string[]): Step => ({ kind: 'canal', cells: at.map(cell) })
    const bridge = (at: string): Step => ({ kind: 'bridge', cell: cell(at), axis: Axis.EastWest })
    const temple = (at: string, level: 1 | 2 | 3): Step => ({
        kind: 'temple',
        cell: cell(at),
        level
    })

    it('says whether a canal is single or double, not where it is', () => {
        expect(words(turn([canal('F1', 'F2')]))).toBe(' dug a double canal')
        expect(words(turn([canal('F1')]))).toBe(' dug a single canal')
    })

    it('reads actions of one kind one after another as one, counting each kind', () => {
        expect(
            words(turn([canal('F1', 'F2'), canal('H1'), canal('J3', 'J4'), { kind: 'token' }]))
        ).toBe(' dug two double and a single canal, then took an action token')
        expect(words(turn([canal('F1'), canal('H1', 'I1')]))).toBe(
            ' dug a single and a double canal'
        )
        expect(words(turn([canal('F1'), canal('H1', 'I1'), canal('J3', 'J4')]))).toBe(
            ' dug a single and two double canals'
        )
        expect(words(turn([canal('F1'), canal('H1')]))).toBe(' dug two single canals')
    })

    it('keeps actions of one kind apart when another comes between them', () => {
        expect(words(turn([bridge('B2'), { kind: 'token' }, bridge('C3')]))).toBe(
            ' built a bridge, took an action token, then built a bridge'
        )
        expect(words(turn([bridge('B2'), bridge('C3')]))).toBe(' built two bridges')
    })

    it('names the level once when the temples share it', () => {
        expect(words(turn([temple('D3', 2), temple('E4', 2)]))).toBe(' built two level 2 temples')
        expect(words(turn([temple('D3', 3), temple('E4', 2), temple('F5', 2)]))).toBe(
            ' built two level 2 and a level 3 temple'
        )
    })

    it('gives a move its cost and a founding its points, without the space', () => {
        expect(words(turn([{ kind: 'move', to: cell('C3'), cost: 3, teleport: false }]))).toBe(
            ' moved for 3 action points'
        )
        expect(words(turn([{ kind: 'move', to: cell('C3'), cost: 1, teleport: false }]))).toBe(
            ' moved for 1 action point'
        )
        expect(words(turn([{ kind: 'move', to: cell('C3'), cost: 5, teleport: true }]))).toBe(
            ' teleported for 5 action points'
        )
        expect(
            words(
                turn([
                    {
                        kind: 'found',
                        tokenId: 0,
                        cell: cell('C3'),
                        points: 6,
                        visitors: [{ playerId: 'p2', points: 2 }]
                    }
                ])
            )
        ).toMatch(/^ founded a \d+-space district \(\+6, @p2 \+2\)$/)
    })

    it('keeps to the last actions that fit where there is little room', () => {
        const long = turn([
            canal('F1', 'F2'),
            { kind: 'token' },
            bridge('G2'),
            { kind: 'move', to: cell('F2'), cost: 3, teleport: false }
        ])
        const ending = (letters: number) =>
            plain(
                turnEnding(long, letters, (playerId) => `@${playerId}`),
                (playerId) => `@${playerId}`
            )
        expect(ending(200)).toBe(words(long))
        expect(ending(50)).toBe(' … built a bridge, then moved for 3 action points')
        expect(ending(5)).toBe(' … moved for 3 action points')
    })
})
