import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType, RailroadId } from '@tabletop/wabash-cannonball'
import { dividendLine, expansionHeadline, expansionSummary } from './expansionSummary.js'

function act(id: string, type: ActionType, fields: Record<string, unknown> = {}): GameAction {
    const action: GameAction = { id, gameId: 'g', source: ActionSource.User, type }
    return { ...action, ...fields } as GameAction
}

const expand = act('x', ActionType.Expand, { playerId: 'ann', railroadId: RailroadId.NYC })
const build = (id: string, cost: number, incomeGain = 0, incomeAfter = 10) =>
    act(id, ActionType.BuildTrack, {
        playerId: 'ann',
        hexId: 'cleveland',
        metadata: { railroadId: RailroadId.NYC, cost, incomeGain, incomeAfter }
    })
const end = act('e', ActionType.EndExpansion, { playerId: 'ann' })
const sale = (id: string, railroadId: RailroadId) =>
    act(id, ActionType.AwardShare, { metadata: { sale: { railroadId, buyerId: 'ann', price: 5 } } })

describe('an Expansion in short', () => {
    it('reads "building" before its first track and "has built" while it runs, with no total yet', () => {
        expect(expansionHeadline(expansionSummary([expand], [expand]))).toBe('building')
        const turn = [expand, build('a', 3)]
        const running = expansionSummary(turn, [sale('s', RailroadId.NYC), ...turn])
        expect(running.running).toBe(true)
        expect(running.dividend).toBeUndefined()
        expect(expansionHeadline(running)).toBe('has built 1 space')
    })

    it('reads "expanded n spaces" once over, with each space, its cost and the total', () => {
        const turn = [expand, build('a', 3), build('b', 1), end, act('o', ActionType.OpenWabash)]
        const done = expansionSummary(turn, turn)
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
        const turn = [act('x', ActionType.Expand, { playerId: 'ann' })]
        const nothing = expansionSummary(turn, turn)
        expect(nothing.dividend).toBeUndefined()
        expect(nothing.chose).toBe(true)
        expect(nothing.railroadId).toBeUndefined()
    })

    it('shows the dividend before and after from the shares of that railroad sold by then, not later ones', () => {
        // Two NYC shares sold before the turn, one more after it; income 7, then 9, then 10.
        const turn = [expand, build('a', 3, 2, 9), build('b', 1, 1, 10), end]
        const game = [
            sale('s1', RailroadId.NYC),
            sale('s2', RailroadId.PA),
            sale('s3', RailroadId.NYC),
            ...turn,
            sale('s4', RailroadId.NYC)
        ]
        const { dividend } = expansionSummary(turn, game)
        expect(dividend).toEqual({ before: 4, after: 5 })
        expect(dividend && dividendLine(dividend)).toBe('$4 → $5')
    })

    it('says so when the dividend stayed the same', () => {
        const turn = [expand, build('a', 1, 0, 9), end]
        const { dividend } = expansionSummary(turn, [sale('s', RailroadId.NYC), ...turn])
        expect(dividend && dividendLine(dividend)).toBe('$9, no change')
    })

    it('has no dividend line for an Expansion that built no space', () => {
        const turn = [expand, end]
        expect(
            expansionSummary(turn, [sale('s', RailroadId.NYC), ...turn]).dividend
        ).toBeUndefined()
    })
})
