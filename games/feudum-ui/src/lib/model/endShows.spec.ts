import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
    assertExists,
    type BoundingBox,
    type Point,
    type RectangleDimensions
} from '@tabletop/common'
import { isBeginDawn, sum } from '@tabletop/feudum'
import { fixtureNamed, forfeitRound } from '$lib/testing/fixtures.js'
import { recordedTable } from '$lib/testing/recordedGame.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { DiscFrame, MapArea, TableArea } from '$lib/utils/boardGeometry.js'
import { boardMarks } from './boardMarks.js'
import { holds, middleOf, overlapOf, squareAround } from './boxes.js'
import { ViewAlong } from './dawnView.js'
import { endCountedOf, pressedColumns, stageShown, type EndCounted } from './endShows.js'
import type { StageTab } from './stageTabs.js'
import { stageView, type MapShown, type TableShown } from './stageView.js'

/** Px for each board unit with the table at rest on a desk, a tablet, and a phone each way up. */
const Sizes = [
    { scale: 0.77, phone: false },
    { scale: 0.6, phone: false },
    { scale: 0.46, phone: true },
    { scale: 0.5036, phone: true }
] as const

/** In px. */
const PhoneViews = [
    [468, 110, 0.5036],
    [468, 180, 0.5036],
    [468, 210, 0.5036],
    [323, 120, 0.5036],
    [323, 175, 0.5036],
    [375, 420, 0.4334],
    [390, 440, 0.454]
].flatMap(([width, height, scale]) =>
    [
        { x: TableArea.x, y: TableArea.y },
        { x: 1100, y: 300 },
        { x: 2000, y: 600 }
    ].map((from) => ({ width, height, scale, from }))
)

function phoneView({ width, height, scale }: RectangleDimensions & { scale: number }, from: Point) {
    const row = { width: 112, height: 40 }
    // Each room of the view is 12 px less at every side: over the row, and right of it.
    const all = { left: 0, right: 0, head: 0, foot: 0, width: width - 24, height: height - 24 }
    const over = { ...all, foot: row.height, height: all.height - row.height }
    const beside = { ...all, left: row.width, width: all.width - row.width }
    const view = { width: width / scale, height: height / scale, scale }
    return {
        along: new ViewAlong(from, [[over, beside]], {
            ...view,
            inside: { x: 12, y: 12 },
            pastFoot: 44
        }),
        foot: { zoomRow: { width: row.width / scale, height: row.height / scale }, strip: 0 }
    }
}

const overlaps = (tabs: readonly StageTab[]) =>
    tabs.flatMap(({ key, box }, index) =>
        tabs
            .slice(index + 1)
            .filter((other) => overlapOf(box, other.box) > 0.01)
            .map((other) => `${key} on ${other.key}`)
    )
const covered = (tabs: readonly StageTab[], boxes: readonly BoundingBox[]) =>
    tabs.flatMap(({ key, box }) =>
        boxes.some((other) => overlapOf(box, other) > 0.01) ? [key] : []
    )

async function countedIn(
    fixture: string
): Promise<{ readonly host: FeudumHost; readonly counted: EndCounted }> {
    const { host, seat } = await fixtureNamed(fixture).build()
    await forfeitRound(host)
    const session = await host.openSeat(seat)
    await settled(session)
    const counted = endCountedOf(session.actions, session.gameState, session.colourOf)
    assertExists(counted, 'The game was scored')
    return { host, counted }
}

const dawnSums = (counted: EndCounted, phone = false) => {
    const { tabs, purses = [] } = stageShown('dawn', counted, { scale: 0.6, phone })
    return (counted.dawn?.sheet ?? []).map(({ playerId, total }) => ({
        paid: total,
        shown: sum(
            [...tabs, ...purses].flatMap((one) => (one.playerId === playerId ? [one.vp] : []))
        )
    }))
}

describe.each([
    'end-stages',
    'end-stages-sets',
    'end-stages-five',
    'end-stages-three',
    'end-stages-level',
    'end-stages-charters',
    'end-stages-unchartered'
])('R-6.2 Contract, Game end: %s, each stage on the map', (fixture) => {
    let host: FeudumHost
    let counted: EndCounted
    beforeAll(async () => {
        const built = await countedIn(fixture)
        host = built.host
        counted = built.counted
    }, 60_000)
    afterAll(() => host.close())

    it('each seat’s tabs over its empire add up to what the record pays it', () => {
        for (const table of Sizes) {
            const { tabs, purses } = stageShown('empire', counted, table)
            expect(purses).toBeUndefined()
            for (const { playerId, largeEmpire } of counted.record.sheet) {
                const own = tabs.filter((tab) => tab.playerId === playerId)
                expect(sum(own.map(({ vp }) => vp))).toBe(largeEmpire.vp)
                const threes = own.flatMap(({ three }) => (three ? [three] : []))
                expect(threes).toHaveLength(largeEmpire.sets)
                expect(threes.every((three) => three.length === 3)).toBe(true)
                const { outposts, farms, towns, feudums } = largeEmpire
                expect(own.length - threes.length).toBe(outposts + farms + towns + feudums)
            }
        }
    })

    it('R-6.1 each seat’s tabs of the last dawn add up to what it paid', () => {
        const sums = dawnSums(counted)
        expect(sums).toHaveLength(counted.state.players.length)
        expect(sums.filter(({ paid, shown }) => paid !== shown)).toEqual([])
        expect(stageShown('dawn', counted, Sizes[0]).purses).toBeUndefined()
    })

    it('no tab lies on another, nor on a marker or a number', () => {
        const { kept } = boardMarks(counted.state)
        for (const table of Sizes) {
            const { tabs } = stageShown('empire', counted, table)
            expect(overlaps(tabs), JSON.stringify(table)).toEqual([])
            expect(covered(tabs, kept), JSON.stringify(table)).toEqual([])
            expect(overlaps(stageShown('dawn', counted, table).tabs)).toEqual([])
        }
    })

    it('a location’s tab stands by its own disc, and a set’s by its middle one', () => {
        for (const table of Sizes) {
            const { tabs } = stageShown('empire', counted, table)
            for (const { key, box, seen, three } of tabs) {
                const apart = Math.max(
                    seen.width - box.width - DiscFrame,
                    seen.height - box.height - DiscFrame
                )
                // Two rows off at the most, where the middle one's other sides are all taken.
                expect(apart, `${key} at ${table.scale}`).toBeLessThanOrEqual(
                    (three ? 2.1 : 0.7) * box.height
                )
            }
        }
    })

    it('a set’s tab keeps to the map, off the guild boards at its sides', () => {
        for (const table of Sizes) {
            const sets = stageShown('empire', counted, table).tabs.filter(({ three }) => three)
            expect(
                sets.filter(({ box }) => overlapOf(box, MapArea) < box.width * box.height - 0.01),
                JSON.stringify(table)
            ).toEqual([])
        }
    })

    it('in a phone’s view each tab is whole and clear of the zoom row, or wholly past the edge', () => {
        for (const { width, height, scale, from } of PhoneViews) {
            const { along, foot } = phoneView({ width, height, scale }, from)
            for (const stage of ['dawn', 'voyage', 'empire', 'tie'] as const) {
                const { table } = stageView(
                    (one) => stageShown(stage, counted, { ...one, phone: true }).tabs,
                    host.state.players[0].playerId,
                    along,
                    foot
                )
                const { shown } = table
                assertExists(shown, 'The view shows a part of the table')
                const { tabs } = stageShown(stage, counted, { ...table, phone: true })
                const name = `${stage} in ${width} x ${height}`
                const inView = tabs.filter(({ box }) => overlapOf(box, shown.view) > 0)
                const badly = inView.filter(
                    ({ box }) => !holds(shown.view, box) || overlapOf(box, shown.zoomRow) > 0
                )
                expect(
                    badly.map(({ key, vp }) => `${key} ${vp}`),
                    name
                ).toEqual([])
                expect(inView.length > 0, name).toBe(tabs.length > 0)
                expect(overlaps(tabs), name).toEqual([])
                if (stage !== 'tie') {
                    expect(covered(tabs, boardMarks(counted.state).kept), name).toEqual([])
                }
                for (const { key, box, seen, three } of stage === 'empire' ? tabs : []) {
                    const apart = Math.max(
                        seen.width - box.width - DiscFrame,
                        seen.height - box.height - DiscFrame
                    )
                    expect(apart, `${key}, ${name}`).toBeLessThanOrEqual(
                        three ? Math.max(box.width / 2, 2.6 * box.height) : 2.6 * box.height
                    )
                }
            }
        }
    })

    it('the charters are the record’s, a seat’s own together, in turn order', () => {
        const charters = stageShown('charters', counted, Sizes[0]).charters ?? []
        const { sheet } = counted.record
        expect(charters.map(({ playerId, writId, vp }) => [playerId, writId, vp])).toEqual(
            sheet.flatMap(({ playerId, charters: own }) =>
                own.map(({ writId, vp }) => [playerId, writId, vp])
            )
        )
        expect(pressedColumns(counted).has('charters')).toBe(charters.length > 0)
    })

    it('R-6.3 the barrels are the record’s, the fullest bright, none on another', () => {
        const tie = counted.record.barrelTieBreak
        expect(pressedColumns(counted).has('tie')).toBe(tie !== undefined)
        for (const table of Sizes) {
            const { tabs } = stageShown('tie', counted, table)
            expect(tabs.map(({ playerId, vp }) => ({ playerId, barrel: vp }))).toEqual(tie ?? [])
            const most = Math.max(...tabs.map(({ vp }) => vp))
            expect(tabs.map(({ barrel }) => barrel)).toEqual(
                tabs.map(({ vp }) => (vp === most ? 'full' : 'less'))
            )
            expect(overlaps(tabs), JSON.stringify(table)).toEqual([])
        }
    })
})

describe('R-6.2 what a game has to show', () => {
    let host: FeudumHost | undefined
    async function counts(fixture: string) {
        host?.close()
        const built = await countedIn(fixture)
        host = built.host
        return built.counted
    }
    afterAll(() => host?.close())

    it('two sets for one seat', { timeout: 60_000 }, async () => {
        const counted = await counts('end-stages-sets')
        const [ana] = counted.record.sheet
        const { tabs } = stageShown('empire', counted, Sizes[0])
        const sets = tabs.filter(({ playerId, three }) => playerId === ana.playerId && three)
        expect(sets.map(({ vp, three }) => [vp, three?.toSorted()])).toEqual([
            [3, ['outpost', 'outpost', 'outpost']],
            [3, ['farm', 'farm', 'feudum']]
        ])
    })

    it('seven charters at five seats, one paying nothing', { timeout: 60_000 }, async () => {
        const { charters = [] } = stageShown(
            'charters',
            await counts('end-stages-charters'),
            Sizes[0]
        )
        expect(charters).toHaveLength(7)
        expect(charters.some(({ vp }) => vp === 0)).toBe(true)
        expect(charters.some(({ vp }) => vp > 0)).toBe(true)
    })

    it(
        'no other place of a phone’s view shows more of the viewer’s own tabs',
        { timeout: 60_000 },
        async () => {
            const counted = await counts('end-stages-five')
            const [{ playerId: viewer }] = counted.state.players
            for (const [width, height] of [
                [468, 210],
                [323, 175]
            ]) {
                const { along, foot } = phoneView(
                    { width, height, scale: 0.5036 },
                    { x: 1100, y: 300 }
                )
                for (const stage of ['dawn', 'empire'] as const) {
                    const tabsAt = (one: TableShown) =>
                        stageShown(stage, counted, { ...one, phone: true }).tabs
                    const own = (shown: MapShown | undefined) => {
                        assertExists(shown, 'The view shows a part of the table')
                        return tabsAt({ scale: 0.5036, shown }).filter(
                            ({ playerId, box, by }) =>
                                playerId === viewer &&
                                by !== undefined &&
                                holds(shown.view, squareAround(middleOf(by), 0)) &&
                                holds(shown.view, box) &&
                                overlapOf(box, shown.zoomRow) === 0
                        ).length
                    }
                    const { table } = stageView(tabsAt, viewer, along, foot)
                    const others = Array.from({ length: 60 }, (_, index) =>
                        own(
                            along.shownFrom(
                                {
                                    x: 56 + (index % 12) * 125,
                                    y: 56 + Math.floor(index / 12) * 125
                                },
                                foot
                            )
                        )
                    )
                    expect(own(table.shown), stage).toBeGreaterThanOrEqual(Math.max(...others))
                }
            }
        }
    )

    it(
        'a tab moved into view leaves each later one its place: none lies on another in any view',
        { timeout: 60_000 },
        async () => {
            for (const fixture of ['end-five', 'end-stages-sets'] as const) {
                const counted = await counts(fixture)
                for (const { scale, phone } of [{ scale: 0.4202, phone: false }, ...Sizes]) {
                    const tablet = { width: 680, height: 370, scale }
                    const { along, foot } = phoneView(tablet, { x: 0, y: 0 })
                    for (const stage of ['dawn', 'empire'] as const) {
                        const over = Array.from({ length: 84 }, (_, index) => {
                            const corner = {
                                x: (index % 12) * 200,
                                y: Math.floor(index / 12) * 200
                            }
                            const shown = along.shownFrom(corner, foot)
                            const table = { scale, phone, shown }
                            const each = overlaps(stageShown(stage, counted, table).tabs)
                            return each.map((pair) => `${corner.x},${corner.y}: ${pair}`)
                        })
                        expect(over.flat(), `${fixture} ${stage} ${scale}`).toEqual([])
                    }
                }
            }
        }
    )

    it('three level at the top stand in one row', { timeout: 60_000 }, async () => {
        const { tabs } = stageShown('tie', await counts('end-stages-three'), Sizes[0])
        expect(tabs.map(({ vp, barrel }) => [vp, barrel])).toEqual([
            [2, 'full'],
            [1, 'less'],
            [2, 'full']
        ])
        expect(new Set(tabs.map(({ box }) => box.y)).size).toBe(1)
    })

    it('no tie and no charter have nothing to show', { timeout: 60_000 }, async () => {
        const counted = await counts('end-stages-unchartered')
        expect(counted.record.barrelTieBreak).toBeUndefined()
        expect(stageShown('tie', counted, Sizes[0]).tabs).toEqual([])
        expect([...pressedColumns(counted)]).toEqual(['dawn', 'voyage', 'empire', 'shillings'])
    })

    it(
        'where the board and the record disagree each seat has one chip, with what the record pays it',
        { timeout: 60_000 },
        async () => {
            const counted = await counts('end-stages')
            const [ana, ...others] = counted.record.sheet
            const { sets, vp } = ana.largeEmpire
            const largeEmpire = { ...ana.largeEmpire, sets: sets + 1, vp: vp + 3 }
            const sheet = [{ ...ana, largeEmpire }, ...others]
            const record = { ...counted.record, sheet }
            const { tabs, purses } = stageShown('empire', { ...counted, record }, Sizes[0])
            expect(tabs).toEqual([])
            expect(purses).toEqual(
                sheet.map((row) => ({ playerId: row.playerId, vp: row.largeEmpire.vp }))
            )
        }
    )

    it('R-6.1 over a whole recorded game every dawn’s tabs add up, for every seat', async () => {
        const { host: played } = recordedTable()
        const session = await played.openSeat(played.order[0])
        await settled(session)
        const counted = endCountedOf(session.actions, session.gameState, session.colourOf)
        assertExists(counted, 'The game was scored')
        const dawns = played.actions.flatMap((action) =>
            isBeginDawn(action) && action.metadata ? [action.metadata] : []
        )
        expect(dawns).toHaveLength(4)
        for (const dawn of dawns) {
            const sums = dawnSums({ ...counted, dawn })
            expect(sums).toHaveLength(5)
            expect(sums.filter(({ paid, shown }) => paid !== shown)).toEqual([])
        }
        played.close()
    }, 60_000)

    it(
        'a last dawn recorded before its places were has one chip a seat, with what it paid it',
        { timeout: 60_000 },
        async () => {
            const counted = await counts('end-stages')
            const { dawn } = counted
            assertExists(dawn, 'The last dawn was kept')
            const without: readonly (typeof dawn.sheet)[] = [
                dawn.sheet.map((row) => ({
                    ...row,
                    landscapes: { empty: 1, filled: 0, vp: row.landscapes.vp + 2 },
                    total: row.total + 2
                })),
                dawn.sheet.map(({ disloyaltySpace: _, ...row }) => ({
                    ...row,
                    disloyaltyVp: row.disloyaltyVp - 1,
                    total: row.total - 1
                }))
            ]
            for (const sheet of without) {
                const old = { ...counted, dawn: { ...dawn, sheet } }
                const { tabs, purses } = stageShown('dawn', old, Sizes[0])
                expect(tabs).toEqual([])
                expect(purses).toEqual(
                    sheet
                        .filter(({ total }) => total !== 0)
                        .map(({ playerId, total }) => ({ playerId, vp: total }))
                )
                expect(pressedColumns(old).has('dawn')).toBe(true)
            }
        }
    )

    it('a game that kept no last dawn shows none', { timeout: 60_000 }, async () => {
        const counted = await counts('end-stages')
        expect(counted.dawn).toBeDefined()
        expect(pressedColumns(counted).has('dawn')).toBe(true)
        const without = { ...counted, dawn: undefined }
        expect(pressedColumns(without).has('dawn')).toBe(false)
        expect(stageShown('dawn', without, Sizes[0]).tabs).toEqual([])
    })
})
