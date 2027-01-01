import { flushSync } from 'svelte'
import { assertExists, type Point } from '@tabletop/common'
import { ActionType, MachineState } from '@tabletop/feudum'
import { giveTile, holdWrit } from '@tabletop/feudum/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { atNourishingTogether, holdFood, threePawns } from '$lib/testing/followUpTable.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { plateCells } from '$lib/testing/sessionSteps.js'
import type { TableView } from '$lib/utils/tableView.js'
import { AskOffTiles, AskSize, askStand, askStandsIn, isTab, type AskStand } from './askTabs.js'
import { pawnTarget } from './boardOffer.js'
import { grownBy, holds, meets, middleOf } from './boxes.js'
import { clearCorner, type ToBeat } from './clearView.js'
import type { FeedGround, FeedGroup } from './feedTabs.js'
import { onTheTable } from './heldMap.js'
import { unionOfBoxes } from './packedChips.js'
import { payClearing, payStands, type PayStand } from './payPlace.js'
import { zoomRowIn } from './tabNudge.js'

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

async function asked(fixture: string) {
    const table = await fixtureNamed(fixture).build()
    host = table.host
    const session = await table.host.openSeat(table.seat)
    flushSync()
    await settled(session)
    const ground = session.feedTabs
    assertExists(ground, 'R-4.10.1 The hungry pawns have their tabs')
    return { session, ground }
}

const viewOf = (x: number, y: number, width: number, height: number, scale: number): TableView => ({
    x,
    y,
    width: width / scale,
    height: height / scale,
    scale
})

function viewAbout({ groups }: FeedGround, width: number, height: number, scale: number) {
    const all = unionOfBoxes(groups.flatMap(({ rings }) => rings))
    return viewOf(
        all.x + all.width / 2 - width / scale / 2,
        all.y + all.height / 2 - height / scale / 2,
        width,
        height,
        scale
    )
}

function clearView(ground: FeedGround, view: TableView): TableView {
    const corner = clearCorner(
        (one) => askStandsIn(ground, one),
        view,
        view,
        (at) => at
    ).at
    return { ...view, x: corner.x, y: corner.y }
}

function faultsOf(ground: FeedGround, view: TableView, stand: AskStand<FeedGroup>): string[] {
    const onScreen = ({ x, y, width, height }: TableView | AskStand<FeedGroup>[number]['box']) => ({
        x: (x - view.x) * view.scale,
        y: (y - view.y) * view.scale,
        width: width * view.scale,
        height: height * view.scale
    })
    const rings = ground.groups.flatMap((group) => group.rings.map(onScreen))
    const room = { x: 0, y: 0, width: view.width * view.scale, height: view.height * view.scale }
    return stand.flatMap(({ box }, index) => [
        ...(rings.some((ring) => meets(box, ring)) ? [`${index} is over a hungry pawn`] : []),
        ...(meets(box, onScreen(zoomRowIn(view))) ? [`${index} is over the zoom row`] : []),
        ...(stand.slice(index + 1).some((other) => meets(box, other.box))
            ? [`${index} is over another`]
            : []),
        ...(holds(room, box) ? [] : [`${index} is past the view`])
    ])
}

/**
 * A view held sideways is low, so its frame may have to slide; a desk's and an upright phone's
 * don't.
 */
const Views = [
    ['a desk', 1250, 690, 0.746, false],
    ['a phone', 375, 560, 0.56, false],
    ['a phone held sideways, its view slid', 700, 320, 0.5036, true],
    ['the narrowest phone held sideways, its view slid', 327, 282, 0.5036, true]
] as const

/** Held sideways under a browser's own bars. */
const ShortView = ['a short view', 327, 200, 0.5036] as const

describe('R-4.10.1 Contract, Round end: how the hungry pawns’ tabs stand', () => {
    for (const [name, width, height, scale, slides] of Views) {
        for (const fixture of [
            'nourish-choice',
            'nourish-crowded',
            'nourish-pair',
            'nourish-three',
            'nourish-neighbours'
        ]) {
            it(`${name}, ${fixture}: each clear of the others, of every hungry pawn and the zoom row`, async () => {
                const { ground } = await asked(fixture)
                const about = viewAbout(ground, width, height, scale)
                const view = slides ? clearView(ground, about) : about
                const stand = askStand(ground, view)
                expect(faultsOf(ground, view, stand)).toEqual([])
                for (const { groups, tails } of stand) {
                    expect(tails).toHaveLength(groups.length)
                }
            })
        }
    }

    it('pawns on one space share one box, a row each; a pawn alone has its tab', async () => {
        const { ground } = await asked('nourish-pair')
        const stand = askStand(ground, viewAbout(ground, 1250, 690, 0.746))
        expect(stand.map(({ groups }) => groups.map(({ pawns }) => pawns.length))).toEqual([
            [2],
            [1]
        ])
        expect(stand.map(({ groups }) => isTab(groups))).toEqual([false, true])
    })

    it('Contract, Pick framing: a view with no room for each of them slides to where there is, and one with room stays', async () => {
        const { ground: onDesk } = await asked('nourish-pair')
        const ground = { ...onDesk, sizes: AskSize.phone }
        const scale = 0.5036
        const all = unionOfBoxes(ground.groups.flatMap(({ rings }) => rings))
        const narrow = viewOf(all.x - 80 / scale, all.y - 100 / scale, 327, 282, scale)
        expect(askStandsIn(ground, narrow)).toMatchObject({ clear: false, hidden: 0 })
        const slid = clearView(ground, narrow)
        expect(askStandsIn(ground, slid)).toMatchObject({ clear: true, hidden: 0 })
        expect(clearView(ground, slid)).toEqual(slid)
    })

    it('answers move nothing: what the tabs stand by is the same before and after', async () => {
        const { session, ground } = await asked('nourish-crowded')
        const [first] = session.nourishPanel?.pawns ?? []
        await session.pressFeed(first.n, 'food')
        flushSync()
        expect(session.feedTabs).toEqual({ ...ground, across: expect.any(Function) })
    })

    it('two spaces whose boxes can’t both stand clear join in one, a tail to each', async () => {
        const { ground } = await asked('nourish-neighbours')
        const view = viewAbout(ground, 300, 230, 0.56)
        const [only, ...others] = askStand(ground, view)
        expect(others).toEqual([])
        expect(only.groups.map(({ pawns }) => pawns.length).toSorted()).toEqual([1, 2])
        expect(only.tails).toHaveLength(2)
    })

    for (const fixture of ['nourish-choice', 'nourish-crowded', 'nourish-pair', 'nourish-writs']) {
        it(`Contract, Phone layout: ${fixture}: no hand and no played card lies over the view a seat feeds in`, async () => {
            const { session } = await asked(fixture)
            const everySeat = await host?.openHotseat()
            assertExists(everySeat, 'One screen for every seat')
            await settled(everySeat)
            for (const table of [session, everySeat]) {
                expect(table.nourishPanel?.pawns.length).toBeGreaterThan(0)
                expect(table.bottomHand).toBeUndefined()
                expect(table.tableSlot).toBeUndefined()
            }
        })
    }

    it('Contract, Phone layout: nor once the seat has played a mandate or spent a tile while it feeds (R-4.4-H1)', async () => {
        const table = await atNourishingTogether((state, { seat, other }) => {
            for (const playerId of [seat, other]) {
                threePawns(state, playerId)
                holdFood(state, playerId, 1)
            }
            holdWrit(state, seat, 'writ.mandate.5')
            giveTile(state, seat)
        })
        host = table.host
        const { session, seat } = table
        const watchers = [await table.host.openSeat(table.other), await table.host.openSpectator()]
        const [tileId] = session.gameState.getPlayerState(seat).regionTiles
        for (const move of [
            {
                type: ActionType.PlayMandate,
                writId: 'writ.mandate.5',
                alternative: 'writ.mandate.5.alt.1'
            },
            { type: ActionType.SpendRegionTile, tileId, good: 'food' }
        ]) {
            await table.host.send(seat, move)
            await settled(session)
            expect(session.gameState.machineState).toBe(MachineState.Nourishing)
            expect(session.feedTabs?.groups.length).toBeGreaterThan(0)
            for (const screen of [session, ...watchers]) {
                await settled(screen)
                expect(screen.bottomHand).toBeUndefined()
                expect(screen.tableSlot).toBeUndefined()
                expect(screen.watchesATurn).toBe(false)
            }
        }
    })

    it('Contract, Writs in the hand: a writ raised while its seat feeds takes the tabs off, and the lit pawns, the frame and the answers stay (R-4.4-H1)', async () => {
        const table = await atNourishingTogether((state, { seat, other }) => {
            for (const playerId of [seat, other]) {
                threePawns(state, playerId)
                holdFood(state, playerId, 1)
            }
            holdWrit(state, seat, 'writ.mandate.5')
        })
        host = table.host
        const { session, seat } = table
        const [first] = session.nourish.open
        await session.pressFeed(first, 'food')
        const fed = pawnTarget(seat, first)
        const drawn = () => ({
            frame: session.pickFrame?.key,
            rings: [...session.boardOffer.targets].map(([target, { role }]) => [target, role])
        })
        const before = drawn()
        const tabs = session.feedTabs
        expect(tabs?.groups.length).toBeGreaterThan(0)

        session.mat?.writs[0].press?.()
        expect(session.mat?.raised?.writId).toBe('writ.mandate.5')
        expect(session.feedTabs).toBeUndefined()
        expect(drawn()).toEqual(before)
        expect(session.boardOffer.targets.get(fed)).toMatchObject({ still: true })
        expect(session.boardOffer.targets.get(fed)?.asksAgain).toBeUndefined()

        await session.undo()
        expect(session.mat?.raised).toBeUndefined()
        expect(session.feedTabs?.groups).toEqual(tabs?.groups)
        expect(session.boardOffer.targets.get(fed)?.asksAgain).toBe(true)
        expect(session.nourishPanel?.pawns.map(({ answer }) => answer?.feed)).toEqual([
            'food',
            undefined,
            undefined
        ])
    })

    it('R-4.3.3, R-4.4-H1 a writ raised over the question puts it away: the tile may pay for the writ alone, and asks again once that is down', async () => {
        const table = await atNourishingTogether((state, { seat }) => {
            threePawns(state, seat)
            holdFood(state, seat, 1)
            giveTile(state, seat)
            holdWrit(state, seat, 'writ.mandate.5')
        })
        host = table.host
        const { session } = table
        const Asks = 'brings food, wine or another good'
        const tile = () => plateCells(session, 'tile')[0].pays
        const asked = tile()
        assertExists(asked, 'R-4.3.3 The tile could feed a pawn')
        await session.pressTilePays(asked)
        expect(tile()).toMatchObject({ does: Asks, asking: true })
        session.mat?.writs[0].press?.()
        expect(session.ownPlate?.goods).toBeUndefined()
        expect(tile()?.does).not.toBe(Asks)
        await session.undo()
        expect(tile()).toMatchObject({ does: Asks, asking: true })
        expect(session.ownPlate?.goods).toHaveLength(6)
    })

    it('R-4.3.3 a pawn beside the tiles that feed, with no room for its tab but over them, does not stand clear', async () => {
        const { ground: onDesk } = await asked('nourish-choice')
        const [group] = onDesk.groups
        const covered = { x: 8, y: 8, width: 240, height: 266 }
        const ground = { ...onDesk, groups: [group], sizes: AskSize.phone, covered }
        const { x, y } = middleOf(group.rings[0])
        const scale = 0.5036
        const from = (across: number) => viewOf(x - across / scale, y - 90 / scale, 327, 282, scale)
        expect(askStandsIn(ground, from(284))).toMatchObject({ clear: false, hidden: 0 })
        const alone = { ...ground, covered: undefined }
        expect(askStandsIn(alone, from(284))).toMatchObject({ clear: true, hidden: 0 })
        const { clear, cost } = askStandsIn(ground, from(600))
        expect(clear).toBe(false)
        expect(cost).toBeGreaterThan(askStandsIn(ground, from(284)).cost)
    })

    it('Contract, Pick framing: turned to the pawns left, a view is judged by them alone, not by those answered', async () => {
        const { session, ground } = await asked('nourish-crowded')
        expect(ground.groups.map(({ pawns }) => pawns)).toEqual([[1, 2], [3]])
        const pair = unionOfBoxes(ground.groups[0].rings)
        const near = viewOf(pair.x - 60, pair.y - 60, 100, 140, 0.5036)
        session.feedTable.placer.see(ground, near)
        await session.pressFeed(1, 'food')
        const seen = session.pickFrame?.standsIn
        assertExists(seen, 'The view leaves the tabs clear')
        expect(seen(near).hidden).toBe(1)
        await session.pressFeed(2, 'wine')
        flushSync()
        expect(session.feedTable.aim?.open).toEqual([3])
        const standsIn = session.pickFrame?.standsIn
        assertExists(standsIn, 'The view leaves the last tab clear')
        const box = { x: 6, y: 6, width: 60, height: 60 }
        expect(standsIn(near, box)).toMatchObject({ clear: false, hidden: 1 })
        const { x, y } = ground.groups[1].rings[0]
        const beside = viewOf(x - 20, y - 200, 327, 282, 0.5036)
        expect(standsIn(beside, box)).toMatchObject({ clear: true, hidden: 0 })
    })

    it('R-4.3.3 a tab the tiles push far off its pawn does not stand clear', async () => {
        const { ground: onDesk } = await asked('nourish-choice')
        const [group] = onDesk.groups
        const covered = { x: 120, y: 0, width: 205, height: 168 }
        const ground = { ...onDesk, groups: [group], sizes: AskSize.phone, covered }
        const { x, y } = middleOf(group.rings[0])
        const scale = 0.56
        const view = viewOf(x - 80 / scale, y - 120 / scale, 330, 488, scale)
        expect(askStandsIn({ ...ground, covered: undefined }, view).clear).toBe(true)
        expect(askStandsIn(ground, view)).toMatchObject({ clear: false, hidden: 0 })
    })

    const runsOver = (
        { box, tails }: AskStand<FeedGroup>[number],
        over: { x: number; y: number; width: number; height: number }
    ) =>
        tails.some(({ base, tip }) =>
            Array.from({ length: 101 }, (_, step) => step / 100).some((part) =>
                meets(over, {
                    x: box.x + base.x + (tip.x - base.x) * part,
                    y: box.y + base.y + (tip.y - base.y) * part,
                    width: 0,
                    height: 0
                })
            )
        )

    it('R-4.3.3 three spaces share no box to keep a pawn in the view: it waits past the edge, the others with their own tabs', async () => {
        const { ground: onDesk } = await asked('nourish-writs-tiles')
        const ground = { ...onDesk, sizes: AskSize.phone }
        for (const [width, height, scale] of [
            [329, 488, 0.5036],
            [343, 517, 0.5333]
        ] as const) {
            const centred = viewAbout(ground, width, height, scale)
            const onTable = (at: Point) => onTheTable(at, { ...centred, pastFoot: 0 })
            const about = { ...centred, ...onTable(centred) }
            const stands = payStands({
                view: { width, height },
                hold: 'upright',
                plate: 260,
                presses: () => 2,
                feeding: { asked: { feeds: 2, others: 4 } }
            })
            const found = payClearing(stands, about, ({ box }) =>
                clearCorner(
                    (view) => askStandsIn({ ...ground, covered: box }, view),
                    about,
                    about,
                    onTable
                )
            )
            assertExists(found, 'The box has a place')
            const covered = found.stand.box
            const stand = askStand({ ...ground, covered }, { ...about, ...found.at })
            expect(stand.map(({ groups }) => groups.length)).toEqual([1, 1])
            expect(found.hidden).toBe(1)

            const wide = { ...ground, covered: { x: 97, y: -4, width: 204, height: 167 } }
            const [first] = ground.groups
            const all = { ...about, x: first.rings[0].x - 26 / scale }
            expect(askStand(wide, all).map(({ groups }) => groups.length)).toEqual([3])
            expect(askStandsIn(wide, all).cost).toBeGreaterThanOrEqual(100)
            expect(
                askStandsIn(wide, all).cost - askStandsIn({ ...wide, hungry: false }, all).cost
            ).toBeGreaterThanOrEqual(100)
        }
    })

    describe('a search cut short takes the place the whole one does', () => {
        function bothSearches(
            ground: FeedGround,
            about: TableView,
            { hold, tiles }: { readonly hold: 'upright' | 'sideways'; readonly tiles: number }
        ) {
            const { width, height, scale } = about
            const stands = payStands({
                view: { width: width * scale, height: height * scale },
                hold,
                plate: 260,
                presses: () => tiles,
                under: 80,
                feeding: { asked: { feeds: 2, others: 4 } }
            })
            const onTable = (at: Point) => onTheTable(at, { ...about, pastFoot: 0 })
            const from = { ...about, ...onTable(about) }
            const standsBy = (covered: PayStand['box'], view: TableView, toBeat?: ToBeat) =>
                askStandsIn({ ...ground, covered }, view, undefined, toBeat)
            return {
                short: payClearing(stands, from, ({ box }, most) =>
                    clearCorner(
                        (view, toBeat) => standsBy(box, view, toBeat),
                        from,
                        from,
                        onTable,
                        most
                    )
                ),
                whole: payClearing(stands, from, ({ box }) =>
                    clearCorner((view) => standsBy(box, view), from, from, onTable)
                )
            }
        }

        it('upright and held sideways', async () => {
            const { ground: onDesk } = await asked('nourish-writs-tiles')
            const ground = { ...onDesk, sizes: AskSize.phone }
            for (const [hold, width, height] of [
                ['upright', 329, 488],
                ['sideways', 327, 201]
            ] as const) {
                const centred = viewAbout(ground, width, height, 0.5036)
                for (const dx of [-300, 0, 200]) {
                    const about = { ...centred, x: centred.x + dx }
                    const { short, whole } = bothSearches(ground, about, { hold, tiles: 2 })
                    expect(short).toEqual(whole)
                }
            }
        })

        for (const [name, leftOut] of [
            ['every pawn in the view', 0],
            ['one out of it', 1]
        ] as const) {
            it(`of two as wide that cost the same, ${name}, the one a finer step makes the nearer`, async () => {
                const { ground: onDesk } = await asked('nourish-pair-tiles')
                const ground = { ...onDesk, sizes: AskSize.phone }
                const centred = viewAbout(ground, 365, 637, 0.496)
                const about = { ...centred, x: centred.x - 9, y: centred.y - 12 }
                const farOff = ground.groups.slice(0, leftOut).map((group) => ({
                    ...group,
                    rings: group.rings.map((ring) => ({ ...ring, x: ring.x - 9999 }))
                }))
                const { short, whole } = bothSearches(
                    { ...ground, groups: [...ground.groups, ...farOff] },
                    about,
                    { hold: 'upright', tiles: 3 }
                )
                const cost = 10 * leftOut
                expect(whole).toMatchObject({ cost, clear: true, stand: { at: 'left' } })
                expect(short).toEqual(whole)
            })
        }

        it('a view passed over is never the one it takes', async () => {
            const { ground: onDesk } = await asked('nourish-pair-tiles')
            const covered = { x: 52.5, y: -4, width: 108, height: 263 }
            const ground = { ...onDesk, sizes: AskSize.phone, covered }
            const centred = viewAbout(ground, 365, 637, 0.496)
            const onTable = (at: Point) => onTheTable(at, { ...centred, pastFoot: 0 })
            const about = { ...centred, ...onTable({ x: centred.x - 9, y: centred.y - 12 }) }
            for (const most of [undefined, 10, 0]) {
                const { at, ...found } = clearCorner(
                    (view, toBeat) => askStandsIn(ground, view, undefined, toBeat),
                    about,
                    about,
                    onTable,
                    most
                )
                expect(found).toEqual(askStandsIn(ground, { ...about, ...at }))
            }
        })
    })

    it('a view a hand has dragged: no tail runs over the tiles’ box', async () => {
        const over: string[] = []
        for (const fixture of ['nourish-writs-tiles', 'nourish-pair-tiles']) {
            const { ground: onDesk } = await asked(fixture)
            for (const covered of [
                { x: 189, y: -4, width: 108, height: 215 },
                { x: 34, y: -4, width: 108, height: 215 },
                { x: 34, y: -4, width: 204, height: 167 }
            ]) {
                const ground = { ...onDesk, sizes: AskSize.phone, covered }
                const about = viewAbout(ground, 329, 488, 0.56)
                for (let dx = -240; dx <= 240; dx += 40) {
                    for (let dy = -240; dy <= 240; dy += 40) {
                        const view = { ...about, x: about.x + dx / 0.56, y: about.y + dy / 0.56 }
                        for (const one of askStand(ground, view)) {
                            if (!meets(one.box, covered) && runsOver(one, covered)) {
                                over.push(`${fixture} ${covered.x} by ${dx},${dy}`)
                            }
                        }
                    }
                }
            }
        }
        expect(over).toEqual([])
    })

    describe('R-4.3.3 beside a phone’s box of the tiles that feed', () => {
        const Phones = [
            ['upright', 330, 488, 0.56],
            ['upright', 345, 520, 0.56],
            ['sideways', 468, 282, 0.5036],
            ['sideways', 327, 282, 0.5036]
        ] as const
        for (const [hold, width, height, scale] of Phones) {
            for (const fixture of ['nourish-choice', 'nourish-pair', 'nourish-crowded']) {
                for (const [presses, others] of [1, 2, 3, 6].flatMap((tiles) => [
                    [tiles, 0],
                    [tiles, 4]
                ])) {
                    it(`${hold} ${width} wide, ${fixture}, ${presses} tiles, ${2 + others} goods: every tab stands 8 px off it and no hungry pawn is under it`, async () => {
                        const { ground: onDesk } = await asked(fixture)
                        const ground = { ...onDesk, sizes: AskSize.phone }
                        const about = viewAbout(ground, width, height, scale)
                        const stands = payStands({
                            view: { width, height },
                            hold,
                            plate: 260,
                            presses: (columns) => (presses > 2 * columns ? 3 : presses),
                            feeding: { asked: { feeds: 2, others } }
                        })
                        const found = payClearing(stands, about, ({ box }) =>
                            clearCorner(
                                (view) => askStandsIn({ ...ground, covered: box }, view),
                                about,
                                about,
                                (at) => at
                            )
                        )
                        assertExists(found, 'The box has a place')
                        expect(found.clear).toBe(true)
                        const { box } = found.stand
                        const view = { ...about, ...found.at }
                        const stand = askStand({ ...ground, covered: box }, view)
                        const near = grownBy(box, AskOffTiles - 0.01)
                        expect(stand.filter((one) => meets(near, one.box))).toEqual([])
                        const rings = ground.groups.flatMap((group) => group.rings)
                        const under = rings.filter((ring) =>
                            meets(box, {
                                x: (ring.x - view.x) * scale,
                                y: (ring.y - view.y) * scale,
                                width: ring.width * scale,
                                height: ring.height * scale
                            })
                        )
                        expect(under).toEqual([])
                    })
                }
            }
        }
    })

    it('a view a hand has dragged: a box over a hungry pawn holds that pawn’s row', async () => {
        const over: string[] = []
        for (const fixture of ['nourish-crowded', 'nourish-pair', 'nourish-neighbours']) {
            const { ground } = await asked(fixture)
            for (const [, width, height, scale] of [...Views, ShortView]) {
                const about = viewAbout(ground, width, height, scale)
                for (let dx = -240; dx <= 240; dx += 40) {
                    for (let dy = -240; dy <= 240; dy += 40) {
                        const view = { ...about, x: about.x + dx / scale, y: about.y + dy / scale }
                        const seen = { x: 0, y: 0, width, height }
                        for (const { box, groups } of askStand(ground, view)) {
                            const covered = ground.groups.filter(({ rings }) =>
                                rings.some((ring) =>
                                    meets(box, {
                                        x: (ring.x - view.x) * scale,
                                        y: (ring.y - view.y) * scale,
                                        width: ring.width * scale,
                                        height: ring.height * scale
                                    })
                                )
                            )
                            for (const group of covered) {
                                const at = `${fixture} ${width}x${height} by ${dx},${dy}`
                                expect(groups, at).toContain(group)
                                over.push(at)
                            }
                            expect(holds(seen, box)).toBe(true)
                        }
                    }
                }
            }
        }
        expect(over).not.toEqual([])
    })

    it('a space wholly past the view has no tab', async () => {
        const { ground } = await asked('nourish-pair')
        const [pair, lone] = ground.groups
        const about = unionOfBoxes(pair.rings)
        const [scale, height] = [0.56, 220]
        const top = unionOfBoxes(lone.rings).y - 20 - height / scale
        const view = viewOf(about.x - 100, top, 375, height, scale)
        expect(holds(view, unionOfBoxes(lone.rings))).toBe(false)
        const stand = askStand(ground, view)
        expect(stand.map(({ groups }) => groups.map(({ spaceId }) => spaceId))).toEqual([
            [pair.spaceId]
        ])
    })
})
