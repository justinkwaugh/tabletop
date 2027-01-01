import { describe, expect, it } from 'vitest'
import { RegionIds, sum, type RegionId } from '@tabletop/feudum'
import {
    dawnTableRows,
    fillsOf,
    ScoreColumns,
    scoresIn,
    signedPoints,
    type DawnRecord
} from './dawnScores.js'

type DawnRow = DawnRecord['sheet'][number]

const regionVp = (count: number) => (count === 0 ? 0 : 2 * count - 1)

function row(playerId: string, change: Partial<DawnRow> = {}): DawnRow {
    const own = {
        playerId,
        ranks: [],
        landscapes: { empty: 0, filled: 0, vp: 0, spaces: [] },
        activeRegions: { regions: [], vp: 0 },
        disloyaltyVp: 0,
        ...change
    }
    const { ranks, landscapes, activeRegions, disloyaltyVp } = own
    return {
        ...own,
        total: sum([...ranks.map(({ vp }) => vp), landscapes.vp, activeRegions.vp, disloyaltyVp])
    }
}

const inRegions = (regions: readonly RegionId[]): Partial<DawnRow> => ({
    activeRegions: { regions: [...regions], vp: regionVp(regions.length) }
})

const Ana = row('ana', {
    ranks: [
        { guild: 'farmer', rank: 'master', vp: 5 },
        { guild: 'knight', rank: 'journeyman', vp: 3 }
    ],
    landscapes: {
        empty: 1,
        filled: 1,
        vp: 3,
        spaces: [
            { spaceId: 'space.sea.2', vp: 1 },
            { spaceId: 'space.island.3', vp: 2 }
        ]
    },
    ...inRegions(['forest', 'desert']),
    disloyaltyVp: -4,
    disloyaltySpace: 'track.military.2'
})
const Ben = row('ben')

describe('R-4.12.1, R-4.12.2 a dawn’s scores, each at the place it is earned', () => {
    it('R-4.12.1 a rank at its marker, a landscape at its space, the lost points at the service space', () => {
        const record = { sheet: [Ana, Ben] }
        expect(
            scoresIn(record, 'ranks').map(({ vp, place }) => [
                vp,
                place?.at === 'rank' && `${place.space.guild} ${place.space.rank}`
            ])
        ).toEqual([
            [5, 'farmer master'],
            [3, 'knight journeyman']
        ])
        expect(scoresIn(record, 'landscapes')).toEqual([
            {
                column: 'landscapes',
                playerId: 'ana',
                vp: 1,
                place: { at: 'landscape', spaceId: 'space.sea.2' }
            },
            {
                column: 'landscapes',
                playerId: 'ana',
                vp: 2,
                place: { at: 'landscape', spaceId: 'space.island.3' }
            }
        ])
        expect(scoresIn(record, 'disloyalty')).toEqual([
            {
                column: 'disloyalty',
                playerId: 'ana',
                vp: -4,
                place: { at: 'service', space: 'track.military.2' }
            }
        ])
    })

    for (const [count, points] of [
        [1, [1]],
        [2, [1, 2]],
        [6, [1, 2, 2, 2, 2, 2]]
    ] as const) {
        it(`R-4.12.1 ${count} active regions: ${points.join(', ')}, which add up to its regions' points`, () => {
            const seat = row('ana', inRegions(RegionIds.slice(0, count)))
            const scores = scoresIn({ sheet: [seat] }, 'regions')
            expect(scores.map(({ vp }) => vp)).toEqual(points)
            expect(scores.map(({ place }) => place?.at === 'region' && place.region)).toEqual(
                RegionIds.slice(0, count)
            )
            expect(sum(scores.map(({ vp }) => vp))).toBe(seat.activeRegions.vp)
        })
    }

    it('R-4.12.1 every seat’s scores add up to each of its columns and to its total', () => {
        const sheet = [Ana, Ben]
        const counted = ScoreColumns.flatMap((column) => scoresIn({ sheet }, column))
        for (const { playerId, points, total } of dawnTableRows({ sheet }, counted, ScoreColumns)) {
            const source = sheet.find((one) => one.playerId === playerId)
            expect(points).toEqual([
                sum((source?.ranks ?? []).map(({ vp }) => vp)),
                source?.landscapes.vp,
                source?.activeRegions.vp,
                source?.disloyaltyVp
            ])
            expect(total).toBe(source?.total)
        }
    })

    it('R-4.12.1 a dawn recorded before its places were: the points without a place, none guessed', () => {
        const old = row('ana', {
            landscapes: { empty: 1, filled: 0, vp: 1 },
            disloyaltyVp: -4
        })
        const record = { sheet: [old, Ben] }
        expect(scoresIn(record, 'landscapes')).toEqual([
            { column: 'landscapes', playerId: 'ana', vp: 1 }
        ])
        expect(scoresIn(record, 'disloyalty')).toEqual([
            { column: 'disloyalty', playerId: 'ana', vp: -4 }
        ])
    })
})

describe('R-4.12 the table as its scores are counted', () => {
    it('R-4.12.1 a column is empty until its scores come, and says so where a seat has none', () => {
        const record = { sheet: [Ana, Ben] }
        const [farmer] = scoresIn(record, 'ranks')
        expect(dawnTableRows(record, [], [])).toEqual([
            { playerId: 'ana', points: [undefined, undefined, undefined, undefined], total: 0 },
            { playerId: 'ben', points: [undefined, undefined, undefined, undefined], total: 0 }
        ])
        const [ana, ben] = dawnTableRows(record, [farmer], ['ranks'])
        expect(ana).toEqual({
            playerId: 'ana',
            points: [5, undefined, undefined, undefined],
            total: 5
        })
        expect(ben.points).toEqual([0, undefined, undefined, undefined])
    })

    it('reads a loss with a minus as wide as a plus', () => {
        expect([signedPoints(3), signedPoints(-4)]).toEqual(['+3', '−4'])
    })
})

describe('R-4.12.3 the fill', () => {
    it('R-4.12.3 what each landscape gains, and nothing for one that gains none', () => {
        expect(
            fillsOf({
                fills: [
                    { spaceId: 'space.sea.2', landscape: 'archery-butt', added: 3 },
                    { spaceId: 'space.island.3', landscape: 'orchard', added: 0 }
                ]
            })
        ).toEqual([{ spaceId: 'space.sea.2', resource: 'targets', added: 3 }])
    })
})
