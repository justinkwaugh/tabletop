import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType, HouseColor, TOWN } from '@tabletop/streetcar-suburb'
import { historyEntries } from './historyEntries.js'
import { recentTurn } from './lastTurn.js'

const edge = (name: string) => TOWN.edgeNamed(name)
const cell = (name: string) => TOWN.cellNamed(name)

let count = 0
function line(playerId: string, name: string): GameAction {
    count += 1
    return {
        id: `a${count}`,
        gameId: 'g',
        source: ActionSource.User,
        playerId,
        type: ActionType.DrawLine,
        edge: edge(name)
    } as GameAction
}
function house(playerId: string, name: string, houseId: number): GameAction {
    count += 1
    return {
        id: `a${count}`,
        gameId: 'g',
        source: ActionSource.User,
        playerId,
        type: ActionType.RemoveHouse,
        cell: cell(name),
        metadata: { houseId, built: [] }
    } as GameAction
}

describe('history entries', () => {
    it('gathers a turn of lines and a house into one entry', () => {
        const actions = [
            line('alice', 'D4E'),
            line('alice', 'D4NE'),
            line('bob', 'A1E'),
            house('bob', 'C3', 14),
            line('bob', 'A1NE')
        ]
        const entries = historyEntries(actions)
        expect(entries.map((entry) => entry.kind === 'turn' && entry.playerId)).toEqual([
            'alice',
            'bob'
        ])
        const [, bob] = entries
        expect(bob.kind === 'turn' && bob.steps).toEqual([
            { kind: 'line', edge: edge('A1E') },
            { kind: 'house', cell: cell('C3'), color: HouseColor.Yellow, built: [] },
            { kind: 'line', edge: edge('A1NE') }
        ])
        expect([bob.firstIndex, bob.lastIndex]).toEqual([2, 4])
    })

    it('starts with whatever part of a turn the list begins with', () => {
        const entries = historyEntries([house('bob', 'C3', 40), line('alice', 'D4E')])
        expect(entries.map((entry) => entry.kind === 'turn' && entry.steps.length)).toEqual([1, 1])
    })
})

describe('the turn shown as just played', () => {
    const actions = [line('alice', 'D4E'), line('alice', 'D4NE'), line('bob', 'A1E')]

    it('is the last turn while nobody is partway through their own', () => {
        expect(recentTurn(actions, 'alice')).toEqual({
            playerId: 'bob',
            edges: [edge('A1E')],
            cell: undefined
        })
    })

    it("is the turn before while its player's answer is under way", () => {
        expect(recentTurn(actions, 'bob').playerId).toBe('alice')
        expect(recentTurn([], 'alice')).toEqual({ edges: [] })
    })
})
