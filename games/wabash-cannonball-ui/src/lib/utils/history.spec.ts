import { describe, expect, it } from 'vitest'
import { ActionType, Decision, OPENING_AUCTION_ORDER } from '@tabletop/wabash-cannonball'
import { act, openedTable, type PlayedTable } from '$lib/testing/sessionHarness.js'
import { historyEntries, lastStep, viewedStep } from './history.js'

// Seven turns that offer no share or develop nothing take two markers to End, so General
// Dividends follow; one more turn starts the next round.
function throughGeneralDividends(): PlayedTable {
    let table = openedTable()
    for (let turn = 0; turn < 3; turn++) table = act(table, { type: ActionType.Capitalize })
    for (let turn = 0; turn < 4; turn++) table = act(table, { type: ActionType.Develop })
    return act(table, { type: ActionType.Expand })
}

describe('the history', () => {
    it('groups the opening auctions by railroad, in auction order', () => {
        const { actions } = openedTable()
        const entries = historyEntries(actions)
        expect(entries.map((entry) => entry.kind)).toEqual([
            'auction',
            'auction',
            'auction',
            'auction'
        ])
        expect(entries.map((entry) => (entry.kind === 'auction' ? entry.railroadId : ''))).toEqual(
            OPENING_AUCTION_ORDER
        )
        expect(entries.flatMap((entry) => (entry.kind === 'auction' ? entry.actions : []))).toEqual(
            actions
        )
    })

    it('groups each turn under its player and Decision, and General Dividends apart, numbered', () => {
        const table = throughGeneralDividends()
        const entries = historyEntries(table.actions).filter((entry) => entry.kind !== 'auction')
        expect(
            entries.map((entry) =>
                entry.kind === 'turn'
                    ? entry.decision
                    : entry.kind === 'dividends'
                      ? `General Dividends ${entry.round}`
                      : entry.kind
            )
        ).toEqual([
            Decision.Capitalization,
            Decision.Capitalization,
            Decision.Capitalization,
            Decision.Development,
            Decision.Development,
            Decision.Development,
            Decision.Development,
            'General Dividends 1',
            Decision.Expansion
        ])
        const turns = entries.filter((entry) => entry.kind === 'turn')
        expect(turns.every((entry) => entry.actions[0]?.playerId === entry.playerId)).toBe(true)
    })

    it('keeps an Expansion’s builds and end in its turn', () => {
        let table = act(openedTable(), { type: ActionType.Expand, railroadId: 'PA' })
        table = act(table, { type: ActionType.EndExpansion })
        const last = historyEntries(table.actions).at(-1)
        expect(last?.kind === 'turn' && last.actions.map((action) => action.type)).toEqual([
            ActionType.Expand,
            ActionType.EndExpansion
        ])
    })

    it('takes the step on screen from the last player action and what it set off', () => {
        const table = throughGeneralDividends()
        const step = viewedStep(table.actions.slice(0, -1))
        expect(step.map((action) => action.type)).toEqual([
            ActionType.Develop,
            ActionType.PayGeneralDividends
        ])
        expect(viewedStep([])).toEqual([])
    })

    it('takes the waiting view’s last step from the latest entry', () => {
        let table = act(openedTable(), { type: ActionType.Expand, railroadId: 'PA' })
        table = act(table, { type: ActionType.EndExpansion })
        expect(lastStep(table.actions).map((action) => action.type)).toEqual([
            ActionType.Expand,
            ActionType.EndExpansion
        ])
    })
})
