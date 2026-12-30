import { afterEach, describe, expect, it } from 'vitest'
import { assertExists, type BoundingBox, type GameAction, type Point } from '@tabletop/common'
import {
    Goods,
    HydratedFeudumGameState,
    isBeginDawn,
    isReplenishGuilds,
    isReplenishMap,
    isRollProgressDie,
    RegionIds,
    sum,
    type RegionId,
    type RollProgressDie
} from '@tabletop/feudum'
import { fixtureNamed, forfeitRound } from '$lib/testing/fixtures.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { BoardFocus } from '$lib/model/boardFocus.svelte.js'
import { ViewAlong, ViewSlideSeconds } from '$lib/model/dawnView.js'
import { DieCentre, DieSize, StackCentres, TableArea } from '$lib/utils/boardGeometry.js'
import { planFlights } from './flightPlan.js'
import {
    isDawnStep,
    planBoardMotion,
    type BoardChange,
    type BoardPlan,
    type DawnTable
} from './boardPlan.js'

interface Scene extends BoardChange {
    readonly action: GameAction
}

let host: FeudumHost | undefined

afterEach(() => {
    host?.close()
    host = undefined
})

/** R-4.11, R-4.12 */
async function dawnOf(fixture: string): Promise<readonly Scene[]> {
    const table = await fixtureNamed(fixture).build()
    host = table.host
    const session = await table.host.openSeat(table.seat)
    await settled(session)
    const heard: Scene[] = []
    session.addGameStateChangeListener(async ({ from, to, action }) => {
        if (from && action) {
            heard.push({ from, to, action })
        }
    })
    await forfeitRound(table.host)
    await settled(session)
    return heard
}

function sceneOf(scenes: readonly Scene[], is: (action: GameAction) => boolean): Scene {
    const scene = scenes.find(({ action }) => is(action))
    assertExists(scene, 'The round came to it')
    return scene
}

async function rollOf(faces: RollProgressDie['metadata'], fixture = 'dawn-roll') {
    const scene = sceneOf(await dawnOf(fixture), isRollProgressDie)
    return isRollProgressDie(scene.action)
        ? { ...scene, action: { ...scene.action, metadata: faces } }
        : scene
}

const middleOf = ({ x, y, width, height }: BoundingBox): Point => ({
    x: x + width / 2,
    y: y + height / 2
})

const overlap = (a: BoundingBox, b: BoundingBox) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

function landings({ tokens, motions }: BoardPlan): ReadonlyMap<string, Point> {
    return new Map(
        tokens.flatMap(({ id, rests }) => {
            const last = motions.findLast(
                ({ target, path }) => 'token' in target && target.token === id && path
            )
            const end = last?.path?.at(-1)
            return rests && end ? [[rests, end] as const] : []
        })
    )
}

const ringsOf = ({ rings = [] }: BoardPlan) => rings

describe('R-4.11.1 the die on the board', () => {
    for (const [index, region] of RegionIds.entries()) {
        it(`R-4.11.1 stops on ${index + 1} for ${region}, counted from the left, and rings its stack`, async () => {
            const scene = await rollOf({ faces: [region] })
            const plan = planBoardMotion(scene)
            const die = plan.tokens.find(({ face }) => face.kind === 'die')
            expect(die?.face).toMatchObject({ kind: 'die', number: index + 1 })
            const [ring, ...others] = ringsOf(plan)
            expect(others).toEqual([])
            expect(ring.look).toBe('named')
            expect(middleOf(ring.box)).toEqual(StackCentres[region])
        })
    }

    it('R-4.11.1 a refused face: a red ring on its stack for half a second, the roll again, then the gold one', async () => {
        const faces: RegionId[] = ['badlands', 'desert']
        const plan = planBoardMotion(await rollOf({ faces }))
        const [refused, named, ...others] = ringsOf(plan)
        expect(others).toEqual([])
        expect(refused).toMatchObject({ look: 'refused', seconds: 0.5 })
        expect(named).toMatchObject({ look: 'named' })
        expect(middleOf(refused.box)).toEqual(StackCentres.badlands)
        expect(middleOf(named.box)).toEqual(StackCentres.desert)
        const tumbles = plan.motions.filter(
            ({ target, turns }) => turns && 'piece' in target && target.piece === 'progress-die'
        )
        expect(tumbles.map(({ duration }) => duration)).toEqual([0.7, 0.7])
        expect(refused.at).toBeGreaterThanOrEqual(tumbles[0].at + 0.7)
        expect(tumbles[1].at).toBeGreaterThanOrEqual(refused.at + refused.seconds)
        expect(named.at).toBeGreaterThanOrEqual(tumbles[1].at + 0.7)
    })

    for (const [refusals, extra] of [
        [1, 1],
        [2, 2],
        [3, 2.2],
        [5, 2.2],
        [6, 1]
    ] as const) {
        it(`R-4.11.1 held sideways, ${refusals} refused: the first stands 0.3 s, and the roll that counts its half second`, async () => {
            const refused = ['badlands', 'sea', 'mountain', 'island', 'forest', 'badlands'] as const
            const roll = await rollOf({ faces: [...refused.slice(0, refusals), 'desert'] })
            const table = { scale: 0.5036, phone: true, sideways: true }
            const rings = ringsOf(planBoardMotion({ ...roll, table }))
            const named = rings.at(-1)
            assertExists(named, 'R-4.11.1 The roll that counts names its stack')
            expect(rings[0].at).toBeCloseTo(0.7)
            expect(rings[0].seconds).toBeCloseTo(0.3)
            expect(named.at).toBeCloseTo(extra + 0.7)
            expect(named.seconds).toBeCloseTo(0.5)
        })
    }

    for (const [refusals, shown, extra] of [
        [1, 1, 1.2],
        [2, 2, 2.4],
        [3, 3, 2.4],
        [5, 5, 2.4],
        [6, 1, 1.2],
        [20, 1, 1.2]
    ] as const) {
        it(`R-4.11.1 ${refusals} refused in a row: ${shown} shown, ${extra} s in all before the roll that counts`, async () => {
            const refusers = RegionIds.filter((region) => region !== 'desert')
            const refused = Array.from(
                { length: refusals },
                (_, index) => refusers[index % refusers.length]
            )
            const plan = planBoardMotion(await rollOf({ faces: [...refused, 'desert'] }))
            const rings = ringsOf(plan)
            const named = rings.at(-1)
            assertExists(named, 'R-4.11.1 The roll that counts names its stack')
            expect(named).toMatchObject({ look: 'named', seconds: 0.5 })
            expect(named.at).toBeCloseTo(extra + 0.7)
            const red = rings.filter(({ look }) => look === 'refused')
            expect(red.map(({ box }) => middleOf(box))).toEqual(
                refused.slice(-shown).map((region) => StackCentres[region])
            )
            expect(red[0]).toMatchObject({ at: 0.7, seconds: 0.5 })
            const rolls = plan.motions
                .filter(({ target, turns }) => turns && 'piece' in target)
                .map(({ at }) => at)
            for (const [index, at] of rolls.slice(1).entries()) {
                expect(at - rolls[index]).toBeGreaterThanOrEqual(0.3 - 1e-9)
            }
        })
    }

    it('R-4.11.1 the recorded roll itself holds the refused face first', async () => {
        const { action } = sceneOf(await dawnOf('dawn-refused'), isRollProgressDie)
        const faces = isRollProgressDie(action) ? (action.metadata?.faces ?? []) : []
        expect(faces).toHaveLength(2)
        expect(faces[0]).not.toBe('desert')
        expect(faces[1]).toBe('desert')
    })

    for (const width of [470, 512, 640, 1200]) {
        it(`R-4.11.1 the die tumbles clear of the printed one, and whole in a view ${width} wide`, async () => {
            const scene = await rollOf({ faces: ['badlands', 'desert'] })
            const view = { width, height: 500, scale: 0.6, inside: { x: 12, y: 12 }, pastFoot: 0 }
            const room = (edge: number) => ({
                left: edge,
                right: edge,
                head: edge,
                foot: 0,
                width: width - 2 * edge,
                height: 500 - edge
            })
            const plan = planBoardMotion({
                ...scene,
                table: {
                    scale: 0.6,
                    phone: true,
                    view: new ViewAlong({ x: 700, y: 400 }, [[room(20)], [room(4)]], view)
                }
            })
            const tumble = plan.motions.find(({ target, path }) => 'token' in target && path)
            assertExists(tumble?.path, 'R-4.11.1 The die rolls in')
            const clear = ((58 / 0.6) * (44 / 60) + DieSize) * 0.635
            const { path } = tumble
            for (const { x, y } of path.slice(0, Math.ceil(path.length * 0.7))) {
                const off = Math.max(Math.abs(x - DieCentre.x), Math.abs(y - DieCentre.y))
                expect(off).toBeGreaterThanOrEqual(clear)
            }
        })
    }

    it('R-4.11-H2 the tile stands large, its landscape up, for half a second, then leaves the game', async () => {
        const plan = planBoardMotion(
            await rollOf({
                faces: ['desert'],
                removed: { region: 'desert', tileId: 'tile.sea.i', landscape: 'orchard' }
            })
        )
        const tiles = plan.tokens.filter(({ face }) => face.kind === 'tile')
        const up = tiles.find(({ face }) => face.kind === 'tile' && face.landscape === 'orchard')
        assertExists(up, 'R-4.11-H2 The tile turns its landscape up')
        const of = (id: string) =>
            plan.motions.filter(({ target }) => 'token' in target && target.token === id)
        const shown = of(up.id).find(({ reveal }) => reveal)
        const gone = of(up.id).find(({ at, opacity }) => opacity === 0 && at > 0)
        assertExists(shown, 'It shows')
        assertExists(gone, 'It goes')
        expect(gone.at - shown.at - shown.duration).toBeGreaterThanOrEqual(0.5)
        expect(of(up.id).at(-1)?.opacity).toBe(0)
    })

    it('R-4.11-H2 an old record that names no tile plays without one, and with no record nothing plays', async () => {
        const old = planBoardMotion(await rollOf({ faces: ['desert'] }))
        expect(old.tokens.map(({ face }) => face.kind)).toEqual(['die'])
        const bare = planBoardMotion(await rollOf(undefined))
        expect(bare.motions).toEqual([])
        expect(ringsOf(bare)).toEqual([])
    })
})

describe('R-4.12 the epoch and the new goods', () => {
    it('R-4.12 the marker has stopped before anything else of the dawn starts', async () => {
        const scene = sceneOf(await dawnOf('dawn-roll'), isBeginDawn)
        const plan = planBoardMotion({ ...scene, flightRoom: 2 })
        const marker = plan.motions.find(
            ({ target }) => 'piece' in target && target.piece === 'epoch-marker'
        )
        assertExists(marker, 'R-4.12 The marker goes on')
        expect(marker.at).toBe(0)
        expect(marker.duration).toBe(0.6)
        const stops = marker.at + marker.duration
        expect(plan.flightsAt).toBeGreaterThanOrEqual(stops)
        for (const { target, at } of plan.motions) {
            const isMarker = 'piece' in target && target.piece === 'epoch-marker'
            expect(isMarker || at >= stops).toBe(true)
        }
    })

    it('R-4.12 at any dawn but the last the stack’s ring goes with the die, and the marker is ringed alone', async () => {
        const scenes = await dawnOf('dawn-roll')
        const roll = planBoardMotion(sceneOf(scenes, isRollProgressDie))
        const [ring] = ringsOf(roll)
        expect(ring).toMatchObject({ look: 'named', seconds: 0.5 })
        expect(ring.lasts).toBeUndefined()
        expect(ringsOf(planBoardMotion(sceneOf(scenes, isBeginDawn)))).toEqual([])
    })

    it('R-6.1 at the last dawn the stack that ran out is ringed with the marker, and goes with it', async () => {
        const scene = sceneOf(await dawnOf('end-stages-collect'), isBeginDawn)
        const plan = planBoardMotion(scene)
        const glow = plan.tokens.find(({ face }) => face.kind === 'glow')
        const gone = plan.motions.find(
            ({ target, opacity, at }) =>
                'token' in target && target.token === glow?.id && opacity === 0 && at > 0
        )
        assertExists(gone, 'R-4.12 The marker’s ring goes')
        const [ring, ...others] = ringsOf(plan)
        assertExists(ring, 'R-1.2.5 The stack that shows V is ringed')
        expect(others).toEqual([])
        expect(ring).toMatchObject({ look: 'named', at: 0 })
        expect(middleOf(ring.box)).toEqual(StackCentres.mountain)
        expect(ring.at + ring.seconds).toBeCloseTo(gone.at)
    })

    it('R-6.1 where the die takes the last tile of a stack, its ring stays up till the marker starts', async () => {
        const metadata: RollProgressDie['metadata'] = {
            faces: ['desert'],
            removed: { region: 'desert', tileId: 'tile.desert.iv', landscape: 'orchard' }
        }
        const ringOf = (plan: BoardPlan) => ringsOf(plan).at(-1)
        const ordinary = await rollOf({ ...metadata, epochTriggered: 'track.epoch.iv' })
        expect(ringOf(planBoardMotion(ordinary))).toMatchObject({ look: 'named', seconds: 0.5 })
        const action = {
            ...ordinary.action,
            metadata: { ...metadata, epochTriggered: 'track.epoch.v' }
        }
        const plan = planBoardMotion({ ...ordinary, action })
        const ring = ringOf(plan)
        assertExists(ring, 'R-4.11.1 The stack is ringed')
        const ends = Math.max(...plan.motions.map(({ at, duration }) => at + duration))
        expect(ring).toMatchObject({ look: 'named', lasts: true })
        expect(ring.at + ring.seconds).toBeCloseTo(ends)
    })

    it('R-4.12.4 each new good drops onto its space and is ringed for a second; none flies', async () => {
        const scene = sceneOf(await dawnOf('dawn-refused'), isReplenishMap)
        const goods = isReplenishMap(scene.action) ? (scene.action.metadata?.goods ?? []) : []
        expect(goods.length).toBeGreaterThan(3)
        const plan = planBoardMotion(scene)
        const landed = landings(plan)
        expect([...landed.keys()].sort()).toEqual(
            goods.map(({ spaceId, good }) => `good:${spaceId}:${good}`).sort()
        )
        for (const { id, size } of plan.tokens) {
            expect(size).toBeGreaterThan(1)
            const drop = plan.motions.find(({ target }) => 'token' in target && target.token === id)
            expect(drop?.size).toBe(1)
        }
        const rings = ringsOf(plan)
        expect(rings).toHaveLength(goods.length)
        for (const point of landed.values()) {
            const ring = rings.find(({ box }) => {
                const middle = middleOf(box)
                return Math.hypot(middle.x - point.x, middle.y - point.y) < 0.1
            })
            expect(ring).toMatchObject({ look: 'landed', seconds: 1 })
        }
        expect(planFlights({ ...scene, viewerId: undefined }).flights).toEqual([])
    })
})

describe('R-4.12.5 the guilds’ refill at the third dawn', () => {
    it('R-4.12.5 every piece the record names drops onto its board, and none flies', async () => {
        const scene = sceneOf(await dawnOf('dawn-refill'), isReplenishGuilds)
        const record = isReplenishGuilds(scene.action) ? scene.action.metadata : undefined
        assertExists(record, 'R-4.12.5 The refill is recorded')
        for (const part of Object.values(record)) {
            expect(part.length).toBeGreaterThan(0)
        }
        const expected = [
            ...[...record.market, ...record.carts].map((id) => `good:${id}`),
            ...[...new Set(record.vessels)].map((vessel) => `vessel-for-sale:${vessel}`),
            ...record.scrolls.map((id) => `seal:${id}`),
            ...record.rosary.map((id) => `bead:${id}`),
            ...record.chickens.map(({ bead }) => `bead:${bead}`)
        ]
        const plan = planBoardMotion(scene)
        const landed = [...landings(plan).keys()]
        for (const piece of expected) {
            expect(landed).toContain(piece)
        }
        const dropped = plan.tokens.length
        const markers = record.knightRows.reduce((all, { added }) => all + added, 0)
        const barnGoods = plan.tokens.filter(({ face, rests }) => {
            return face.kind === 'good' && rests?.startsWith('good:guild.farmer.barn')
        }).length
        expect(plan.tokens.filter(({ face }) => face.kind === 'marker')).toHaveLength(markers)
        expect(barnGoods).toBeGreaterThan(0)
        expect(dropped).toBe(expected.length + markers + record.barn.length)
        expect(planFlights({ ...scene, viewerId: undefined }).flights).toEqual([])
    })

    it('R-4.12.5 one ring round each group that filled, no two meeting, a second each', async () => {
        const scene = sceneOf(await dawnOf('dawn-refill'), isReplenishGuilds)
        const record = isReplenishGuilds(scene.action) ? scene.action.metadata : undefined
        assertExists(record, 'R-4.12.5 The refill is recorded')
        const marketRows = new Set(record.market.map((id) => id.at(-1)))
        const groups =
            marketRows.size +
            [record.carts, record.vessels, record.scrolls, record.rosary, record.barn].filter(
                (part) => part.length > 0
            ).length +
            (record.knightRows.length > 0 ? 1 : 0) +
            record.chickens.length
        const plan = planBoardMotion(scene)
        const rings = ringsOf(plan)
        expect(rings.length).toBe(groups)
        expect(rings.every(({ look, seconds }) => look === 'landed' && seconds === 1)).toBe(true)
        rings.forEach((ring, index) => {
            for (const other of rings.slice(index + 1)) {
                expect(overlap(ring.box, other.box)).toBe(false)
            }
        })
        for (const [piece, { x, y }] of landings(plan)) {
            const holds = rings.filter(
                ({ box }) =>
                    x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height
            )
            expect([piece, holds.length]).toEqual([piece, 1])
        }
    })

    it('R-4.12.5 the Knight’s new markers stand whole inside the one ring round them', async () => {
        const plan = planBoardMotion(sceneOf(await dawnOf('dawn-refill'), isReplenishGuilds))
        const landed = landings(plan)
        const markers = plan.tokens.flatMap(({ face, rests }) => {
            const at = rests && landed.get(rests)
            return face.kind === 'marker' && at ? [{ at, half: (face.size ?? 0) / 2 }] : []
        })
        expect(markers.length).toBeGreaterThan(1)
        const holding = ringsOf(plan).filter(({ box, stroke }) =>
            markers.every(
                ({ at: { x, y }, half }) =>
                    x - half >= box.x + stroke &&
                    y - half >= box.y + stroke &&
                    x + half <= box.x + box.width - stroke &&
                    y + half <= box.y + box.height - stroke
            )
        )
        expect(holding).toHaveLength(1)
    })

    it('R-1.4-H3, R-5-H1 no token names a seal on the scrolls, nor a tile the stacks hide', async () => {
        const scenes = await dawnOf('dawn-refill')
        const refill = planBoardMotion(sceneOf(scenes, isReplenishGuilds))
        const scrolls = refill.tokens.filter(({ rests }) => rests?.startsWith('seal:'))
        expect(scrolls.length).toBeGreaterThan(0)
        for (const { face } of scrolls) {
            expect(face).not.toHaveProperty('value')
        }
        const roll = sceneOf(scenes, isRollProgressDie)
        const shown = planBoardMotion(roll).tokens.flatMap(({ face }) =>
            face.kind === 'tile' && face.landscape ? [face.landscape] : []
        )
        const removed = isRollProgressDie(roll.action) && roll.action.metadata?.removed?.landscape
        expect(shown).toEqual([removed])
    })
})

/** Measured on each screen while a dawn plays, in px, with px for each board unit. */
const Views = [
    { screen: '1440 x 900', width: 1096, height: 808, scale: 0.9608, second: 5.5, third: 7.5 },
    { screen: '375 x 812', width: 329.5, height: 659, scale: 0.68, second: 5.5, third: 7.5 },
    { screen: '390 x 844', width: 343, height: 691, scale: 0.7131, second: 5.5, third: 7.5 },
    { screen: '812 x 375', width: 468, height: 311, scale: 0.5036, second: 6.5, third: 8.5 },
    { screen: '667 x 375', width: 323, height: 282, scale: 0.5036, second: 6.5, third: 8.5 }
] as const

type View = (typeof Views)[number]

const isSideways = (height: number) => height < 400

function goingAlong({ width, height, scale }: View): (startsAt: number) => DawnTable {
    const shown = {
        x: TableArea.x + (TableArea.width - width / scale) / 2,
        y: TableArea.y,
        width: width / scale,
        height: height / scale,
        scale
    }
    const phone = width < 600
    const along = new BoardFocus({
        view: () => undefined,
        viewSize: () => ({ width, height }),
        restScale: () => scale,
        animate: () => true,
        pickFrame: () => undefined,
        desk: () => !phone,
        shown: () => shown
    }).along()
    assertExists(along, 'No hand has moved it')
    return (startsAt) => ({ scale, phone, sideways: isSideways(height), view: along, startsAt })
}

function plansOf(scenes: readonly Scene[], view: View): readonly (BoardPlan & { scene: Scene })[] {
    const tableAt = goingAlong(view)
    let ringed = 0
    return scenes.map((scene) => {
        const plan = planBoardMotion({ ...scene, table: tableAt(ringed) })
        ringed = Math.max(0, ...ringsOf(plan).map(({ seconds, lasts }) => (lasts ? seconds : 0)))
        return { ...plan, scene }
    })
}

function secondsOf(scenes: readonly Scene[], view: View): number {
    const plans = plansOf(scenes, view)
    const steps = plans.map((plan) => {
        const own = plan.motions.filter(({ row }) => row !== 'scores')
        return Math.max(
            ...own.map(({ at, duration }) => at + duration),
            ...ringsOf(plan).map(({ at, seconds, lasts }) => (lasts ? at : at + seconds))
        )
    })
    const last = plans.flatMap(ringsOf).at(-1)
    return sum(steps) + (last?.lasts ? last.seconds : 0)
}

async function stepsOf(fixture: string, refused: readonly RegionId[]): Promise<readonly Scene[]> {
    return (await dawnOf(fixture))
        .filter(({ action }) => isDawnStep(action))
        .map((scene) => {
            const { action } = scene
            if (!isRollProgressDie(action) || !action.metadata) {
                return scene
            }
            const { metadata } = action
            const faces = [...refused, ...metadata.faces.slice(-1)]
            return { ...scene, action: { ...action, metadata: { ...metadata, faces } } }
        })
}

describe('R-4.11, R-4.12 how long a dawn takes, its scores apart', () => {
    for (const view of Views) {
        for (const [fixture, most] of [
            ['dawn-refused', view.second],
            ['dawn-refill', view.third],
            ['dawn-four', view.second]
        ] as const) {
            const refusal = isSideways(view.height) ? 1 : 1.2
            it(`${view.screen}, ${fixture}: ${most} s at most, and ${refusal} more for a refused roll`, async () => {
                const seconds = secondsOf(await stepsOf(fixture, []), view)
                const again = secondsOf(await stepsOf(fixture, ['badlands']), view)
                expect(seconds).toBeLessThanOrEqual(most)
                expect(again - seconds).toBeLessThanOrEqual(refusal + 1e-9)
            })
        }
    }

    for (const view of Views) {
        for (const fixture of ['dawn-refused', 'dawn-refill', 'dawn-four'] as const) {
            it(`${view.screen}, ${fixture}: no piece lands before the view stands where it does`, async () => {
                const refused: RegionId[] = ['badlands', 'sea', 'mountain', 'island', 'forest']
                const plans = plansOf(await stepsOf(fixture, refused), view)
                expect(plans.flatMap(({ slides = [] }) => slides).length).toBeGreaterThan(0)
                for (const { motions, slides = [] } of plans) {
                    for (const slide of slides) {
                        const lands = motions
                            .filter(({ path, at, duration }) => path && at + duration > slide.at)
                            .map(({ at, duration }) => at + duration - slide.at)
                        expect(Math.min(...lands)).toBeGreaterThanOrEqual(ViewSlideSeconds - 1e-9)
                    }
                }
            })
        }
    }
})

describe('R-4.12.4 the fourth dawn, its six spaces empty', () => {
    const Stops = {
        '1440 x 900': 2,
        '375 x 812': 3,
        '390 x 844': 3,
        '812 x 375': 2,
        '667 x 375': 3
    }

    for (const view of Views) {
        it(`${view.screen}: ${Stops[view.screen]} stops, within the dawn’s length`, async () => {
            const steps = (await stepsOf('dawn-four', [])).map((scene) =>
                isReplenishMap(scene.action) ? onEmptySpaces(scene) : scene
            )
            const goods = plansOf(steps, view).find(({ scene }) => isReplenishMap(scene.action))
            assertExists(goods, 'R-4.12.4 The dawn brings goods')
            expect(ringsOf(goods)).toHaveLength(6)
            const stops = new Set(ringsOf(goods).map(({ at }) => at))
            expect([view.screen, stops.size]).toEqual([view.screen, Stops[view.screen]])
            expect(secondsOf(steps, view)).toBeLessThanOrEqual(view.second)
        })
    }
})

function onEmptySpaces(scene: Scene): Scene {
    const [from, to] = [scene.from, scene.to].map(
        (state) => new HydratedFeudumGameState(structuredClone(state.dehydrate()))
    )
    const goods = isReplenishMap(scene.action) ? (scene.action.metadata?.goods ?? []) : []
    for (const { spaceId, good } of goods) {
        for (const kind of Goods) {
            from.spaces[spaceId].goods[kind] = 0
            to.spaces[spaceId].goods[kind] = kind === good ? 1 : 0
        }
    }
    return { ...scene, from, to }
}
