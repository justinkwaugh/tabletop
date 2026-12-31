import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { actionFaction } from '../board/lastTurns.js'
import type { HistoryRules } from './historyEntries.js'
import { turnRestart } from './turnRestart.js'

const rules: HistoryRules = {
    isTurnAction: ({ type }) => type !== 'bid',
    factionOf: (action) => actionFaction(action, []),
    changesBoard: () => true
}
const ending: HistoryRules = { ...rules, endsTurn: ({ type }) => type === 'end' }

function taken(
    index: number,
    type: string,
    factionId: number,
    more: Partial<GameAction> = {}
): GameAction & { factionId: number } {
    const source = ActionSource.User
    const playerId = `player${factionId}`
    return { id: `a${index}`, gameId: 'game', type, playerId, source, index, factionId, ...more }
}

const history = [
    taken(0, 'bid', 1),
    taken(1, 'use', 2),
    taken(2, 'play', 1),
    taken(3, 'score', 1, { source: ActionSource.System }),
    taken(4, 'use', 1)
]

describe('restarting a turn', () => {
    it("takes back the turn from its first move, a player's own moves counted", () => {
        expect(turnRestart(history, 0, history[4], rules)).toEqual({
            target: history[2],
            undoneCount: 2
        })
    })

    it('stops at an action outside any turn, and at the End turn before', () => {
        const bidFirst = [taken(0, 'bid', 1), taken(1, 'play', 1), taken(2, 'use', 1)]
        expect(turnRestart(bidFirst, 0, bidFirst[2], rules)?.target).toBe(bidFirst[1])
        const twice = [
            taken(0, 'use', 1),
            taken(1, 'end', 1),
            taken(2, 'use', 1),
            taken(3, 'end', 1)
        ]
        expect(turnRestart(twice, 0, twice[3], ending)?.target).toBe(twice[2])
    })

    it('is not offered for a single move, which Undo takes back', () => {
        expect(turnRestart(history.slice(0, 3), 0, history[2], rules)).toBeUndefined()
    })

    it('is not offered when Undo cannot reach the start of the turn', () => {
        expect(turnRestart(history, 3, history[4], rules)).toBeUndefined()
        const drawn = [taken(0, 'play', 1), taken(1, 'draw', 1, { revealsInfo: true })]
        expect(turnRestart(drawn, 0, drawn[1], rules)).toBeUndefined()
    })

    it('is not offered with nothing to undo, or for a bid', () => {
        expect(turnRestart(history, 0, undefined, rules)).toBeUndefined()
        expect(turnRestart(history.slice(0, 1), 0, history[0], rules)).toBeUndefined()
    })
})
