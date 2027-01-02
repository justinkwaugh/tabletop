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
    action: ({ playerId, type }) => (type === 'bid' ? undefined : `${playerId} ${type}`),
    step: ({ type }) => (type === 'drew' ? undefined : type),
    coins: ({ type }) => (type === 'played Strength' ? ['cup'] : [])
}
const told = (...actions: GameAction[]) => lastTold(actions, rules, teller)

describe('the last thing that happened', () => {
    it('is every step of the last turn, not its last action alone', () => {
        const before = did('bob', 'passed')
        const turn = [did('alice', 'played Strength'), did('alice', 'added a small')]
        expect(told(before, ...turn)).toEqual({
            factionId: 0,
            steps: [
                { step: 'played Strength', coins: ['cup'] },
                { step: 'added a small', coins: [] }
            ],
            shortened: false
        })
    })

    it('is the turn under way as soon as it has a step', () => {
        expect(told(did('alice', 'passed'), did('bob', 'moved'))).toMatchObject({
            factionId: 1,
            steps: [{ step: 'moved' }]
        })
    })

    it('tells a long turn by its first step and last two', () => {
        const turn = ['one', 'two', 'three', 'four', 'five'].map((type) => did('alice', type))
        expect(told(...turn)).toMatchObject({
            steps: [{ step: 'one' }, { step: 'four' }, { step: 'five' }],
            shortened: true
        })
    })

    it('tells a turn with no line of its own by its action, and passes over what is silent', () => {
        expect(told(did('alice', 'drew'))).toBe('alice drew')
        expect(told(did('alice', 'passed'), did('bob', 'bid'))).toMatchObject({ factionId: 0 })
        expect(told(did('alice', 'passed'), did('bob', 'tribute'))).toBe('bob tribute')
        expect(told()).toBeUndefined()
    })
})
