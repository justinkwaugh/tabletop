import { afterEach, describe, expect, it } from 'vitest'
import { assertExists, type BoundingBox, type GameAction, type Point } from '@tabletop/common'
import {
    ActionType,
    GuildIds,
    isBeginDawn,
    RegionIds,
    sum,
    type BeginDawn,
    type HydratedFeudumGameState
} from '@tabletop/feudum'
import { showOnStacks } from '@tabletop/feudum/testing'
import { boardMarks } from '$lib/model/boardMarks.js'
import type { DawnRecord } from '$lib/model/dawnScores.js'
import { placelessIn } from '$lib/model/guildStandings.js'
import { ViewAlong, ViewSlideSeconds } from '$lib/model/dawnView.js'
import { holds, meets } from '$lib/model/boxes.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { guildPoint, GuildScale, TableArea } from '$lib/utils/boardGeometry.js'
import { waitingMarkerBox } from '$lib/utils/waitingMarkers.js'
import { planBoardMotion } from './boardPlan.js'
import { planFlights } from './flightPlan.js'
import { tallyThePlate } from './plateTallies.js'
import { planScores, type ScoreStage, type ScoreStop } from './scorePlan.js'

let host: FeudumHost | undefined

afterEach(() => {
    host?.close()
    host = undefined
})

interface Dawn {
    readonly from: HydratedFeudumGameState
    readonly to: HydratedFeudumGameState
    readonly action: BeginDawn
    readonly record: DawnRecord
}

async function forfeitNext(table: FeudumHost): Promise<void> {
    const { state } = table
    const [asked] = state.activePlayerIds
    const [kind] = state.players.find(({ playerId }) => playerId === asked)?.hand ?? []
    assertExists(kind, 'R-3.2 The seat asked holds a card')
    await table.send(asked, { type: ActionType.ForfeitCard, kind })
}

/** R-4.12 */
async function dawnOf(
    fixture: string,
    edit?: (state: HydratedFeudumGameState) => void
): Promise<Dawn> {
    const table = await fixtureNamed(fixture).build()
    host = table.host
    if (edit) {
        host.edit(edit)
        while (sum(host.state.players.map(({ hand }) => hand?.length ?? 0)) > 1) {
            await forfeitNext(host)
        }
    }
    const session = await table.host.openSeat(table.seat)
    await settled(session)
    const heard: Dawn[] = []
    session.addGameStateChangeListener(async ({ from, to, action }) => {
        const dawns: GameAction | undefined = action
        if (from && isBeginDawn(dawns) && dawns.metadata) {
            heard.push({ from, to, action: dawns, record: dawns.metadata })
        }
    })
    await forfeitNext(table.host)
    await settled(session)
    const [dawn] = heard
    assertExists(dawn, 'The round came to a dawn')
    return dawn
}

const Views = {
    desk: { scale: 0.67, phone: false, width: 1096, height: 650 },
    upright: { scale: 0.504, phone: true, width: 375, height: 488 },
    sideways: { scale: 0.504, phone: true, sideways: true, width: 812, height: 206 }
} as const

type Size = keyof typeof Views

function stageOf(size: Size): ScoreStage {
    const { width, height, ...table } = Views[size]
    const room = { left: 0, right: 0, head: 0, foot: 0, width: width - 32, height: height - 32 }
    const view = {
        width: width / table.scale,
        height: height / table.scale,
        scale: table.scale,
        inside: { x: 16, y: 16 },
        pastFoot: 0
    }
    return { ...table, view: new ViewAlong(TableArea, [[room]], view) }
}

const Sizes: readonly Size[] = ['desk', 'upright', 'sideways']

describe('R-4.12.1 to R-4.12.3 a dawn’s scores on the board', () => {
    for (const size of Sizes) {
        it(`${size}: a step’s tabs are all shown, each whole in its stop, and meet no marker, number or tab`, async () => {
            const { to, record } = await dawnOf('dawn-scores')
            const stage = stageOf(size)
            const plan = planScores(to, record, stage, 0)
            expect([...new Set(plan.stops.map(({ step }) => step))]).toEqual([
                'ranks',
                'landscapes',
                'regions',
                'disloyalty',
                'fill'
            ])
            const { kept } = boardMarks(to)
            const { width, height } = Views[size]
            let corner: Point = { x: TableArea.x, y: TableArea.y }
            for (const stop of plan.stops) {
                corner = stop.corner ?? corner
                const shown: BoundingBox = {
                    ...corner,
                    width: width / stage.scale,
                    height: height / stage.scale
                }
                for (const { box } of stop.tabs) {
                    expect(holds(shown, box)).toBe(true)
                    expect(kept.some((mark) => meets(mark, box))).toBe(false)
                }
            }
            for (const step of new Set(plan.stops.map((stop) => stop.step))) {
                const boxes = plan.stops
                    .filter((stop) => stop.step === step)
                    .flatMap(({ tabs }) => tabs.map(({ box }) => box))
                const crossed = boxes.filter((box, index) =>
                    boxes.some((other, at) => at > index && meets(box, other))
                )
                expect(crossed, step).toEqual([])
            }
        })

        it(`${size}: the fullest dawn keeps to its length`, async () => {
            const { to, record } = await dawnOf('dawn-scores')
            const everywhere: DawnRecord = {
                ...record,
                sheet: record.sheet.map((row) => ({
                    ...row,
                    activeRegions: { regions: [...RegionIds], vp: 11 }
                }))
            }
            const { opensAt, stops, endsAt } = planScores(to, everywhere, stageOf(size), 1)
            expect(opensAt).toBe(1)
            expect(endsAt - 1).toBeLessThanOrEqual((size === 'sideways' ? 9 : 6.5) + 1e-6)
            expect(sum(stops.map(({ seconds }) => seconds))).toBeCloseTo(endsAt - 1)
            if (size === 'sideways') {
                expect(Math.max(...stops.map(({ seconds }) => seconds))).toBeLessThanOrEqual(1)
            }
        })
    }

    for (const size of Sizes) {
        for (const guilds of ['west-two', 'west-four', 'east-two', 'east-four']) {
            it(`R-4.5.3 ${size}: no rank’s tab stands on a waiting seat’s marker, ${guilds}`, async () => {
                const { to, record } = await dawnOf(`waiting-${guilds}`, (state) =>
                    showOnStacks(state, [2, 2, 2, 1, 3, 3])
                )
                const waiting = GuildIds.flatMap((guild) =>
                    placelessIn(to, guild, (playerId) => playerId).map((_, index): BoundingBox => {
                        const { x, y, width, height } = waitingMarkerBox(guild, index)
                        return {
                            ...guildPoint(guild, { x, y }),
                            width: width * GuildScale,
                            height: height * GuildScale
                        }
                    })
                )
                expect(waiting.length).toBeGreaterThanOrEqual(guilds.endsWith('four') ? 12 : 6)
                const ranks = planScores(to, record, stageOf(size), 0).stops.flatMap(
                    ({ step, tabs }) => (step === 'ranks' ? tabs : [])
                )
                expect(ranks.length).toBeGreaterThan(2)
                for (const { box } of ranks) {
                    expect(waiting.filter((marker) => meets(marker, box))).toEqual([])
                }
            })
        }
    }

    it.each([
        ['desk', Views.desk],
        ['tablet', { scale: 0.366, phone: false, width: 688, height: 355 }]
    ] as const)(
        'R-4.12.1 on a %s each side’s ranks are one stop, no tab under the zoom row',
        async (_, { width, height, scale, phone }) => {
            const { to, record } = await dawnOf('dawn-scores')
            const row = { width: 112, height: 40 }
            const room = {
                left: 0,
                right: 0,
                head: 0,
                foot: 0,
                width: width - 32,
                height: height - 32
            }
            const view = {
                width: width / scale,
                height: height / scale,
                scale,
                inside: { x: 16, y: 16 },
                pastFoot: 0
            }
            const rooms = [
                { ...room, foot: row.height, height: room.height - row.height },
                { ...room, left: row.width, width: room.width - row.width }
            ]
            const covered: BoundingBox = {
                x: TableArea.x,
                y: TableArea.y + (height - row.height) / scale,
                width: row.width / scale,
                height: row.height / scale
            }
            const stage: ScoreStage = {
                scale,
                phone,
                covered,
                view: new ViewAlong(TableArea, [rooms], view, { whole: room, row: covered })
            }
            const ranks = planScores(to, record, stage, 0).stops.filter(
                ({ step }) => step === 'ranks'
            )
            expect(ranks).toHaveLength(2)
            expect(ranks[0].tabs.filter(({ box }) => meets(box, covered))).toEqual([])
        }
    )

    it('R-4.12.1 the left three boards are paid before the right three, on a phone', async () => {
        const { to, record } = await dawnOf('dawn-scores')
        const ranks = planScores(to, record, stageOf('upright'), 0).stops.filter(
            ({ step }) => step === 'ranks'
        )
        const west = ranks.map(({ tabs }) =>
            tabs.map(({ box }) => box.x < TableArea.x + TableArea.width / 2)
        )
        expect(west.map((side) => new Set(side).size)).toEqual(ranks.map(() => 1))
        expect(west.map(([first]) => first)).toEqual(
            [...west.map(([first]) => first)].sort().reverse()
        )
    })

    it('R-4.12.2 with nobody disloyal and nothing filled those steps are left out', async () => {
        const { to, record } = await dawnOf('dawn-scores')
        const loyal: DawnRecord = {
            ...record,
            fills: [],
            sheet: record.sheet.map(({ disloyaltySpace: _, ...row }) => ({
                ...row,
                disloyaltyVp: 0
            }))
        }
        const steps = planScores(to, loyal, stageOf('desk'), 0).stops.map(({ step }) => step)
        expect(steps).not.toContain('disloyalty')
        expect(steps).not.toContain('fill')
    })

    it('R-4.12.1 a dawn recorded before its places were: counted with its step, no tab on the map', async () => {
        const { to, record } = await dawnOf('dawn-scores')
        const old: DawnRecord = {
            ...record,
            sheet: record.sheet.map(({ disloyaltySpace: _, landscapes, ...row }) => ({
                ...row,
                landscapes: {
                    empty: landscapes.empty,
                    filled: landscapes.filled,
                    vp: landscapes.vp
                }
            }))
        }
        const { stops } = planScores(to, old, stageOf('sideways'), 0)
        for (const step of ['landscapes', 'disloyalty'] as const) {
            const own = stops.filter((stop) => stop.step === step)
            expect(own).toHaveLength(1)
            expect(own[0].tabs).toEqual([])
            expect(own[0].corner).toBeUndefined()
            expect(own[0].scores.length).toBeGreaterThan(0)
        }
    })

    it('with a hand on the view each step has one stop, and the table does not slide', async () => {
        const { to, record } = await dawnOf('dawn-scores')
        const { scale, phone } = Views.sideways
        const { stops } = planScores(to, record, { scale, phone, sideways: true }, 0)
        expect(stops).toHaveLength(5)
        expect(stops.every(({ corner }) => corner === undefined)).toBe(true)
    })
})

describe('R-4.12 the dawn’s Action on the board', () => {
    it('R-4.12.1 a step’s tabs go as it ends; the fill’s drop, and stay till the state shows', async () => {
        const { from, to, action } = await dawnOf('dawn-scores')
        const plan = planBoardMotion({ from, to, action, table: stageOf('sideways') })
        const { scores } = plan
        assertExists(scores, 'The dawn has scores to show')
        const tabs = plan.tokens.filter(({ face }) => face.kind === 'score')
        expect(tabs.length).toBeGreaterThan(5)
        for (const { id, face } of tabs) {
            const step = face.kind === 'score' ? face.tab.step : undefined
            const own = plan.motions.filter(
                ({ target }) => 'token' in target && target.token === id
            )
            const gone = own.find(({ opacity }) => opacity === 0)
            const last: ScoreStop | undefined = scores.stops.findLast((stop) => stop.step === step)
            assertExists(last, 'Its step has a last stop')
            if (step === 'fill') {
                expect(gone).toBeUndefined()
                expect(own[0].path?.[0].y).toBeLessThan(own[0].path?.at(-1)?.y ?? 0)
            } else {
                expect(gone?.at).toBeCloseTo(last.at + last.seconds)
            }
        }
        expect(plan.flightsAt).toBe(scores.endsAt)
    })

    it('R-4.12.3 the fill’s tabs drop from inside the view held sideways', async () => {
        const { from, to, action } = await dawnOf('dawn-roll')
        const table = stageOf('sideways')
        const { scores, motions, tokens } = planBoardMotion({ from, to, action, table })
        assertExists(scores, 'The dawn has scores to show')
        let head: number = TableArea.y
        const heads = scores.stops.flatMap(({ step, corner, tabs }) => {
            head = corner?.y ?? head
            return step === 'fill' ? tabs.map((tab) => ({ tab, head })) : []
        })
        expect(heads.length).toBeGreaterThan(0)
        for (const { tab, head } of heads) {
            const token = tokens.find(({ face }) => face.kind === 'score' && face.tab === tab)
            const drop = motions.find(
                ({ target }) => 'token' in target && target.token === token?.id
            )
            const above = drop?.path?.[0]
            assertExists(above, 'It drops along a path')
            expect(above.y - tab.box.height / 2).toBeGreaterThanOrEqual(head - 0.001)
        }
    })

    it('R-4.12.1 a stop’s tabs come once the view has slid there, and its numbers with them', async () => {
        const { from, to, action } = await dawnOf('dawn-scores')
        const { scores, slides, motions, tokens } = planBoardMotion({
            from,
            to,
            action,
            table: stageOf('sideways')
        })
        assertExists(scores, 'The dawn has scores to show')
        for (const { at, showsAt, seconds, tabs } of scores.stops) {
            const slid = slides?.some((slide) => slide.at === at)
            expect(showsAt - at).toBeCloseTo(slid ? ViewSlideSeconds : 0)
            expect(showsAt).toBeLessThan(at + seconds)
            for (const tab of tabs) {
                const token = tokens.find(({ face }) => face.kind === 'score' && face.tab === tab)
                const comes = motions.find(
                    ({ target }) => 'token' in target && target.token === token?.id
                )
                expect(comes).toMatchObject({ at: showsAt, reveal: true })
            }
        }
    })

    it('R-4.12.1 nothing flies to the seats: their points change as the state shows', async () => {
        const { from, to, action } = await dawnOf('dawn-scores')
        const { flights } = planFlights({ from, to, action })
        expect(flights).toEqual([])
        for (const { playerId } of to.players) {
            expect(tallyThePlate({ from, to, action, viewerId: playerId }, flights)).toEqual([])
        }
    })

    it('the view takes its size as the table comes, and slides only for a stop after it', async () => {
        const { from, to, action } = await dawnOf('dawn-scores')
        const plan = planBoardMotion({ from, to, action, table: stageOf('sideways') })
        const opensAt = plan.scores?.opensAt ?? 0
        expect(opensAt).toBeCloseTo(1)
        const [first, ...rest] = (plan.slides ?? []).filter(({ at }) => at >= opensAt)
        expect(first).toMatchObject({ at: opensAt, scale: Views.sideways.scale })
        for (const { at } of rest) {
            expect(plan.scores?.stops.some((stop) => stop.at === at)).toBe(true)
        }
    })
})
