import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import {
    ActionType,
    cellAt,
    type ChooseStart,
    type EndTurn,
    type MovePilli,
    type RemoveTokens,
    type ScorePeriod,
    type TakeToken
} from '@tabletop/mexica'
import { historyEntries, latestEntry } from './historyEntries.js'

let counter = 0
const base = () => {
    counter += 1
    return { id: `a${counter}`, gameId: 'g', source: ActionSource.User, playerId: 'p1' }
}
const move = (column: number, cost: number, teleport = false): MovePilli => ({
    ...base(),
    type: ActionType.MovePilli,
    to: cellAt(column, 0) ?? 0,
    metadata: { tokensSpent: 0, cost, teleport, path: [0, 1] }
})
const token = (): TakeToken => ({ ...base(), type: ActionType.TakeToken })

const steps = (actions: GameAction[]) => {
    const [entry] = historyEntries(actions)
    return entry?.kind === 'turn' ? entry.steps : []
}

describe('a turn in history', () => {
    it('makes moves one after another one move, to where the last ended, at their whole cost', () => {
        expect(steps([move(1, 1), move(2, 2), move(3, 1)])).toEqual([
            { kind: 'move', to: cellAt(3, 0), cost: 4, teleport: false }
        ])
    })

    it('calls the move a teleport only if every leg was one', () => {
        expect(steps([move(1, 5, true), move(2, 5, true)])).toEqual([
            { kind: 'move', to: cellAt(2, 0), cost: 10, teleport: true }
        ])
        expect(steps([move(1, 1), move(2, 5, true)])).toEqual([
            { kind: 'move', to: cellAt(2, 0), cost: 6, teleport: false }
        ])
    })

    it('keeps moves apart when another action comes between them', () => {
        expect(steps([move(1, 1), token(), move(2, 1)]).map((step) => step.kind)).toEqual([
            'move',
            'token',
            'move'
        ])
    })
})

describe('districts withdrawn during a turn', () => {
    const withdrawn = (): RemoveTokens => ({
        id: base().id,
        gameId: 'g',
        source: ActionSource.System,
        type: ActionType.RemoveTokens,
        metadata: { tokenIds: [3] }
    })
    const endTurn = (): EndTurn => ({ ...base(), type: ActionType.EndTurn })

    it('leave the turn one entry, with what it did before and after', () => {
        const actions = [move(1, 1), withdrawn(), token(), endTurn()]
        const entries = historyEntries(actions)
        expect(entries.map((entry) => entry.kind)).toEqual(['turn', 'withdrawn'])
        expect(steps(actions).map((step) => step.kind)).toEqual(['move', 'token'])
        expect(entries[0]).toMatchObject({ firstIndex: 0, lastIndex: 3, ended: true })
    })

    it('do not hide the turn or the scoring that ruled them out', () => {
        const scoring: ScorePeriod = {
            ...base(),
            gameId: 'g',
            source: ActionSource.System,
            type: ActionType.ScorePeriod,
            metadata: { period: 1, districts: [], palace: ['p1'] }
        }
        const turn = [move(1, 1), withdrawn()]
        expect(latestEntry(historyEntries(turn))?.kind).toBe('turn')
        expect(latestEntry(historyEntries([...turn, scoring, withdrawn()]))?.kind).toBe('scoring')
    })
})

describe('the start of a game in history', () => {
    const start = (playerId: string, column: number): ChooseStart => ({
        ...base(),
        playerId,
        type: ActionType.ChooseStart,
        cell: cellAt(column, 0) ?? 0
    })

    it('tells every player starting at the palace as one, in their order', () => {
        const entries = historyEntries([start('p2', 1), start('p1', 2), token()])
        expect(entries.map((entry) => entry.kind)).toEqual(['start', 'turn'])
        expect(entries[0]).toMatchObject({
            playerIds: ['p2', 'p1'],
            firstIndex: 0,
            lastIndex: 1
        })
    })
})
