import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType, RailroadId } from '@tabletop/wabash-cannonball'
import { expansionHeadline, expansionSummary } from './expansionSummary.js'

function act(id: string, type: ActionType, fields: Record<string, unknown> = {}): GameAction {
    const action: GameAction = { id, gameId: 'g', source: ActionSource.User, type }
    return { ...action, ...fields } as GameAction
}

const expand = act('x', ActionType.Expand, { playerId: 'ann', railroadId: RailroadId.NYC })
const build = (id: string, cost: number) =>
    act(id, ActionType.BuildTrack, {
        playerId: 'ann',
        hexId: 'cleveland',
        metadata: { railroadId: RailroadId.NYC, cost }
    })

describe('an Expansion in short', () => {
    it('reads "building" before its first track and "has built" while it runs, with no total yet', () => {
        expect(expansionHeadline(expansionSummary([expand]))).toBe('building')
        const running = expansionSummary([expand, build('a', 3)])
        expect(running.running).toBe(true)
        expect(expansionHeadline(running)).toBe('has built 1 space')
    })

    it('reads "expanded n spaces" once over, with each space, its cost and the total', () => {
        const done = expansionSummary([
            expand,
            build('a', 3),
            build('b', 1),
            act('e', ActionType.EndExpansion, { playerId: 'ann' }),
            act('o', ActionType.OpenWabash)
        ])
        expect(done.running).toBe(false)
        expect(expansionHeadline(done)).toBe('expanded 2 spaces')
        expect(done.builds.map((b) => [b.place, b.cost])).toEqual([
            ['Cleveland', 3],
            ['Cleveland', 1]
        ])
        expect(done.total).toBe(4)
        expect(done.others.map((a) => a.id)).toEqual(['o'])
    })

    it('knows Build nothing from no Expansion', () => {
        const nothing = expansionSummary([act('x', ActionType.Expand, { playerId: 'ann' })])
        expect(nothing.chose).toBe(true)
        expect(nothing.railroadId).toBeUndefined()
    })
})
