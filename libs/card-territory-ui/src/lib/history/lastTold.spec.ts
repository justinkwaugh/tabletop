import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import type { HistoryRules } from './historyEntries.js'
import { lastTold, type Teller } from './lastTold.js'

const SEATS = ['alice', 'bob']
let made = 0
function did(playerId: string, type: string): GameAction {
    made += 1
    return { id: `${made}`, gameId: 'game', source: ActionSource.User, playerId, type }
}

const rules: HistoryRules = {
    isTurnAction: ({ type }) => type !== 'bid' && type !== 'tribute',
    factionOf: ({ playerId }) => SEATS.indexOf(playerId ?? ''),
    changesBoard: () => true
}
const teller: Teller = {
    playerName: (playerId) => (playerId === 'alice' ? 'Alice' : 'Bob'),
    action: ({ playerId, type }) => (type === 'bid' ? undefined : `${playerId} ${type}`),
    step: ({ type }) => (type === 'drew' ? undefined : type)
}
const told = (...actions: GameAction[]) => lastTold(actions, rules, teller)

describe('the last thing that happened', () => {
    it('is every step of the last turn, not its last action alone', () => {
        const before = did('bob', 'passed')
        expect(told(before, did('alice', 'played Strength'), did('alice', 'added a small'))).toBe(
            'Alice played Strength, then added a small'
        )
    })

    it('is the turn under way as soon as it has a step', () => {
        const turn = did('alice', 'passed')
        expect(told(turn, did('bob', 'moved'))).toBe('Bob moved')
    })

    it('tells a long turn by its first step and last two', () => {
        const turn = ['one', 'two', 'three', 'four', 'five'].map((type) => did('alice', type))
        expect(told(...turn)).toBe('Alice one … then four, then five')
    })

    it('tells a turn with no line of its own by its action, and passes over what is silent', () => {
        expect(told(did('alice', 'drew'))).toBe('alice drew')
        expect(told(did('alice', 'passed'), did('bob', 'bid'))).toBe('Alice passed')
        expect(told(did('alice', 'passed'), did('bob', 'tribute'))).toBe('bob tribute')
        expect(told()).toBeUndefined()
    })
})
