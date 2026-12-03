import type { EighteenXXState } from '@tabletop/18xx'
import { expect, it } from 'vitest'
import { historyStateFixture } from './history.fixture.js'
import {
    BoardOrMap,
    NoTab,
    openRoundTab,
    roundKind,
    roundTabChoice,
    roundTabChoices,
    type RoundSession
} from './roundTabs.js'

it('falls back to a round’s own tab for a choice it does not offer', () => {
    expect(roundTabChoice({}, 'stock', false)).toBe('Companies')
    expect(roundTabChoice({ stock: 'Spreadsheet' }, 'stock', false)).toBe('Spreadsheet')
    expect(roundTabChoice({ stock: 'Privates', auction: 'Privates' }, 'stock', false)).toBe(
        'Companies'
    )
    expect(roundTabChoice({ auction: 'Privates' }, 'auction', false)).toBe('Privates')
    expect(roundTabChoice({ operating: 'nonsense' }, 'operating', false)).toBe(BoardOrMap)
    expect(roundTabChoices('other')).not.toContain('Privates')
})
it('leaves the tabs of panes from before rounds focused any, but for a pick', () => {
    expect(roundTabChoice({}, 'operating', true)).toBe(NoTab)
    expect(roundTabChoice({ stock: 'nonsense' }, 'stock', true)).toBe(NoTab)
    expect(roundTabChoice({ stock: 'Spreadsheet' }, 'stock', true)).toBe('Spreadsheet')
})
it('focuses only a tab that is open, the board before the map', () => {
    expect(openRoundTab(BoardOrMap, ['Map', 'Board'])).toBe('Board')
    expect(openRoundTab(BoardOrMap, ['Map'])).toBe('Map')
    expect(openRoundTab('Companies', ['Map'])).toBeUndefined()
    expect(openRoundTab(NoTab, ['Map'])).toBeUndefined()
})
it('tells a title’s opening round from the same round held later', () => {
    const parliament = {
        name: 'Parliament round',
        abbreviation: 'Parliament',
        inProgress: () => true,
        starts: () => false,
        ends: () => false
    }
    const session = (state: Partial<EighteenXXState>): RoundSession => ({
        privateAuctionActive: false,
        operatingSetUnderway: false,
        gameState: { ...historyStateFixture(), operatingSet: undefined, ...state },
        presentation: { openingRound: parliament, titleRounds: [parliament] }
    })
    expect(roundKind(session({}))).toBe('auction')
    const operatingSet = {
        number: 1,
        roundNumber: 1,
        roundCount: 1,
        companyOrder: [],
        completedCompanyIds: [],
        privateIncomePaid: true,
        completed: true
    }
    expect(roundKind(session({ operatingSet }))).toBe('other')
})
it('tells operating rounds from stock rounds and an auction under way', () => {
    const session: RoundSession = {
        privateAuctionActive: false,
        operatingSetUnderway: false,
        gameState: historyStateFixture(),
        presentation: {}
    }
    expect(roundKind(session)).toBe('stock')
    expect(roundKind({ ...session, operatingSetUnderway: true })).toBe('operating')
    expect(roundKind({ ...session, privateAuctionActive: true })).toBe('auction')
})
