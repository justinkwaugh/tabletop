import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ActionSource, assertExists, type GameAction } from '@tabletop/common'
import {
    ActionType,
    isBeginDawn,
    isScoreGame,
    sum,
    type BarrelTieBreak,
    type ScoreGame
} from '@tabletop/feudum'
import { describeAction } from '$lib/model/actionDescription.js'
import { gameEndOf, partsOf } from '$lib/model/gameEnd.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'

const Names: Record<string, string> = { p1: 'Dana', p2: 'Rhys', p3: 'Ann' }
const nameOf = (id: string) => Names[id] ?? id

function row(playerId: string, score: number) {
    return {
        playerId,
        voyage: { vp: 0 },
        largeEmpire: { outposts: 0, farms: 0, towns: 0, feudums: 0, sets: 0, vp: 0 },
        shillings: { held: 0, vp: 0 },
        charters: [],
        total: 0,
        score
    }
}

/** R-6.3 */
function scored(
    scores: readonly number[],
    winners: string[],
    barrelTieBreak: BarrelTieBreak
): GameAction {
    const action: ScoreGame = {
        id: 'a',
        gameId: 'g',
        source: ActionSource.System,
        type: ActionType.ScoreGame,
        revealsInfo: true,
        metadata: {
            sheet: scores.map((score, index) => row(`p${index + 1}`, score)),
            winners,
            barrelTieBreak
        }
    }
    return action
}

describe('R-6.3 the barrel tie-break, as the end screen and the History word it', () => {
    it('R-6.3 tied on vp and on barrel sulfur, the win is shared: nothing says the tie was broken', () => {
        const action = scored(
            [20, 20, 5],
            ['p1', 'p2'],
            [
                { playerId: 'p1', barrel: 1 },
                { playerId: 'p2', barrel: 1 }
            ]
        )
        const summary = gameEndOf([action])
        expect(summary?.winners).toEqual(['p1', 'p2'])
        expect(summary?.tieBreak).toEqual({
            broken: false,
            seats: [
                { playerId: 'p1', barrel: 1 },
                { playerId: 'p2', barrel: 1 }
            ],
            shared: true
        })
        const line = describeAction(action, { viewerId: undefined, nameOf, dummyName: String })
        expect(line).toContain('tie on vp and on barrel sulfur: Dana 1, Rhys 1 · won by Dana, Rhys')
        expect(line).not.toMatch(/broken/)
    })

    it('R-6.3 a tie the barrel breaks is still called broken', () => {
        const action = scored(
            [20, 20, 5],
            ['p1'],
            [
                { playerId: 'p1', barrel: 3 },
                { playerId: 'p2', barrel: 1 }
            ]
        )
        expect(gameEndOf([action])?.tieBreak).toEqual({
            broken: true,
            seats: [
                { playerId: 'p1', barrel: 3 },
                { playerId: 'p2', barrel: 1 }
            ],
            shared: false
        })
        expect(
            describeAction(action, { viewerId: undefined, nameOf, dummyName: String })
        ).toContain('tie broken by barrel sulfur: Dana 3, Rhys 1 · won by Dana')
    })

    it('R-6.3 three tied on vp, two level on the barrel: the third is out and the two still share', () => {
        const action = scored(
            [20, 20, 20],
            ['p1', 'p2'],
            [
                { playerId: 'p1', barrel: 2 },
                { playerId: 'p2', barrel: 2 },
                { playerId: 'p3', barrel: 0 }
            ]
        )
        expect(gameEndOf([action])?.tieBreak).toMatchObject({ broken: true, shared: true })
        expect(
            describeAction(action, { viewerId: undefined, nameOf, dummyName: String })
        ).toContain(
            'tie broken by barrel sulfur: Dana 2, Rhys 2, Ann 0, still tied · won by Dana, Rhys'
        )
    })
})

describe('R-6.3 the places of the end table', () => {
    const standing = (
        scores: readonly number[],
        winners: string[],
        barrels: BarrelTieBreak = []
    ): readonly (readonly [string, number])[] =>
        (gameEndOf([scored(scores, winners, barrels)])?.rows ?? []).map(({ playerId, place }) => [
            playerId,
            place
        ])

    it('a clear win: the winner, then the rest by their points', () => {
        expect(standing([12, 40, -3, 25], ['p2'])).toEqual([
            ['p2', 1],
            ['p4', 2],
            ['p1', 3],
            ['p3', 4]
        ])
    })

    it('a win by the barrel: the seat level with it is second', () => {
        const barrels = [
            { playerId: 'p1', barrel: 0 },
            { playerId: 'p3', barrel: 2 }
        ]
        expect(standing([30, 12, 30], ['p3'], barrels)).toEqual([
            ['p3', 1],
            ['p1', 2],
            ['p2', 3]
        ])
    })

    it('two share the win: the third at the top is third, and two level lower down are both fourth', () => {
        const barrels = [
            { playerId: 'p1', barrel: 2 },
            { playerId: 'p2', barrel: 1 },
            { playerId: 'p3', barrel: 2 }
        ]
        expect(standing([80, 80, 80, 65, 65], ['p1', 'p3'], barrels)).toEqual([
            ['p1', 1],
            ['p3', 1],
            ['p2', 3],
            ['p4', 4],
            ['p5', 4]
        ])
    })

    it('two that lost on their barrels share a place, whatever is in them', () => {
        const barrels = [
            { playerId: 'p1', barrel: 0 },
            { playerId: 'p2', barrel: 3 },
            { playerId: 'p3', barrel: 1 }
        ]
        expect(standing([20, 20, 20], ['p2'], barrels)).toEqual([
            ['p2', 1],
            ['p1', 2],
            ['p3', 2]
        ])
    })

    it('a barrel stands only by a seat that was level at the top', () => {
        const rows = gameEndOf([
            scored(
                [20, 20, 5],
                ['p1'],
                [
                    { playerId: 'p1', barrel: 3 },
                    { playerId: 'p2', barrel: 1 }
                ]
            )
        ])?.rows
        expect(rows?.map(({ barrel }) => barrel)).toEqual([3, 1, undefined])
        expect(gameEndOf([scored([20, 5], ['p1'], [])])?.rows[0].barrel).toBeUndefined()
    })
})

describe('R-6.2 the end table, from the records of a whole game', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined)
    })

    afterEach(() => {
        vi.restoreAllMocks()
    })

    it.each([
        'end-won',
        'end-two',
        'end-four',
        'end-five',
        'end-shared',
        'end-three-level',
        'end-in-debt'
    ])('%s: each row’s parts add to its total, the seat’s score', async (name) => {
        const { host } = await fixtureNamed(name).build()
        const end = gameEndOf(host.actions)
        assertExists(end, 'R-6.2 The game was scored')
        expect(end.rows).toHaveLength(host.state.players.length)
        for (const row of end.rows) {
            expect(sum(partsOf(row).map((part) => part?.vp ?? 0))).toBe(row.score)
            const seat = host.state.players.find(({ playerId }) => playerId === row.playerId)
            expect(row.score).toBe(seat?.score)
        }
        expect(end.winners).toEqual(host.state.winningPlayerIds)
    })

    it('between them the positions hold every kind of final score', async () => {
        const [five, debt] = await Promise.all(
            ['end-five', 'end-in-debt'].map(async (name) => {
                const { host } = await fixtureNamed(name).build()
                const end = gameEndOf(host.actions)
                assertExists(end, 'R-6.2 The game was scored')
                return end.rows
            })
        )
        expect(five.some(({ voyage }) => voyage.vp > 0)).toBe(true)
        expect(five.some(({ largeEmpire }) => largeEmpire.label?.startsWith('1 set'))).toBe(true)
        expect(five.flatMap(({ charters }) => charters.map(({ vp }) => vp))).toEqual(
            expect.arrayContaining([5, 0])
        )
        expect(debt.some(({ fifthDawn }) => fifthDawn !== undefined && fifthDawn < 0)).toBe(true)
        expect(debt.some(({ score }) => score < 0)).toBe(true)
    })

    it('a seat the last dawn’s record leaves out: no points for it, and the rest before it', async () => {
        const { host } = await fixtureNamed('end-won').build()
        const whole = gameEndOf(host.actions)?.rows.find(({ playerId }) => playerId === 'p1')
        assertExists(whole?.fifthDawn, 'R-6.1 The last dawn scored the seat')
        const actions = host.actions.map((action) =>
            isBeginDawn(action) && action.metadata
                ? {
                      ...action,
                      metadata: {
                          ...action.metadata,
                          sheet: action.metadata.sheet.filter(({ playerId }) => playerId !== 'p1')
                      }
                  }
                : action
        )
        const gap = gameEndOf(actions)?.rows.find(({ playerId }) => playerId === 'p1')
        assertExists(gap, 'R-6.2 The seat has its row')
        expect(gap.fifthDawn).toBeUndefined()
        expect(gap.beforeDawn).toBe(whole.beforeDawn + whole.fifthDawn)
        expect(partsOf(gap)[1]).toBeUndefined()
    })

    it('a final scoring with no record has no table', async () => {
        const { host } = await fixtureNamed('end-won').build()
        const actions = host.actions.map((action) => {
            if (!isScoreGame(action)) {
                return action
            }
            const { metadata: _, ...bare } = action
            return bare
        })
        expect(gameEndOf(actions)).toBeUndefined()
    })
})
