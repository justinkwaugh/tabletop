import { addPawn, buildFeudum, holdWrit, setMaster, setPawns } from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { afterEach, beforeAll, describe, expect, it, vi, type MockInstance } from 'vitest'
import { AnimationContext } from '@tabletop/frontend-components'
import { assertExists, type GameAction, type Point } from '@tabletop/common'
import {
    ActionType,
    Charters,
    EpicVoyageTrack,
    GuildTrackSpaces,
    MilitaryServiceTrack,
    Goods,
    hiddenBeadCandidates,
    HydratedFeudumGameState,
    knightRow,
    placeMarker,
    returnGoodToHaversack,
    RoyalWrits,
    Seals,
    seatKnightRow,
    Spaces,
    type SealId,
    type WritId
} from '@tabletop/feudum'
import { FeudumHost, settled } from '$lib/testing/sessionHarness.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { seatedAtCards } from '$lib/testing/followUpTable.js'
import { atPlayingCards, emptySpace, giveGood, returnGoods } from '$lib/testing/turnTable.js'
import { FlightAnimator, type CopyElement, type CopySide } from './flightAnimator.svelte.js'
import type { FlightStage, HideableSource, StagePlace } from './flightAnchors.js'
import {
    planDirectFlights,
    planFlights,
    reeveLandsAt,
    type Flight,
    type FlightChange,
    type FlightEnd,
    type FlightPlan
} from './flightPlan.js'
import { planBoardMotion } from './boardPlan.js'
import { halfKey } from '$lib/model/writMat.js'
import { rankReeveAt } from '$lib/utils/rankMarkers.js'
import {
    GuildSizes,
    guildSlot,
    ServiceSpaces,
    spaceGeometry,
    TrackDiscSize,
    trackPlace,
    VoyageSpaces,
    guildPoint,
    GuildScale
} from '$lib/utils/boardGeometry.js'
import { hydrated, anAction } from '$lib/testing/sessionSteps.js'

/** Stated here apart from the plan's own constant, which it checks. */
const ContractFastSeconds = 0.2

let host: FeudumHost | undefined

afterEach(() => {
    host?.close()
    host = undefined
})

beforeAll(() => {
    // The presenter plays real timelines: a spec need not wait as long as a player.
    new AnimationContext().actionTimeline.parent?.timeScale(40)
})

async function emptyTable() {
    const table = await atPlayingCards(['move'], { otherCards: ['move'] })
    host = table.host
    table.host.edit((state) => {
        for (const player of state.players) {
            for (const pawn of player.pawns) {
                delete pawn.spaceId
            }
        }
        for (const { id } of Spaces) {
            const { goods } = state.spaces[id]
            for (const good of Goods) {
                returnGoodToHaversack(state, good, goods[good])
                goods[good] = 0
            }
        }
    })
    return table
}

function changeFrom(
    table: { readonly host: FeudumHost },
    edit: (to: HydratedFeudumGameState) => void,
    action?: GameAction,
    viewerId?: string
): FlightChange {
    const from = hydrated(table.host.state)
    const to = hydrated(table.host.state)
    edit(to)
    return { from, to, action, viewerId }
}

function actionOf(
    playerId: string,
    type: ActionType,
    fields: Readonly<Record<string, unknown>> = {}
): GameAction {
    return { ...anAction(playerId), type, ...fields }
}

function rowOf(plan: FlightPlan, row: Flight['row']): readonly Flight[] {
    return plan.flights.filter((flight) => flight.row === row)
}

function endAt(flight: Flight): FlightEnd {
    return flight.legs[flight.legs.length - 1].to
}

const UnderTheDeck: readonly FlightEnd[] = [
    { kind: 'deck', at: 'beside' },
    { kind: 'deck', at: 'under' }
]

class FakeSource implements HideableSource {
    everHidden = false
    readonly style: HideableSource['style'] & { visibility: string }

    constructor() {
        let shown = ''
        const note = (value: string) => {
            this.everHidden ||= value === 'hidden'
        }
        this.style = {
            get visibility() {
                return shown
            },
            set visibility(value: string) {
                shown = value
                note(value)
            },
            removeProperty() {
                shown = ''
                return ''
            }
        }
    }
}

class FakeSide implements CopySide {
    shown = true

    constructor(
        private readonly name: string,
        private readonly index = name === 'first' ? 0 : 1
    ) {}

    getAttribute(attribute: string): string {
        return attribute === 'data-flight-index' ? `${this.index}` : this.name
    }

    toggleAttribute(_name: string, hidden: boolean) {
        this.shown = !hidden
    }
}

class FakeCopy implements CopyElement {
    readonly style = { visibility: '', opacity: '', transform: '', filter: '' }
    readonly flash = { style: { opacity: '', transform: '' } }
    readonly sides: FakeSide[]

    constructor(sides = 2) {
        this.sides = Array.from(
            { length: sides },
            (_, index) =>
                new FakeSide(
                    index === 0 ? 'first' : index === sides - 1 ? 'then' : 'between',
                    index
                )
        )
    }

    querySelectorAll() {
        return this.sides
    }

    get shownSides(): readonly string[] {
        return this.sides
            .filter(({ shown }) => shown)
            .map((side) => side.getAttribute('data-flight-side'))
    }
}

class FakeStage implements FlightStage {
    readonly places = new Map<string, Point>()
    readonly sources = new Map<string, FakeSource>()
    zoom = 1
    forgotten = 0
    pieceSize?: () => number
    sizeOf = (_end: FlightEnd) => 20
    readonly waiting = new Map<string, FakeSource>()
    waitingMarker = (guild: string, playerId: string) => this.waiting.get(`${guild}:${playerId}`)

    forget() {
        this.forgotten += 1
    }

    private keyOf(end: FlightEnd): string {
        return JSON.stringify(end)
    }

    sourceOf(end: FlightEnd): FakeSource {
        const key = this.keyOf(end)
        const found = this.sources.get(key) ?? new FakeSource()
        this.sources.set(key, found)
        return found
    }

    locate(end: FlightEnd): StagePlace {
        const key = this.keyOf(end)
        const place = this.places.get(key) ?? {
            x: (this.places.size + 1) * 100,
            y: (this.places.size + 1) * 50
        }
        this.places.set(key, place)
        return {
            x: place.x * this.zoom,
            y: place.y * this.zoom,
            size: this.sizeOf(end) * this.zoom,
            source: this.sourceOf(end)
        }
    }

    get hiddenSources(): readonly FakeSource[] {
        return [...this.sources.values()].filter(({ style }) => style.visibility === 'hidden')
    }

    get everHidden(): boolean {
        return [...this.sources.values()].some((source) => source.everHidden)
    }
}

function rig(reduced = false) {
    const stage = new FakeStage()
    const animator = new FlightAnimator(() => reduced)
    animator.useStage(stage)
    return { animator, stage }
}

async function played(animator: FlightAnimator, plan: FlightPlan, startsAt = 0) {
    const context = new AnimationContext()
    await animator.play(plan, context, startsAt)
    const copies = new Map(
        animator.flights.map(({ id, legs }) => {
            const copy = new FakeCopy(1 + legs.filter(({ turnTo }) => turnTo).length)
            animator.copy(id)(copy)
            animator.flashRing(id)(copy.flash)
            return [id, copy]
        })
    )
    const timeline = context.actionTimeline
    timeline.pause()
    return { copies, timeline, duration: timeline.duration() }
}

function copyOf(copies: ReadonlyMap<string, FakeCopy>, id: string): FakeCopy {
    const copy = copies.get(id)
    if (!copy) {
        throw new Error(`Copy ${id} is drawn`)
    }
    return copy
}

function placeOf(copy: FakeCopy): Point {
    const found = copy.style.transform.match(/translate\((-?[\d.]+)px, (-?[\d.]+)px\)/)
    return found ? { x: Number(found[1]), y: Number(found[2]) } : { x: NaN, y: NaN }
}

describe('each row of the animation plan that crosses the wrapper', () => {
    it('S13 R-3.6 a pawn entering flies from its seat, and turns its face as it lands ', async () => {
        const table = await emptyTable()
        const { seat } = table
        const plan = planFlights(
            changeFrom(table, (to) => addPawn(to, seat, 'knight', 'space.desert.3'), anAction(seat))
        )
        const [pawn] = rowOf(plan, 'pawns')
        expect(pawn.from).toMatchObject({ kind: 'seat', playerId: seat, part: { part: 'pawns' } })
        expect(endAt(pawn)).toMatchObject({ kind: 'board' })
        expect(pawn.legs[0].turnTo).toMatchObject({ kind: 'pawn', character: 'knight' })
    })

    it('S2 Contract, Animation plan: the die pressed in the popup rolls from its row in three shrinking hops, its face flicking, then squashes and pulses gold', async () => {
        const table = await emptyTable()
        const { seat } = table
        const place = actionOf(seat, ActionType.PlaceStartingPawn, {
            character: 'knight',
            spaceId: 'space.desert.3'
        })
        const change = changeFrom(
            table,
            (to) => addPawn(to, seat, 'knight', 'space.desert.3'),
            place,
            seat
        )
        const [pawn] = rowOf(
            planFlights({ ...change, roll: { row: 'Knight, master', character: 'knight' } }),
            'pawns'
        )
        expect(pawn.from).toEqual({ kind: 'popup', row: 'Knight, master' })
        const hops = pawn.legs.filter(({ turnTo }) => turnTo)
        expect(hops).toHaveLength(3)
        expect(hops.every(({ arc }) => arc)).toBe(true)
        const faces = hops.map(({ turnTo }) => turnTo?.kind === 'pawn' && turnTo.character)
        expect(faces.at(-1)).toBe('knight')
        expect(new Set(faces).size).toBe(3)
        const shares = hops.map(({ to }) => (to.kind === 'between' ? to.share : 1))
        const lengths = shares.map((share, index) => share - (shares[index - 1] ?? 0))
        expect(lengths[0]).toBeGreaterThan(lengths[1])
        expect(lengths[1]).toBeGreaterThan(lengths[2])
        expect(hops[0].duration).toBeGreaterThan(hops[1].duration)
        expect(hops[1].duration).toBeGreaterThan(hops[2].duration)
        const lands = hops[2].at + hops[2].duration
        expect(lands).toBeGreaterThan(0.6)
        expect(lands).toBeLessThan(0.8)
        expect(endAt(pawn)).toMatchObject({ kind: 'board', rests: expect.stringMatching(/^pawn:/) })
        const squash = pawn.legs.find(({ squash }) => squash)
        expect(squash?.at).toBeCloseTo(lands, 5)
        expect(pawn.flash).toMatchObject({ tone: 'gold' })
        expect(pawn.flash?.at).toBeGreaterThanOrEqual(lands)

        const [plain] = rowOf(planFlights(change), 'pawns')
        expect(plain.from).toMatchObject({ kind: 'seat', playerId: seat })
        expect(plain.flash).toBeUndefined()
    })

    const DealtSize = 34
    const PlateSize = 60
    const FarmSize = 20

    function dealtRig(reduced = false) {
        const { animator, stage } = rig(reduced)
        stage.pieceSize = () => PlateSize
        stage.sizeOf = (end) => (end.kind === 'popup' ? DealtSize : FarmSize)
        return { animator, stage }
    }

    const scaleOf = (copy: FakeCopy) => Number(copy.style.transform.match(/scale\(([\d.]+)/)?.[1])
    const Drawn = 48

    const dealtGood = (from: FlightEnd, to: FlightEnd, at = 0): FlightPlan => ({
        flights: [
            {
                id: 'goods-0',
                row: 'goods',
                face: { kind: 'good', good: 'food', dealt: true },
                from,
                legs: [{ to, at, duration: 0.7, arc: true }],
                standsOver: true
            }
        ],
        seconds: 0.7
    })

    it('S21 Contract, Animation plan: a good dealt into the popup lands at the size drawn there, and lies there until the state shows', async () => {
        const { animator } = dealtRig()
        const { copies, timeline } = await played(
            animator,
            dealtGood(
                { kind: 'played', playerId: 'p1', card: 'harvest' },
                { kind: 'popup', row: 'Food 1' }
            )
        )
        const copy = copyOf(copies, animator.flights[0].id)
        timeline.progress(1)
        expect(scaleOf(copy) * Drawn).toBeCloseTo(DealtSize)
        expect(copy.style.visibility).toBe('visible')
        animator.settle()
        expect(animator.flights).toEqual([])
    })

    it('S20 Contract, Animation plan: a good out of the popup has no copy while the popup stands, then lies as it was drawn there until it leaves, and goes into its cell', async () => {
        const { animator, stage } = dealtRig()
        const Stands = 0.5
        const row: FlightEnd = { kind: 'popup', row: 'Food 1' }
        const { copies, timeline } = await played(
            animator,
            dealtGood(
                row,
                { kind: 'seat', playerId: 'p1', part: { part: 'good', good: 'food' } },
                0.2
            ),
            Stands
        )
        const copy = copyOf(copies, animator.flights[0].id)
        const undrawn = copy.style.transform
        timeline.time(Stands / 2)
        expect(copy.style.transform).toBe(undrawn)
        timeline.time(Stands + 0.1)
        expect(scaleOf(copy) * Drawn).toBeCloseTo(DealtSize)
        expect(placeOf(copy)).toEqual({ x: stage.locate(row).x, y: stage.locate(row).y })
        timeline.progress(1)
        expect(copy.style.visibility).toBe('hidden')
    })

    it('S20 Contract, Animation plan: a good out of the popup leaves from where it lay, however the popup is placed as it closes', async () => {
        const { animator, stage } = dealtRig()
        const Stands = 0.5
        const cell: FlightEnd = {
            kind: 'seat',
            playerId: 'p1',
            part: { part: 'good', good: 'food' }
        }
        const row: FlightEnd = { kind: 'popup', row: 'Food 1' }
        const { copies, timeline } = await played(animator, dealtGood(row, cell), Stands)
        const copy = copyOf(copies, animator.flights[0].id)
        const lay = stage.locate(row)
        timeline.time(Stands)
        const seat = stage.locate(cell)
        stage.locate = (end) =>
            end.kind === 'popup' ? { ...lay, x: lay.x + 200, y: lay.y + 200 } : seat
        timeline.time(Stands + 0.001)
        const { x, y } = placeOf(copy)
        expect(Math.hypot(x - lay.x, y - lay.y)).toBeLessThan(1)
    })

    it('S20, S65 with reduced motion the goods stand in the popup as long, then are gone with the state', async () => {
        const { animator } = dealtRig(true)
        const Stands = 0.5
        const { timeline } = await played(
            animator,
            dealtGood(
                { kind: 'popup', row: 'Food 1' },
                { kind: 'seat', playerId: 'p1', part: { part: 'good', good: 'food' } }
            ),
            Stands
        )
        expect(timeline.duration()).toBeCloseTo(Stands)
    })

    it('S2 Contract, Animation plan: the rolling copy shows each hop’s face, ends on its own, and squashes; reduced motion just places it', async () => {
        const table = await emptyTable()
        const { seat } = table
        const place = actionOf(seat, ActionType.PlaceStartingPawn, {
            character: 'knight',
            spaceId: 'space.desert.3'
        })
        const change = {
            ...changeFrom(
                table,
                (to) => addPawn(to, seat, 'knight', 'space.desert.3'),
                place,
                seat
            ),
            roll: { row: 'Knight, master', character: 'knight' }
        } satisfies FlightChange
        const plan = { ...planFlights(change) }
        const { animator } = rig()
        const { copies, timeline } = await played(animator, plan)
        const flight = animator.flights.find(({ row }) => row === 'pawns')
        assertExists(flight, 'The pawn rolls')
        const copy = copyOf(copies, flight.id)
        const hops = flight.legs.filter(({ turnTo }) => turnTo)
        timeline.time(hops[0].at + hops[0].duration * 0.75)
        expect(copy.sides.map(({ shown }) => shown)).toEqual([false, true, false, false])
        const squash = flight.legs.find(({ squash }) => squash)
        assertExists(squash, 'The pawn squashes as it lands')
        timeline.time(squash.at + squash.duration / 2)
        expect(copy.sides.map(({ shown }) => shown)).toEqual([false, false, false, true])
        const scale = copy.style.transform.match(/scale\(([\d.]+), ([\d.]+)\)/)
        assertExists(scale, 'The copy is scaled')
        expect(Number(scale[1])).toBeGreaterThan(Number(scale[2]))
        timeline.progress(1)
        expect(copy.sides.map(({ shown }) => shown)).toEqual([false, false, false, true])

        const still = rig(true)
        const shown = await played(still.animator, planFlights(change))
        const resting = still.animator.flights.find(({ row }) => row === 'pawns')
        assertExists(resting, 'The pawn is placed')
        shown.timeline.progress(1)
        expect(copyOf(shown.copies, resting.id).sides.map(({ shown }) => shown)).toEqual([
            false,
            false,
            false,
            true
        ])
    })

    it('S13 Contract, Animation plan: a Migrate’s die rolls from the popup, and its food leaves the plate with it, for the space', async () => {
        const table = await emptyTable()
        const { seat, host: game } = table
        game.edit((state) => giveGood(state, seat, 'food'))
        const migrate = actionOf(seat, ActionType.Migrate, {
            onto: { character: 'knight', spaceId: 'space.desert.3' }
        })
        const enters = (to: HydratedFeudumGameState) => {
            addPawn(to, seat, 'knight', 'space.desert.3')
            to.getPlayerState(seat).goods.food -= 1
        }
        const change = changeFrom(table, enters, migrate, seat)
        const plan = planFlights({
            ...change,
            roll: { row: 'Knight, master', character: 'knight' }
        })
        const [pawn] = rowOf(plan, 'pawns')
        const [food] = rowOf(plan, 'goods')
        expect(pawn.from).toEqual({ kind: 'popup', row: 'Knight, master' })
        expect(pawn.legs.filter(({ turnTo }) => turnTo)).toHaveLength(3)
        expect(food.from).toMatchObject({ kind: 'seat', part: { part: 'good', good: 'food' } })
        expect(food.legs[0].at).toBe(pawn.legs[0].at)
        const end = endAt(food)
        expect(end.kind === 'seen' && end.of[0]).toMatchObject({
            kind: 'board',
            point: spaceGeometry('space.desert.3').centre
        })
        expect(plan.tallies).toEqual([
            expect.objectContaining({ cell: 'good:food', change: -1, at: food.legs[0].at })
        ])

        const [other] = rowOf(planFlights({ ...change, viewerId: 'another' }), 'pawns')
        expect(other.from).toMatchObject({ kind: 'seat', part: { part: 'pawns' } })
    })

    it('S13 Contract, Animation plan: the Undo of a Migrate onto the board brings the viewer’s pawn and its food back to the plate; another seat sees its panel', async () => {
        const table = await emptyTable()
        const { seat, host: game } = table
        game.edit((state) => giveGood(state, seat, 'food'))
        const on = actionOf(seat, ActionType.Migrate, {
            onto: { character: 'knight', spaceId: 'space.desert.3' }
        })
        const { from, to } = changeFrom(table, (after) => {
            addPawn(after, seat, 'knight', 'space.desert.3')
            after.getPlayerState(seat).goods.food -= 1
        })
        const undoSeenBy = (viewerId: string) =>
            planDirectFlights({ from: to, to: from, undone: on, viewerId })
        const back = undoSeenBy(seat)
        const [pawn] = rowOf(back, 'pawns')
        expect(endAt(pawn)).toEqual({ kind: 'seat', playerId: seat, part: { part: 'discs' } })
        const [food] = rowOf(back, 'goods')
        expect(endAt(food)).toMatchObject({
            kind: 'seat',
            playerId: seat,
            part: { part: 'good', good: 'food' }
        })
        const [other] = rowOf(undoSeenBy('another'), 'pawns')
        expect(endAt(other)).toEqual({ kind: 'seat', playerId: seat, part: { part: 'pawns' } })
    })

    it('S14 Contract, Animation plan: the viewer’s pawn sent off flies up to its plate and is gone there, its Undo back from it; no count of pawns or discs changes', async () => {
        const table = await emptyTable()
        const { seat, host: game } = table
        game.edit((state) => {
            addPawn(state, seat, 'knight', 'space.desert.3')
            state.recomputeRanks()
        })
        const off = actionOf(seat, ActionType.Migrate, { onto: 'off' })
        const change = changeFrom(
            table,
            (to) => {
                for (const pawn of to.getPlayerState(seat).pawns) {
                    delete pawn.spaceId
                }
                to.recomputeRanks()
            },
            off,
            seat
        )
        const plan = planFlights(change)
        const plate = { kind: 'seat', playerId: seat, part: { part: 'discs' } }
        const [pawn] = rowOf(plan, 'pawns')
        expect(endAt(pawn)).toEqual(plate)
        // R-4.5 Only the marker of the rank it leaves counts, and it comes home after the pawn.
        const [marker] = rowOf(plan, 'markers')
        expect(marker.legs[0].at).toBeGreaterThan(pawn.legs[0].at + pawn.legs[0].duration)
        const home = marker.legs[marker.legs.length - 1]
        expect(plan.tallies).toEqual([
            expect.objectContaining({ cell: 'markers', change: 1, at: home.at + home.duration })
        ])

        const { from, to } = change
        const back = planDirectFlights({ from: to, to: from, undone: off, viewerId: seat })
        expect(rowOf(back, 'pawns')[0].from).toEqual(plate)

        const { animator } = rig()
        const { copies, timeline } = await played(animator, plan)
        const copy = copyOf(copies, animator.flights[0].id)
        timeline.time(pawn.legs[0].duration / 2)
        expect(copy.style.visibility).toBe('visible')
        timeline.time(pawn.legs[0].duration + 0.01)
        expect(copy.style.visibility).toBe('hidden')
    })

    it('S14 Contract, Animation plan: a pawn sent off stands over its neighbours, in its place, while they close up; one conquered or unfed does not', async () => {
        const table = await emptyTable()
        const { seat, host: game } = table
        game.edit((state) => addPawn(state, seat, 'knight', 'space.desert.3'))
        const leaves = (to: HydratedFeudumGameState) => {
            for (const pawn of to.getPlayerState(seat).pawns) {
                delete pawn.spaceId
            }
        }
        const off = actionOf(seat, ActionType.Migrate, { onto: 'off' })
        const plan = planFlights(changeFrom(table, leaves, off, seat))
        const [pawn] = rowOf(plan, 'pawns')

        const closing = 0.35
        const { animator, stage } = rig()
        const { copies, timeline } = await played(animator, plan, closing)
        const copy = copyOf(copies, animator.flights[0].id)
        const { x, y } = stage.locate(pawn.from)
        for (const time of [closing / 10, closing / 2, closing]) {
            timeline.time(time)
            expect(copy.style.visibility).toBe('visible')
            expect(placeOf(copy)).toEqual({ x, y })
            expect(stage.sourceOf(pawn.from).style.visibility).toBe('hidden')
        }
        timeline.time(closing + pawn.legs[0].duration / 2)
        expect(placeOf(copy)).not.toEqual({ x, y })

        const taken = planFlights(changeFrom(table, leaves, anAction(seat), seat))
        expect(rowOf(taken, 'pawns')[0].standsOver).toBeUndefined()
    })

    it('S14 S36 R-3.6 a pawn off the board flies home: its piece hides, a rose flash only if it lost', async () => {
        const table = await emptyTable()
        const { seat, host: game } = table
        game.edit((state) => addPawn(state, seat, 'knight', 'space.desert.3'))
        const leave = (to: HydratedFeudumGameState) => {
            for (const pawn of to.getPlayerState(seat).pawns) {
                delete pawn.spaceId
            }
        }
        const lost = planFlights(changeFrom(table, leave, anAction(seat)))
        const [home] = rowOf(lost, 'pawns')
        expect(home.from).toMatchObject({ kind: 'board', hide: true })
        expect(home.from).toHaveProperty('piece', expect.stringMatching(/^pawn:/))
        expect(endAt(home)).toMatchObject({ kind: 'seat', playerId: seat })
        expect(home.flash).toBeDefined()
        expect(home.legs[0].at).toBeGreaterThan(0)
        const migrate = actionOf(seat, ActionType.Migrate, { onto: 'off' })
        const [gone] = rowOf(planFlights(changeFrom(table, leave, migrate)), 'pawns')
        expect(gone.flash).toBeUndefined()
    })

    it('R-3.6 a lost pawn flashes a rose ring that fades in and out; the copy itself carries no filter', async () => {
        const table = await emptyTable()
        const { seat, host: game } = table
        game.edit((state) => addPawn(state, seat, 'knight', 'space.desert.3'))
        const plan = planFlights(
            changeFrom(
                table,
                (to) => {
                    for (const pawn of to.getPlayerState(seat).pawns) {
                        delete pawn.spaceId
                    }
                },
                anAction(seat)
            )
        )
        const { animator } = rig()
        const { copies, timeline } = await played(animator, plan)
        const flight = animator.flights.find(({ flash }) => flash)
        assertExists(flight?.flash, 'The pawn going home flashes')
        const copy = copyOf(copies, flight.id)
        const opacities: number[] = []
        for (const share of [0.1, 0.5, 0.9]) {
            timeline.time(flight.flash.at + share * flight.flash.duration)
            opacities.push(Number(copy.flash.style.opacity))
            // A CSS filter on a flying copy is slow on phones.
            expect(copy.style.filter).toBe('')
        }
        expect(opacities[1]).toBeCloseTo(1, 1)
        expect(opacities[0]).toBeLessThan(opacities[1])
        expect(opacities[2]).toBeLessThan(opacities[1])
        timeline.progress(1)
        expect(Number(copy.flash.style.opacity)).toBeCloseTo(0, 5)
    })

    it('R-4.5.3 Contract, Guild standings: a seat that takes a place loses its small marker as the full one sets out, and no other seat or guild does', async () => {
        const table = await emptyTable()
        const { seat, other } = table
        const taken = planFlights(
            changeFrom(table, (to) => setMaster(to, seat, 'monk'), anAction(seat))
        )
        const { animator, stage } = rig()
        const [small, elsewhere] = [new FakeSource(), new FakeSource()]
        stage.waiting.set(`monk:${seat}`, small)
        stage.waiting.set(`monk:${other}`, elsewhere)
        stage.waiting.set(`noble:${seat}`, elsewhere)
        const { timeline } = await played(animator, taken, 1)
        timeline.time(0.9)
        expect(small.style.visibility).not.toBe('hidden')
        timeline.progress(1)
        expect(small.style.visibility).toBe('hidden')
        expect(elsewhere.everHidden).toBe(false)
        animator.settle()
        expect(small.style.visibility).not.toBe('hidden')
    })

    it('R-4.1.2 a marker lands from its seat and one returned flies home; a swap of roles is the board’s (S37)', async () => {
        const table = await emptyTable()
        const { seat, other, host: game } = table
        const { id } = Spaces[0]
        const landing = planFlights(
            changeFrom(
                table,
                (to) => {
                    to.spaces[id].ruler = { playerId: seat, subject: false }
                    to.getPlayerState(seat).influenceSupply -= 1
                },
                anAction(seat)
            )
        )
        expect(rowOf(landing, 'markers')).toHaveLength(1)
        expect(rowOf(landing, 'markers')[0].from).toMatchObject({ kind: 'seat', playerId: seat })
        game.edit((state) => {
            state.spaces[id].ruler = { playerId: seat, subject: false }
            state.spaces[id].serf = { playerId: other }
        })
        const swapped = planFlights(
            changeFrom(
                table,
                (to) => {
                    to.spaces[id].ruler = { playerId: other, subject: false }
                    to.spaces[id].serf = { playerId: seat }
                },
                anAction(seat)
            )
        )
        expect(rowOf(swapped, 'markers')).toEqual([])
        const removed = planFlights(
            changeFrom(
                table,
                (to) => {
                    delete to.spaces[id].serf
                },
                anAction(seat)
            )
        )
        const [home] = rowOf(removed, 'markers')
        expect(home.from).toMatchObject({ piece: `marker:${id}:serf`, hide: true })
        expect(endAt(home)).toMatchObject({ kind: 'seat', playerId: other })
    })

    it('S44 R-1.3 markers leaving a Knight row fly home; the one onto the icon and those filling a row are the board’s', async () => {
        const table = await emptyTable()
        const { seat, host: game } = table
        game.edit((state) => {
            const own = seatKnightRow(state, seat)
            assertExists(own, 'R-1.4-H1 The seat has a row')
            own.row.markers = 3
        })
        const rowId = seatKnightRow(hydrated(game.state), seat)?.rowId
        assertExists(rowId, 'R-1.4-H1 The seat has a row')
        const left = planFlights(
            changeFrom(
                table,
                (to) => {
                    knightRow(to, rowId).markers = 0
                },
                anAction(seat)
            )
        )
        expect(rowOf(left, 'markers').map(({ from }) => 'piece' in from && from.piece)).toEqual([
            `knight:${rowId}:1`,
            `knight:${rowId}:2`,
            `knight:${rowId}:3`
        ])
        const filled = planFlights(
            changeFrom(
                table,
                (to) => {
                    knightRow(to, rowId).markers = 5
                },
                anAction(seat)
            )
        )
        expect(rowOf(filled, 'markers')).toEqual([])
    })

    it('S20 R-3.11.2 every good crosses, one after another: those to the space rest there, those to the seat land in it', async () => {
        const table = await emptyTable()
        const { seat } = table
        const { id } = Spaces[0]
        const change = changeFrom(
            table,
            (to) => {
                to.supply.haversack.food -= 7
                to.spaces[id].goods.food += 5
                to.getPlayerState(seat).goods.food += 2
            },
            anAction(seat)
        )
        const goods = rowOf(planFlights(change), 'goods')
        expect(goods).toHaveLength(7)
        expect(goods.every(({ face }) => face.kind === 'good' && face.good === 'food')).toBe(true)
        const ends = goods.map(endAt)
        expect(ends.filter(({ kind }) => kind === 'seat')).toHaveLength(2)
        const rests = ends.filter((end) => end.kind === 'board' && end.rests !== undefined)
        expect(rests).toHaveLength(5)
        const leaves = goods.map(({ legs }) => legs[0].at)
        expect(new Set(leaves).size).toBe(7)
    })

    it('R-4.10.2 sulfur for the barrel lands in the barrel (S1)', async () => {
        const table = await emptyTable()
        const { seat } = table
        const goods = rowOf(
            planFlights(
                changeFrom(
                    table,
                    (to) => {
                        to.supply.haversack.sulfur -= 1
                        to.getPlayerState(seat).barrel += 1
                    },
                    anAction(seat)
                )
            ),
            'goods'
        )
        expect(goods).toHaveLength(1)
        expect(endAt(goods[0])).toMatchObject({ kind: 'seat', part: { part: 'barrel' } })
    })

    it('R-3.3 the pouch’s good flies once it is public, and only then: a draft reaches no plan', async () => {
        const table = await emptyTable()
        const { seat, host: game } = table
        game.edit((state) => {
            state.getPlayerState(seat).goods.sulfur = 1
        })
        const goods = rowOf(
            planFlights(
                changeFrom(
                    table,
                    (to) => {
                        const player = to.getPlayerState(seat)
                        player.goods.sulfur = 0
                        player.pouch = 'sulfur'
                    },
                    anAction(seat)
                )
            ),
            'goods'
        )
        expect(goods).toHaveLength(1)
        expect(goods[0].from).toMatchObject({
            kind: 'seat',
            part: { part: 'good', good: 'sulfur' }
        })
        expect(endAt(goods[0])).toMatchObject({ kind: 'seat', part: { part: 'pouch' } })
    })

    it('R-3.3 R-3.1-H1 a seat’s own hand draft reaches no plan while another seat finalises', async () => {
        host = new FeudumHost(3)
        await host.playStartingGoods()
        await host.playStartingPawns()
        const [first, second] = host.order
        host.edit((state) => {
            returnGoods(state, first)
            giveGood(state, first, 'sulfur')
        })
        const session = await host.openSeat(first)
        session.flightAnimator.useStage(new FakeStage())
        const planned = vi.spyOn(session.flightAnimator, 'plan')
        for (const kind of ['move', 'tax', 'guild', 'explore'] as const) {
            session.toggleHandCard(kind)
        }
        session.pressSulfur()
        flushSync()
        expect(session.hand.hand.pouchGood).toBe('sulfur')

        await host.send(second, {
            type: ActionType.FinaliseHand,
            revealsInfo: true,
            cards: ['move', 'tax', 'guild', 'explore']
        })
        await settled(session)

        expect(planned).toHaveBeenCalled()
        const ends = planned.mock.results.flatMap((result) =>
            result.type === 'return'
                ? result.value.flights.flatMap((flight) => [
                      flight.from,
                      ...flight.legs.map(({ to }) => to)
                  ])
                : []
        )
        expect(ends.filter((end) => end.kind === 'seat' && end.playerId === first)).toEqual([])
        expect(session.hand.hand.pouchGood).toBe('sulfur')
    })

    it('R-4.6.2 coin goes to the members in the payment’s order, then the charity', async () => {
        const table = await emptyTable()
        const { seat, other, host: game } = table
        const payer = game.order.find((id) => id !== seat && id !== other) ?? seat
        game.edit((state) => {
            state.getPlayerState(payer).shillings = 10
        })
        const coins = rowOf(
            planFlights(
                changeFrom(
                    table,
                    (to) => {
                        to.getPlayerState(payer).shillings = 7
                        to.getPlayerState(other).shillings += 1
                        to.getPlayerState(seat).shillings += 1
                        to.guilds.farmer.purse += 1
                    },
                    actionOf(payer, ActionType.GuildAction, {
                        guildId: 'farmer',
                        fn: 'trade',
                        params: {},
                        metadata: {
                            payment: {
                                members: [
                                    { playerId: seat, amount: 1 },
                                    { playerId: other, amount: 1 }
                                ]
                            }
                        }
                    })
                )
            ),
            'shillings'
        )
        expect(coins.map(({ from }) => 'playerId' in from && from.playerId)).toEqual([
            payer,
            payer,
            payer
        ])
        expect(
            coins
                .map(endAt)
                .map((end) => ('playerId' in end ? end.playerId : 'piece' in end && end.piece))
        ).toEqual([seat, other, 'purse'])
    })

    it('R-3.16.3, R-4.6.5 a Farmer push at a Feast: the master’s share of the purse flies to the feasting seat, not the master', async () => {
        const { host: game, seat } = await fixtureNamed('guild-feast-farmer-push').build()
        host = game
        const [master] = game.order
        assertExists(master, 'The Farmer master sits first')
        const from = hydrated(game.state)
        await game.send(seat, {
            type: ActionType.Feast,
            spaceId: 'space.desert.3',
            opponentId: master,
            guildId: 'farmer',
            params: { goods: ['iron', 'iron', 'wood'], count: 'rows' }
        })
        const action = game.actions.at(-1)
        assertExists(action, 'The Feast is sent')
        const coins = rowOf(planFlights({ from, to: hydrated(game.state), action }), 'shillings')
        expect(coins.map((coin) => coin.from)).toEqual([
            expect.objectContaining({ kind: 'board', piece: 'purse' })
        ])
        expect(coins.map(endAt)).toEqual([
            expect.objectContaining({ kind: 'seat', playerId: seat })
        ])
    })

    it('R-4.6.2 the payer’s own share as master flies out to its marker and back, in its turn', async () => {
        const table = await emptyTable()
        const { other, host: game } = table
        const payer = game.order.find((id) => id !== table.seat && id !== other) ?? table.seat
        game.edit((state) => {
            state.getPlayerState(payer).shillings = 10
            setMaster(state, payer, 'merchant')
        })
        const coins = rowOf(
            planFlights(
                changeFrom(
                    table,
                    (to) => {
                        to.getPlayerState(payer).shillings = 8
                        to.getPlayerState(other).shillings += 1
                        to.guilds.farmer.purse += 1
                    },
                    actionOf(payer, ActionType.GuildAction, {
                        guildId: 'merchant',
                        fn: 'trade',
                        params: {},
                        metadata: {
                            payment: {
                                members: [
                                    { playerId: payer, amount: 1 },
                                    { playerId: other, amount: 1 }
                                ]
                            }
                        }
                    })
                )
            ),
            'shillings'
        )
        const [own, ...rest] = coins
        assertExists(own, 'The own share flies')
        expect(own.from).toMatchObject({ kind: 'seat', playerId: payer })
        expect(own.legs.map(({ to }) => to.kind)).toEqual(['board', 'seat'])
        expect(own.legs[1]?.to).toMatchObject({ kind: 'seat', playerId: payer })
        expect(own.legs[0]?.to).toMatchObject({ piece: 'rank:guild.merchant.track.master' })
        expect(
            rest
                .map(endAt)
                .map((end) => ('playerId' in end ? end.playerId : 'piece' in end && end.piece))
        ).toEqual([other, 'purse'])
    })

    it('R-4.3 a tile flies from its stack to the seat, turning to its landscape (S15)', async () => {
        const table = await emptyTable()
        const { seat, host: game } = table
        const state = hydrated(game.state)
        const region = 'desert'
        const tileId = state.regionStacks[region][0]
        const [tile] = rowOf(
            planFlights(
                changeFrom(
                    table,
                    (to) => {
                        to.regionStacks[region].shift()
                        to.getPlayerState(seat).regionTiles.push(tileId)
                    },
                    anAction(seat)
                )
            ),
            'tiles'
        )
        expect(tile.from).toMatchObject({ kind: 'board', piece: `stack:${region}`, hide: false })
        expect(tile.face).toMatchObject({ kind: 'tile', faceShown: false })
        expect(tile.legs[0].turnTo).toMatchObject({ kind: 'tile', faceShown: true })
        expect(endAt(tile)).toMatchObject({ kind: 'seat', part: { part: 'tile', tileId } })
    })

    it('R-4.3 a landscape lies on its space as it was held, its landscape up; a spent tile fades (S17)', async () => {
        const table = await emptyTable()
        const { seat, host: game } = table
        const tileId = hydrated(game.state).regionStacks.desert[0]
        const { id } = Spaces[0]
        game.edit((state) => {
            state.regionStacks.desert.shift()
            state.getPlayerState(seat).regionTiles.push(tileId)
        })
        const [lands] = rowOf(
            planFlights(
                changeFrom(
                    table,
                    (to) => {
                        to.getPlayerState(seat).regionTiles = []
                        to.spaces[id].landscape = { tileId, amount: 3 }
                    },
                    anAction(seat)
                )
            ),
            'tiles'
        )
        expect(lands.face).toMatchObject({ faceShown: true })
        expect(lands.legs[0].turnTo).toBeUndefined()
        const [spent] = rowOf(
            planFlights(
                changeFrom(
                    table,
                    (to) => {
                        to.getPlayerState(seat).regionTiles = []
                        to.tilesOutOfGame.push(tileId)
                    },
                    anAction(seat)
                )
            ),
            'tiles'
        )
        expect(spent.legs[0].fade).toBe(true)
    })

    it('R-5-H1 a seal flips where it lies, then moves as a bead (S46); a bead back turns to its seal side (S20)', async () => {
        const table = await emptyTable()
        const { seat, host: game } = table
        const sealId: SealId = Seals[0].id
        const flipped = rowOf(
            planFlights(
                changeFrom(
                    table,
                    (to) => {
                        to.supply.sealPileCount -= 1
                        to.getPlayerState(seat).beads.push(sealId)
                    },
                    anAction(seat)
                )
            ),
            'seals'
        )
        expect(flipped[0].face).toEqual({ kind: 'seal' })
        expect(flipped[0].legs[0].turnTo).toMatchObject({ kind: 'bead' })
        expect(endAt(flipped[0])).toMatchObject({ kind: 'seat', part: { part: 'bead' } })
        game.edit((state) => {
            state.getPlayerState(seat).beads.push(sealId)
        })
        const back = rowOf(
            planFlights(
                changeFrom(
                    table,
                    (to) => {
                        const player = to.getPlayerState(seat)
                        player.beads = []
                        player.sealCount += 1
                    },
                    anAction(seat)
                )
            ),
            'seals'
        )
        expect(back[0].face).toMatchObject({ kind: 'bead' })
        expect(back[0].legs[0].turnTo).toEqual({ kind: 'seal' })
        expect(endAt(back[0])).toMatchObject({ kind: 'seat', part: { part: 'seals' } })
    })

    it('R-3.14.2 a seal taken back flies from under its marker to the seat (S39); one going under is the board’s', async () => {
        const table = await emptyTable()
        const { seat, host: game } = table
        const { id } = Spaces[0]
        game.edit((state) => {
            state.spaces[id].serf = { playerId: seat, immune: true }
        })
        const [back] = rowOf(
            planFlights(
                changeFrom(
                    table,
                    (to) => {
                        to.spaces[id].serf = { playerId: seat }
                        to.getPlayerState(seat).sealCount += 1
                    },
                    anAction(seat)
                )
            ),
            'seals'
        )
        expect(back.face).toEqual({ kind: 'seal' })
        expect(back.from).toMatchObject({ kind: 'board' })
        expect(endAt(back)).toMatchObject({ kind: 'seat', playerId: seat })
        game.edit((state) => {
            state.spaces[id].serf = { playerId: seat }
            state.getPlayerState(seat).sealCount = 1
        })
        const under = planFlights(
            changeFrom(
                table,
                (to) => {
                    to.spaces[id].serf = { playerId: seat, immune: true }
                    to.getPlayerState(seat).sealCount = 0
                },
                anAction(seat)
            )
        )
        expect(rowOf(under, 'seals')).toEqual([])
    })

    it('R-3.2 rows run in the scenarios’ order: pawn then marker (S2), tile then goods (S17), goods then the unfed pawn (S53)', async () => {
        const table = await emptyTable()
        const { seat, host: game } = table
        const tileId = hydrated(game.state).regionStacks.desert[0]
        const { id } = Spaces[0]
        game.edit((state) => {
            addPawn(state, seat, 'farmer', 'space.desert.1')
            state.getPlayerState(seat).goods.food = 1
        })
        const plan = planFlights(
            changeFrom(
                table,
                (to) => {
                    const player = to.getPlayerState(seat)
                    const standing = player.pawns.find(({ spaceId }) => spaceId)
                    addPawn(to, seat, 'knight', 'space.desert.3')
                    if (standing) {
                        delete standing.spaceId
                    }
                    to.spaces[id].ruler = { playerId: seat, subject: false }
                    to.regionStacks.desert.shift()
                    player.regionTiles.push(tileId)
                    player.goods.food = 0
                    to.supply.haversack.food += 1
                },
                anAction(seat)
            )
        )
        const first = (row: Flight['row'], which = 0) => {
            const flight = rowOf(plan, row)[which]
            return flight.flash?.at ?? flight.legs[0].at
        }
        expect(first('pawns')).toBe(0)
        expect(first('markers')).toBeGreaterThan(first('pawns'))
        expect(first('tiles')).toBeGreaterThan(first('markers'))
        expect(first('goods')).toBeGreaterThan(first('tiles'))
        const home = rowOf(plan, 'pawns').find(({ flash }) => flash)
        expect(home?.flash?.at).toBeGreaterThan(first('goods'))
    })

    it("R-3.2 room for what crosses the wrapper (S15, S36) comes after the board's own motion", async () => {
        const table = await emptyTable()
        const { seat } = table
        const change = changeFrom(
            table,
            (to) => {
                to.getPlayerState(seat).score += 3
            },
            anAction(seat)
        )
        const action = anAction(seat)
        const alone = planBoardMotion({ from: change.from, to: change.to, action })
        const roomed = planBoardMotion({
            from: change.from,
            to: change.to,
            action,
            flightRoom: 1.5
        })
        expect(roomed.flightsAt).toBe(alone.flightsAt)
        expect(roomed.motions).toEqual(alone.motions)
    })

    it('R-3.15.2 Déjà Vu: the saltpeter flies from the seat into the card it replays', async () => {
        const table = await emptyTable()
        const { seat } = table
        table.host.edit((state) => {
            state.getPlayerState(seat).goods.saltpeter += 1
        })
        const change = changeFrom(
            table,
            (to) => {
                const player = to.getPlayerState(seat)
                player.goods.saltpeter -= 1
                player.played.push({
                    kind: 'repeat',
                    use: 'regular',
                    replayedKind: 'explore',
                    dejaVu: true
                })
            },
            actionOf(seat, ActionType.Explore, { asRepeat: 'deja-vu' })
        )
        const [paid] = rowOf(planFlights(change), 'goods')
        expect(paid.face).toEqual({ kind: 'good', good: 'saltpeter' })
        expect(paid.from).toMatchObject({ kind: 'seat', playerId: seat })
        expect(endAt(paid)).toEqual({ kind: 'played', playerId: seat, card: 'explore' })
    })

    it('R-6 the table draws no score ring: each score change flies to its seat’s score, the board slides no disc', async () => {
        const table = await emptyTable()
        const { seat, other } = table
        const change = changeFrom(
            table,
            (to) => {
                to.getPlayerState(seat).score += 3
                to.getPlayerState(other).score -= 2
            },
            anAction(seat)
        )
        const scores = rowOf(planFlights(change), 'score')
        expect(scores.map(({ face }) => face)).toEqual([
            { kind: 'score', playerId: seat, change: 3 },
            { kind: 'score', playerId: other, change: -2 }
        ])
        for (const flight of scores) {
            expect(flight.from).toMatchObject({ kind: 'table' })
            expect(endAt(flight)).toEqual({
                kind: 'seat',
                playerId: flight.face.kind === 'score' ? flight.face.playerId : '',
                part: { part: 'score' }
            })
        }
        expect(rowOf(planDirectFlights(change), 'score')).toHaveLength(2)

        // R-3.14.1 Defend in turn: its +1 leaves from the played card, every seat seeing the same.
        const defend = changeFrom(
            table,
            (to) => {
                to.getPlayerState(seat).score += 1
            },
            actionOf(seat, ActionType.PlayDefend)
        )
        const [scored] = rowOf(planFlights(defend), 'score')
        expect(scored.from).toEqual({ kind: 'played', playerId: seat, card: 'defend' })
        expect(endAt(scored)).toEqual({ kind: 'seat', playerId: seat, part: { part: 'score' } })

        const action = anAction(seat)
        const board = planBoardMotion({ from: change.from, to: change.to, action })
        expect(
            board.motions.some(
                ({ target }) => 'piece' in target && target.piece.startsWith('score:')
            )
        ).toBe(false)
    })
})

/** R-3.10.1 */
async function realExplore() {
    const table = await seatedAtCards(['explore', 'tax'], (state, { seat }) => {
        placeMarker(state, seat, emptySpace(state, 'outpost'))
        buildFeudum(state, seat, emptySpace(state, 'farm'))
        state.recomputeRanks()
        returnGoods(state, seat)
    })
    host = table.host
    const { seat, other, session } = table
    const otherSession = await table.host.openSeat(other)
    for (const one of [session, otherSession]) {
        one.flightAnimator.useStage(new FakeStage())
    }
    const drawer = vi.spyOn(session.flightAnimator, 'plan')
    const onlooker = vi.spyOn(otherSession.flightAnimator, 'plan')
    const before = table.host.state
    await table.host.send(seat, { type: ActionType.Explore, revealsInfo: true })
    await settled(session)
    await settled(otherSession)
    const drawn = hydrated(table.host.state).getPlayerState(seat).writsDrawn
    assertExists(drawn, 'R-3.10.1 The Explore draws writs')
    return { ...table, otherSession, before, drawer, onlooker, drawn }
}

function writsIn(plan: FlightPlan) {
    return rowOf(plan, 'writs')
}

function noFaces(plan: FlightPlan) {
    return plan.flights.map(({ face, legs, ...rest }) => ({
        ...rest,
        face: face.kind === 'writ' ? 'writ' : face,
        legs: legs.map(({ turnTo: _turnTo, ...leg }) => leg)
    }))
}

function planOf(spy: MockInstance<FlightAnimator['plan']>): FlightPlan {
    const plan = spy.mock.results.at(-1)?.value
    if (!plan) {
        throw new Error('The session planned its flights')
    }
    return plan
}

describe('R-5.3 what a flying copy shows, seat by seat', () => {
    it('R-3.10.1 R-5.3 a drawn writ flies face up to its drawer alone (S50 row): the plan of another seat holds no id', async () => {
        const { drawer, onlooker, drawn, seat, other } = await realExplore()
        expect(drawn.length).toBeGreaterThan(0)
        expect(drawer.mock.lastCall?.[0].viewerId).toBe(seat)
        expect(onlooker.mock.lastCall?.[0].viewerId).toBe(other)
        const mine = writsIn(planOf(drawer))
        expect(mine.map(({ face }) => face)).toEqual(
            drawn.map((writId) => ({ kind: 'writ', faceShown: true, writId }))
        )
        const theirs = writsIn(planOf(onlooker))
        expect(theirs).toHaveLength(mine.length)
        expect(theirs.every(({ face }) => face.kind === 'writ' && !face.faceShown)).toBe(true)
        const text = JSON.stringify(theirs)
        for (const writId of drawn) {
            expect(text).not.toContain(writId)
        }
        const beats = (plan: FlightPlan) =>
            noFaces(plan).map(({ legs }) => legs.map(({ at, duration }) => ({ at, duration })))
        expect(beats(planOf(drawer))).toEqual(beats(planOf(onlooker)))
        expect(mine.map(({ legs }) => legs.at(-1)?.to)).toEqual(
            drawn.map((writId) => ({ kind: 'offer', playerId: seat, writId, hide: true }))
        )
    })

    it('R-5.3 a spectator’s projection names no writ, and its plan draws only backs', async () => {
        const table = await seatedAtCards(['explore', 'tax'], (state, { seat }) => {
            placeMarker(state, seat, emptySpace(state, 'outpost'))
            buildFeudum(state, seat, emptySpace(state, 'farm'))
            state.recomputeRanks()
            returnGoods(state, seat)
        })
        host = table.host
        const { seat } = table
        const { currentState: fromState } = table.host.projected({ kind: 'spectator' })
        await table.host.send(seat, { type: ActionType.Explore, revealsInfo: true })
        const { currentState: toState, actions } = table.host.projected({
            kind: 'spectator'
        })
        const action = actions.at(-1)
        expect(JSON.stringify(action)).not.toContain('"writ.')
        const plan = planFlights({
            from: new HydratedFeudumGameState(fromState),
            to: new HydratedFeudumGameState(toState),
            action
        })
        const writs = writsIn(plan)
        expect(writs.length).toBeGreaterThan(0)
        expect(writs.every(({ face }) => face.kind === 'writ' && !face.faceShown)).toBe(true)
    })

    it('R-5.3 even an Action holding every field draws a back for another seat, or no seat at all', async () => {
        const table = await emptyTable()
        const { seat, other } = table
        const writId: WritId = RoyalWrits[0].id
        const change = changeFrom(table, (to) => {
            to.flow.writDraw = {
                drawnCount: 1,
                keep: 1,
                source: 'explore',
                shovelsOffered: false
            }
            to.getPlayerState(seat).writsDrawn = []
        })
        const action = actionOf(seat, ActionType.Explore, {
            metadata: { drawnCount: 1, keep: 1, drawnWritIds: [writId] }
        })
        expect(writsIn(planFlights({ ...change, action, viewerId: seat }))[0].face).toEqual({
            kind: 'writ',
            faceShown: true,
            writId
        })
        for (const viewerId of [other, undefined]) {
            const [flight] = writsIn(planFlights({ ...change, action, viewerId }))
            expect(flight.face).toEqual({ kind: 'writ', faceShown: false })
            expect(JSON.stringify(flight)).not.toContain(writId)
        }
    })

    it('R-4.4.1 R-4.4-H3 a keep: kept writs show their faces to the keeper alone, the rest go under as backs for all', async () => {
        const table = await emptyTable()
        const { seat, other } = table
        const keep: readonly WritId[] = [RoyalWrits[0].id]
        const under: WritId = RoyalWrits[1].id
        const change = changeFrom(table, (to) => {
            to.getPlayerState(seat).writCount += 1
        })
        const action = actionOf(seat, ActionType.KeepWrits, {
            keep,
            metadata: { keptCount: 1, returnedCount: 2, returned: [{ writId: under, slot: 0 }] }
        })
        const mine = writsIn(planFlights({ ...change, action, viewerId: seat }))
        expect(mine[0].face).toEqual({ kind: 'writ', faceShown: true, writId: keep[0] })
        expect(mine[0].from).toMatchObject({ kind: 'offer', writId: keep[0], hide: true })
        expect(mine.slice(1).map(({ face }) => face)).toEqual([
            { kind: 'writ', faceShown: false },
            { kind: 'writ', faceShown: false }
        ])
        const theirs = writsIn(planFlights({ ...change, action, viewerId: other }))
        expect(theirs.map(({ face }) => face)).toEqual([
            { kind: 'writ', faceShown: false },
            { kind: 'writ', faceShown: false },
            { kind: 'writ', faceShown: false }
        ])
        expect(JSON.stringify(theirs)).not.toContain(keep[0])
        expect(JSON.stringify(mine)).not.toContain(under)
        expect(
            noFaces(planFlights({ ...change, action, viewerId: seat })).map(({ legs }) => legs)
        ).toEqual(
            noFaces(planFlights({ ...change, action, viewerId: other })).map(({ legs }) => legs)
        )
    })

    it('R-4.4.1 Contract, Animation plan: a keep flies only the writs its press has still to move', async () => {
        const { drawn, seat, session, ...table } = await realExplore()
        const [kept, ...others] = drawn
        const plan = vi.spyOn(session.flightAnimator, 'plan')
        await session.pressWrit(kept)
        await settled(session)
        const change = plan.mock.calls
            .map(([one]) => one)
            .find(({ action }) => action?.type === ActionType.KeepWrits)
        assertExists(change, 'R-4.4.1 The keep was sent')
        expect(change.moving).toEqual(drawn)
        expect(writsIn(planFlights(change)).map(({ face }) => face)).toEqual(
            drawn.map((writId) => ({ kind: 'writ', faceShown: true, writId }))
        )
        expect(writsIn(planFlights({ ...change, moving: others })).map(({ face }) => face)).toEqual(
            others.map((writId) => ({ kind: 'writ', faceShown: true, writId }))
        )
        expect(writsIn(planFlights({ ...change, moving: [] }))).toEqual([])
        expect(table.otherSession.writFan).toBeUndefined()
        expect(seat).toBe(change.action?.playerId)
    })

    it('R-4.4.2 R-5.3 a played writ is public: face up over the table for every other seat, then under, and turned over in its own seat’s hand (S50)', async () => {
        const table = await emptyTable()
        const { seat, other } = table
        const writId: WritId = RoyalWrits[0].id
        const change = changeFrom(table, (to) => {
            to.getPlayerState(seat).writCount -= 1
        })
        const action = actionOf(seat, ActionType.PlayMandate, { writId })
        for (const viewerId of [seat, other, undefined]) {
            const writs = writsIn(planFlights({ ...change, action, viewerId }))
            expect(writs).toHaveLength(1)
            expect(writs[0].face).toEqual({ kind: 'writ', faceShown: true, writId })
            const [first, second] = writs[0].legs
            expect(writs[0].legs.slice(1).map(({ to }) => to)).toEqual(UnderTheDeck)
            if (viewerId === seat) {
                expect(first.to).toEqual({ kind: 'raised', playerId: seat, writId })
                expect(first.turnTo).toEqual({ kind: 'writ', faceShown: false })
            } else {
                expect(first.to).toEqual({ kind: 'table' })
                expect(second.at).toBeGreaterThan(first.at + first.duration)
            }
        }
    })

    it("R-4.4.2 a played mandate's goods fly into its writ, its shillings out of it to the seat, then the writ goes under", async () => {
        const table = await emptyTable()
        const { seat, other, host: game } = table
        const writId: WritId = 'writ.mandate.5'
        game.edit((state) => {
            holdWrit(state, seat, writId)
            state.getPlayerState(seat).goods.food += 1
            state.supply.haversack.food -= 1
        })
        const change = changeFrom(table, (to) => {
            const player = to.getPlayerState(seat)
            player.writCount -= 1
            player.goods.food -= 1
            to.supply.haversack.food += 1
            player.shillings += 3
            to.supply.shillings -= 3
        })
        const action = actionOf(seat, ActionType.PlayMandate, {
            writId,
            alternative: 'writ.mandate.5.alt.1'
        })
        const named = { kind: 'seat', playerId: seat, part: { part: 'writ', writId } }
        const half = halfKey({ alternative: 'writ.mandate.5.alt.1' })
        for (const viewerId of [seat, other, undefined]) {
            const atTheWrit =
                viewerId === seat ? { kind: 'raised', playerId: seat, writId, half } : named
            const plan = planFlights({ ...change, action, viewerId })
            const goods = rowOf(plan, 'goods')
            expect(goods).toHaveLength(1)
            const [food] = goods
            expect(food.from).toMatchObject({ kind: 'seat', playerId: seat })
            expect(endAt(food)).toEqual(atTheWrit)
            const coins = rowOf(plan, 'shillings')
            expect(coins.length).toBeGreaterThan(0)
            for (const coin of coins) {
                expect(coin.from).toEqual(atTheWrit)
                expect(endAt(coin)).toMatchObject({ kind: 'seat', playerId: seat })
            }
            const [writ] = writsIn(plan)
            expect(writ.legs[0].at).toBeGreaterThan(coins[0].legs[0].at)
            expect(writ.from).toMatchObject(
                viewerId === seat ? { kind: 'raised', writId, hide: true } : named
            )
            expect(writ.legs.slice(-2).map(({ to }) => to)).toEqual(UnderTheDeck)
        }
    })

    it('R-4.4.4 a discarded writ goes under face down: its back flies from the seat to the deck, the same whichever writ, and its own seat sees it turn over (S52)', async () => {
        const table = await emptyTable()
        const { seat, other } = table
        const writId: WritId = RoyalWrits[0].id
        const change = changeFrom(table, (to) => {
            to.getPlayerState(seat).writCount -= 1
        })
        const seenBy = (viewerId: string | undefined, discarded: WritId) =>
            writsIn(
                planFlights({
                    ...change,
                    action: actionOf(seat, ActionType.DiscardWrit, { writId: discarded }),
                    viewerId
                })
            )
        const plans = [other, undefined].map((viewerId) => seenBy(viewerId, writId))
        for (const writs of plans) {
            expect(writs).toHaveLength(1)
            expect(writs[0].face).toEqual({ kind: 'writ', faceShown: false })
            expect(writs[0].from).toMatchObject({ kind: 'seat', playerId: seat })
            expect(writs[0].legs.map(({ to }) => to)).toEqual(UnderTheDeck)
            expect(writs[0].legs.some(({ turnTo }) => turnTo)).toBe(false)
            expect(JSON.stringify(writs)).not.toContain(writId)
        }
        expect(plans[1]).toEqual(plans[0])
        expect(seenBy(other, RoyalWrits[1].id)).toEqual(plans[0])

        const [own, ...more] = seenBy(seat, writId)
        expect(more).toEqual([])
        const raised = { kind: 'raised', playerId: seat, writId }
        expect(own.from).toEqual({ ...raised, hide: true })
        expect(own.legs.map(({ to }) => to)).toEqual([raised, ...UnderTheDeck])
        expect(own.legs[0].turnTo).toEqual({ kind: 'writ', faceShown: false })
    })

    it('R-4.4-H5 on a shared screen a writ of the seat whose writs lie open turns over there; one of a third seat goes as a back', async () => {
        const table = await emptyTable()
        const { seat, other } = table
        const writId: WritId = RoyalWrits[0].id
        const change = changeFrom(table, (to) => {
            to.getPlayerState(other).writCount -= 1
        })
        const seenWith = (openSeat?: string) =>
            writsIn(
                planFlights({
                    ...change,
                    action: actionOf(other, ActionType.DiscardWrit, { writId }),
                    viewerId: seat,
                    ...(openSeat ? { openSeat } : {})
                })
            )
        const [own] = seenWith(other)
        expect(own.face).toEqual({ kind: 'writ', faceShown: true, writId })
        expect(own.from).toMatchObject({ kind: 'raised', playerId: other, writId })
        for (const openSeat of [undefined, 'third']) {
            expect(JSON.stringify(seenWith(openSeat))).not.toContain(writId)
        }
    })

    it('R-4.4.3 a charter sealed at game end flies nothing: not its writ, not its seal', async () => {
        const table = await emptyTable()
        const { seat, host: game } = table
        game.edit((state) => {
            const player = state.getPlayerState(seat)
            player.sealCount = 1
            player.writCount = 1
        })
        const plan = planFlights(
            changeFrom(
                table,
                (to) => {
                    const player = to.getPlayerState(seat)
                    player.sealCount = 0
                    player.sealedCharterCount = 1
                },
                actionOf(seat, ActionType.ScoreGame)
            )
        )
        expect(plan.flights).toEqual([])
    })

    it('R-6.2 every stage sends one sum a seat it pays straight to that seat’s score', async () => {
        const table = await emptyTable()
        const { seat, other } = table
        const rowOf = (
            playerId: string,
            voyage: number,
            shillings: number,
            charters: readonly number[]
        ) => ({
            playerId,
            voyage: { vp: voyage },
            largeEmpire: { sets: 0, outposts: 0, farms: 0, towns: 0, feudums: 0, vp: 1 },
            shillings: { held: shillings * 3, vp: shillings },
            charters: charters.map((vp, index) => ({ writId: Charters[index].id, vp })),
            total: voyage + shillings + 1 + charters.reduce((all, vp) => all + vp, 0),
            score: 40 + voyage
        })
        const { flights } = planFlights(
            changeFrom(
                table,
                () => {},
                actionOf(seat, ActionType.ScoreGame, {
                    metadata: {
                        sheet: [rowOf(seat, 7, 0, [5, 5]), rowOf(other, 0, 2, [0])],
                        winners: [seat]
                    }
                })
            )
        )
        expect(flights.map(({ face }) => face)).toEqual([
            { kind: 'sum', playerId: seat, vp: 7 },
            { kind: 'sum', playerId: seat, vp: 1 },
            { kind: 'sum', playerId: other, vp: 1 },
            { kind: 'sum', playerId: other, vp: 2 },
            { kind: 'sum', playerId: seat, vp: 10 }
        ])
        for (const { from, legs } of flights) {
            expect(from.kind).toBe('stage')
            expect(legs).toMatchObject([
                { to: { kind: 'seat', part: { part: 'score' } }, arc: false }
            ])
        }
    })

    it('R-3.5 R-5.3 a Defend, a hand, writs held, charters and a pouch draft change nothing: every seat’s plan is the same', async () => {
        const table = await emptyTable()
        const { seat, other, host: game } = table
        const { id } = Spaces[0]
        const edit = (to: HydratedFeudumGameState) => {
            to.spaces[id].ruler = { playerId: seat, subject: false }
            to.getPlayerState(seat).shillings += 2
        }
        const plain = planFlights(changeFrom(table, edit, anAction(seat), seat))
        game.edit((state) => {
            state.getPlayerState(other).hand = ['defend']
            holdWrit(state, other, RoyalWrits[0].id)
            holdWrit(state, other, RoyalWrits[1].id)
        })
        const holding = planFlights(changeFrom(table, edit, anAction(seat), seat))
        expect(holding).toEqual(plain)
        const asOther = planFlights(changeFrom(table, edit, anAction(seat), other))
        expect(asOther.flights).toEqual(plain.flights)
        expect(asOther.tallies).toEqual([])
    })

    it('R-5-H1 R-5.3 the plan reads nothing a seat may not know: every hidden field is a trap', async () => {
        const table = await emptyTable()
        const { seat } = table
        const change = changeFrom(
            table,
            (to) => {
                to.supply.haversack.food -= 1
                to.getPlayerState(seat).goods.food += 1
                to.getPlayerState(seat).sealCount += 1
                to.supply.sealPileCount -= 1
                to.flow.writDraw = {
                    drawnCount: 2,
                    keep: 1,
                    source: 'explore',
                    shovelsOffered: false
                }
                to.getPlayerState(seat).writsDrawn = []
                to.getPlayerState(seat).writCount += 1
            },
            actionOf(seat, ActionType.Explore, {
                metadata: { drawnCount: 2, keep: 1, drawnWritIds: [] }
            }),
            'nobody'
        )
        const trapped: string[] = []
        for (const state of [change.from, change.to]) {
            for (const player of state.players) {
                for (const name of ['hand', 'writs', 'sealedCharters', 'deckKnowledge']) {
                    Object.defineProperty(player, name, {
                        get() {
                            trapped.push(name)
                            return undefined
                        }
                    })
                }
            }
            Object.defineProperty(state, 'vault', {
                get() {
                    trapped.push('vault')
                    return undefined
                }
            })
            if (state.flow.writDraw) {
                Object.defineProperty(state.flow.writDraw, 'drawn', {
                    get() {
                        trapped.push('drawn')
                        return undefined
                    }
                })
            }
        }
        planFlights(change)
        planDirectFlights(change)
        expect(trapped).toEqual([])
    })

    it('R-4.6-H2 a hidden bead draw: both candidates lift alike, and the outcome changes where one settles and nothing else', async () => {
        const table = await emptyTable()
        const { seat, host: game } = table
        const rosary = [Seals[0].id, Seals[Seals.length - 1].id]
        game.edit((state) => {
            state.guilds.monk.rosary = rosary
        })
        const candidates = hiddenBeadCandidates(hydrated(game.state))
        if (!candidates) {
            throw new Error('The rosary offers two candidates')
        }
        const drawing = (bead: SealId) =>
            rowOf(
                planFlights(
                    changeFrom(
                        table,
                        (to) => {
                            to.guilds.monk.rosary = to.guilds.monk.rosary.filter(
                                (one) => one !== bead
                            )
                            to.getPlayerState(seat).beads.push(bead)
                        },
                        anAction(seat)
                    )
                ),
                'seals'
            )
        const high = drawing(candidates.high)
        const low = drawing(candidates.low)
        const timing = (flights: readonly Flight[]) =>
            flights.map(({ legs }) => legs.map(({ at, duration }) => ({ at, duration })))
        expect(high).toHaveLength(2)
        expect(timing(high)).toEqual(timing(low))
        const lifts = (flights: readonly Flight[]) =>
            flights.map(({ face, from, legs }) => ({ face, from, lift: legs[0].to }))
        expect(lifts(high)).toEqual(lifts(low))
        const rise = (flight: Flight) => {
            const { from } = flight
            const lift = flight.legs[0].to
            return from.kind === 'board' && lift.kind === 'board'
                ? from.point.y - lift.point.y
                : NaN
        }
        expect(rise(high[0])).toBeGreaterThan(0)
        expect(rise(high[1])).toBe(rise(high[0]))
        const settles = (flights: readonly Flight[]) =>
            flights
                .map(endAt)
                .map(({ kind }) => kind)
                .toSorted()
        expect(settles(high)).toEqual(['board', 'seat'])
    })
})

describe('a copy on the layer', () => {
    async function sceneWithSource() {
        const table = await emptyTable()
        const { seat, host: game } = table
        game.edit((state) => addPawn(state, seat, 'knight', 'space.desert.3'))
        return planFlights(
            changeFrom(
                table,
                (to) => {
                    for (const pawn of to.getPlayerState(seat).pawns) {
                        delete pawn.spaceId
                    }
                },
                actionOf(seat, ActionType.Migrate, { onto: 'off' })
            )
        )
    }

    it('R-3.6 the source hides the moment the copy leaves, and stays hidden while it flies; the copy runs from one rectangle to the other', async () => {
        const plan = await sceneWithSource()
        const { animator, stage } = rig()
        const { copies, timeline, duration } = await played(animator, plan)
        const [flight] = animator.flights
        const copy = copyOf(copies, flight.id)
        expect(stage.hiddenSources).toEqual([])
        timeline.time(0.001)
        const source = stage.sourceOf(flight.from)
        expect(source.style.visibility).toBe('hidden')
        const start = stage.locate(flight.from)
        const atStart = placeOf(copy)
        expect(atStart.x).toBeCloseTo(start.x, 0)
        expect(atStart.y).toBeCloseTo(start.y, 0)
        timeline.time(duration / 2)
        expect(source.style.visibility).toBe('hidden')
        timeline.progress(1)
        const end = stage.locate(endAt(flight))
        expect(placeOf(copy).x).toBeCloseTo(end.x, 1)
        expect(placeOf(copy).y).toBeCloseTo(end.y, 1)
        expect(source.style.visibility).toBe('hidden')
        expect(stage.sourceOf(endAt(flight)).style.visibility).toBe('')
    })

    it('R-3.6 both ends are measured again every frame, so a board framed or zoomed mid-flight carries the copy with it', async () => {
        const plan = await sceneWithSource()
        const { animator, stage } = rig()
        const { copies, timeline, duration } = await played(animator, plan)
        const [flight] = animator.flights
        const copy = copyOf(copies, flight.id)
        timeline.time(duration / 2)
        const framed = placeOf(copy)
        stage.zoom = 2
        timeline.time(duration / 2 + 0.0001)
        expect(placeOf(copy).x).toBeCloseTo(framed.x * 2, 0)
        timeline.progress(1)
        expect(placeOf(copy).x).toBeCloseTo(stage.locate(endAt(flight)).x, 1)
    })

    it('S66 R-3.6 settling empties the layer and shows every source in one stroke; a tween still running writes nothing (S66)', async () => {
        const plan = await sceneWithSource()
        const { animator, stage } = rig()
        const { copies, timeline, duration } = await played(animator, plan)
        const [flight] = animator.flights
        const copy = copyOf(copies, flight.id)
        timeline.time(duration / 2)
        const source = stage.sourceOf(flight.from)
        expect(source.style.visibility).toBe('hidden')
        const frozen = copy.style.transform
        animator.settle()
        expect(animator.flights).toEqual([])
        expect(source.style.visibility).toBe('')
        timeline.progress(1)
        expect(copy.style.transform).toBe(frozen)
        expect(source.style.visibility).toBe('')
    })

    it('R-3.6 a tween writes no reactive state: the copies’ array stands from the first frame to the last', async () => {
        const plan = await sceneWithSource()
        const { animator } = rig()
        const { timeline, duration } = await played(animator, plan)
        const standing = animator.flights
        for (let time = 0; time < duration; time += 0.05) {
            timeline.time(time)
            expect(animator.flights).toBe(standing)
        }
    })

    const writGoing: FlightPlan = {
        flights: [
            {
                id: 'writs-0',
                row: 'writs',
                face: { kind: 'writ', faceShown: false },
                from: { kind: 'seat', playerId: 'p1', part: { part: 'writs' } },
                legs: UnderTheDeck.map((to, at) => ({ to, at, duration: 1 }))
            }
        ],
        seconds: 2
    }

    it('Contract, Animation plan: the writ deck stands while a writ is on its way under it, and goes with it', async () => {
        const { animator } = rig()
        const { copies, timeline } = await played(animator, writGoing)
        expect(animator.deckStands).toBe(false)
        timeline.time(1.5)
        expect(animator.deckStands).toBe(true)
        timeline.progress(1)
        expect(animator.deckStands).toBe(false)
        expect(copyOf(copies, animator.flights[0].id).style.visibility).toBe('hidden')
    })

    it('Contract, Animation plan: a state that shows with a writ on its way leaves no deck', async () => {
        const { animator } = rig()
        const { timeline } = await played(animator, writGoing)
        timeline.time(1.5)
        expect(animator.deckStands).toBe(true)
        animator.settle()
        expect(animator.deckStands).toBe(false)
        expect(animator.flights).toEqual([])
    })

    it('S65 reduced motion: no tween and no wait, the copy simply lands, on the same lines', async () => {
        const plan = await sceneWithSource()
        const { animator, stage } = rig(true)
        const { copies, timeline, duration } = await played(animator, plan)
        const moving = timeline
            .getChildren()
            .filter((child: { duration(): number }) => child.duration() > 0)
        expect(moving).toEqual([])
        const [flight] = animator.flights
        const copy = copyOf(copies, flight.id)
        expect(plan.seconds).toBeGreaterThan(0)
        expect(duration).toBe(0)
        expect(copy.style.transform).toBe('')
        timeline.progress(1)
        const end = stage.locate(endAt(flight))
        expect(placeOf(copy).x).toBeCloseTo(end.x, 1)
        expect(stage.sourceOf(flight.from).style.visibility).toBe('hidden')
        animator.settle()
        expect(stage.hiddenSources).toEqual([])
    })

    it('S65 reduced motion with no Action: nothing is drawn at all, the state simply shows', async () => {
        const table = await emptyTable()
        const { seat } = table
        const { animator } = rig(true)
        const change = changeFrom(table, (to) => {
            to.getPlayerState(seat).goods.food += 1
            to.supply.haversack.food -= 1
        })
        expect(animator.plan(change).flights).toEqual([])
    })

    it('R-3.6 a copy that turns over holds both faces, and shows one at a time', async () => {
        const table = await emptyTable()
        const { seat } = table
        const plan = planFlights(
            changeFrom(table, (to) => addPawn(to, seat, 'knight', 'space.desert.3'), anAction(seat))
        )
        const { animator } = rig()
        const { copies, timeline, duration } = await played(animator, plan)
        const [flight] = animator.flights
        const copy = copyOf(copies, flight.id)
        timeline.time(duration * 0.1)
        expect(copy.shownSides).toEqual(['first'])
        timeline.progress(1)
        expect(copy.shownSides).toEqual(['then'])
    })
})

const FoodAtSeat: FlightEnd = { kind: 'seat', playerId: 'p1', part: { part: 'good', good: 'food' } }
const FoodOnSpace: FlightEnd = {
    kind: 'board',
    point: { x: 10, y: 10 },
    size: 20,
    rests: 'good:s:food'
}

function foodFlight(from: FlightEnd, to: FlightEnd): Flight {
    return {
        id: 'goods-0',
        row: 'goods',
        face: { kind: 'good', good: 'food' },
        from,
        legs: [{ to, at: 0, duration: 0.4 }]
    }
}

async function playStep(
    animator: FlightAnimator,
    copies: Map<string, FakeCopy>,
    ...flights: readonly Flight[]
) {
    const context = new AnimationContext()
    await animator.play({ flights, seconds: 0.4 }, context, 0)
    for (const { id } of animator.flights) {
        if (!copies.has(id)) {
            const copy = new FakeCopy()
            animator.copy(id)(copy)
            copies.set(id, copy)
        }
    }
    context.actionTimeline.pause()
    context.actionTimeline.progress(1)
}

describe('Contract, Animation plan: how large a good, a coin or a marker flies', () => {
    const PlateCell = 40
    const CopyDesignSize = 48
    const supply = (size: number): FlightEnd => ({ kind: 'board', point: { x: 5, y: 5 }, size })

    async function sizesOf(from: FlightEnd, to: FlightEnd): Promise<[number, number]> {
        const { animator, stage } = rig()
        stage.pieceSize = () => PlateCell
        stage.sizeOf = (end) => (end.kind === 'board' ? end.size : 20)
        const { copies, timeline } = await played(animator, {
            flights: [foodFlight(from, to)],
            seconds: 0.4
        })
        const [copy] = copies.values()
        const sizeAt = (seconds: number) => {
            timeline.time(seconds)
            const scale = /scale\(([\d.]+)/.exec(copy.style.transform)?.[1]
            return Number(scale) * CopyDesignSize
        }
        return [sizeAt(0.0001), sizeAt(0.3999)]
    }

    it.each([
        ['a small source starts at 0.8 of its cell', supply(10), FoodAtSeat, 32, 40],
        ['a large one at 1.1 of it', supply(90), FoodAtSeat, 44, 40],
        ['one between, at its own size', supply(36), FoodAtSeat, 36, 40],
        ['a payment leaves whole and shrinks to 0.7', FoodAtSeat, supply(90), 40, 28],
        ['one that rests on the board takes the board’s size', FoodAtSeat, FoodOnSpace, 40, 20]
    ])('%s', async (_, from, to, starts, ends) => {
        const [first, last] = await sizesOf(from, to)
        expect(first).toBeCloseTo(starts, 1)
        expect(last).toBeCloseTo(ends, 1)
    })

    it('a piece that lands is gone; one that rests on the board stays', async () => {
        const visibility = async (to: FlightEnd) => {
            const { animator } = rig()
            const copies = new Map<string, FakeCopy>()
            await playStep(animator, copies, foodFlight(supply(20), to))
            return copies.get('1-goods-0')?.style.visibility
        }
        expect(await visibility(FoodAtSeat)).toBe('hidden')
        expect(await visibility(FoodOnSpace)).toBe('visible')
    })
})

describe('Contract, Replay: a copy an earlier step left resting', () => {
    it('R-1.1 hides when a later step’s copy leaves from that piece, so the piece is never drawn twice', async () => {
        const { animator } = rig()
        const copies = new Map<string, FakeCopy>()
        await playStep(animator, copies, foodFlight(FoodAtSeat, FoodOnSpace))
        expect(copies.get('1-goods-0')?.style.visibility).toBe('visible')
        const away: FlightEnd = {
            kind: 'board',
            point: { x: 10, y: 10 },
            size: 20,
            piece: 'good:s:food',
            hide: true
        }
        await playStep(animator, copies, foodFlight(away, FoodAtSeat))
        expect(copies.get('1-goods-0')?.style.visibility).toBe('hidden')
        expect(copies.get('2-goods-0')?.style.visibility).toBe('hidden')
    })

    it('R-1.1 is the one taken when a later step’s copy leaves one of a stack, and the drawn stack stays', async () => {
        const { animator, stage } = rig()
        const copies = new Map<string, FakeCopy>()
        await playStep(animator, copies, foodFlight(FoodAtSeat, FoodOnSpace))
        const fromStack: FlightEnd = {
            kind: 'board',
            point: { x: 10, y: 10 },
            size: 20,
            piece: 'good:s:food',
            hide: false
        }
        await playStep(animator, copies, foodFlight(fromStack, FoodAtSeat))
        expect(copies.get('1-goods-0')?.style.visibility).toBe('hidden')
        expect(stage.everHidden).toBe(false)
    })

    it.each([
        { motion: 'full', reduced: false },
        { motion: 'reduced', reduced: true }
    ])(
        'R-4.5.3 is no copy of the same step: a rank’s new holder shows as the marker that held it leaves the board, in $motion motion',
        async ({ reduced }) => {
            const table = await emptyTable()
            const { seat, other } = table
            table.host.edit((state) => setMaster(state, other, 'monk'))
            const plan = planFlights(
                changeFrom(
                    table,
                    (to) => {
                        setPawns(to, other, [])
                        setMaster(to, seat, 'monk')
                    },
                    anAction(seat)
                )
            )
            const markerOf = (playerId: string) => {
                const flight = rowOf(plan, 'markers').find(
                    ({ face }) => face.kind === 'marker' && face.playerId === playerId
                )
                assertExists(flight, 'Its marker flies')
                return flight
            }
            const [arrives, leaves] = [markerOf(seat), markerOf(other)]
            const { animator, stage } = rig(reduced)
            const { copies, timeline } = await played(animator, plan)
            timeline.progress(1)
            expect(copyOf(copies, `1-${arrives.id}`).style.visibility).toBe('visible')
            expect(stage.sourceOf(leaves.from).style.visibility).toBe('hidden')
        }
    )

    it('R-4.12 goes with a step of many flights, as a dawn’s: the good or marker it leaves with, though another of that step takes its place', async () => {
        const { animator, stage } = rig()
        const copies = new Map<string, FakeCopy>()
        await playStep(animator, copies, foodFlight(FoodAtSeat, FoodOnSpace))
        const away: FlightEnd = {
            kind: 'board',
            point: { x: 10, y: 10 },
            size: 20,
            piece: 'good:s:food',
            hide: true
        }
        await playStep(animator, copies, foodFlight(FoodAtSeat, FoodOnSpace), {
            ...foodFlight(away, FoodAtSeat),
            id: 'goods-1'
        })
        expect(copyOf(copies, '1-goods-0').style.visibility).toBe('hidden')
        expect(copyOf(copies, '2-goods-0').style.visibility).toBe('visible')

        const table = await emptyTable()
        const { seat, other } = table
        const first = planFlights(
            changeFrom(table, (to) => setMaster(to, other, 'monk'), anAction(other))
        )
        table.host.edit((state) => setMaster(state, other, 'monk'))
        const then = planFlights(
            changeFrom(
                table,
                (to) => {
                    setPawns(to, other, [])
                    setMaster(to, seat, 'monk')
                },
                anAction(seat)
            )
        )
        animator.settle()
        const markers = new Map<string, FakeCopy>()
        await playStep(animator, markers, ...rowOf(first, 'markers'))
        await playStep(animator, markers, ...rowOf(then, 'markers'))
        const place = 'rank:guild.monk.track.master'
        const ofPlace = animator.flights.filter(({ from, legs }) =>
            [from, ...legs.map(({ to }) => to)].some(
                (end) => end.kind === 'board' && (end.piece ?? end.rests) === place
            )
        )
        expect(ofPlace.map(({ id }) => copyOf(markers, id).style.visibility)).toEqual([
            'hidden',
            'visible',
            'hidden'
        ])
        const [, holder, outranked] = ofPlace
        expect(holder.face).toMatchObject({ kind: 'marker', playerId: seat })
        expect(outranked.from).toMatchObject({ piece: place })
        expect(stage.sourceOf(outranked.from).everHidden).toBe(false)
    })

    it('R-3.14.2 a token the board left for a piece is taken in place of the drawn piece, which is not hidden', async () => {
        const stage = new FakeStage()
        const taken: string[] = []
        const animator = new FlightAnimator(
            () => false,
            (piece) => {
                taken.push(piece)
                return true
            }
        )
        animator.useStage(stage)
        const seal: FlightEnd = {
            kind: 'board',
            point: { x: 10, y: 10 },
            size: 20,
            piece: 'immunity:s:serf',
            hide: true
        }
        await playStep(animator, new Map(), foodFlight(seal, FoodAtSeat))
        expect(taken).toEqual(['immunity:s:serf'])
        expect(stage.everHidden).toBe(false)
    })

    it('R-1.1 is carried by a later step’s board motion: moved along it, and faded with it', async () => {
        const { animator } = rig()
        const copies = new Map<string, FakeCopy>()
        await playStep(animator, copies, foodFlight(FoodAtSeat, FoodOnSpace))
        const copy = copyOf(copies, '1-goods-0')
        const landed = placeOf(copy)
        const resting = animator.carrier('good:s:food')
        expect(resting?.opacity).toBe(1)
        resting?.moveTo({ x: 30, y: 30 })
        expect(placeOf(copy)).not.toEqual(landed)
        resting?.fadeTo(0)
        expect(copy.style.opacity).toBe('0')
        expect(animator.carrier('good:s:other')).toBeUndefined()
    })
})

describe('Contract, Replay: a copy resting in a guild area', () => {
    it('R-4.5.3 is carried along a path the board draws in that area’s own frame', async () => {
        const { animator, stage } = rig()
        const copies = new Map<string, FakeCopy>()
        const [journeyman, master] = ['journeyman', 'master'].map((rank) =>
            guildSlot(`guild.farmer.track.${rank}`)
        )
        const rank: FlightEnd = {
            kind: 'board',
            point: guildPoint('farmer', journeyman),
            size: 20,
            rests: 'rank:guild.farmer.track.journeyman'
        }
        await playStep(animator, copies, {
            ...foodFlight(FoodAtSeat, rank),
            row: 'markers',
            face: { kind: 'marker', playerId: 'p1' }
        })
        const located = vi.spyOn(stage, 'locate')
        animator.carrier('rank:guild.farmer.track.journeyman')?.moveTo(master)
        expect(located).toHaveBeenLastCalledWith(
            expect.objectContaining({ point: guildPoint('farmer', master) })
        )
    })
})

describe('what the stage found', () => {
    it('is dropped when the table settles and when the layer is torn down, so no detached element is held', async () => {
        const stage = new FakeStage()
        const animator = new FlightAnimator(() => false)
        const teardown = animator.useStage(stage)
        animator.settle()
        expect(stage.forgotten).toBe(1)
        teardown()
        expect(stage.forgotten).toBe(2)
    })
})

describe('no Action, and nothing at all', () => {
    it('S63 the fast fallback: every copy straight within the bound; flips, flashes and holds cut; writs are backs', async () => {
        const table = await emptyTable()
        const { seat, host: game } = table
        game.edit((state) => addPawn(state, seat, 'knight', 'space.desert.3'))
        const tileId = hydrated(game.state).regionStacks.desert[0]
        const plan = planDirectFlights(
            changeFrom(table, (to) => {
                const player = to.getPlayerState(seat)
                for (const pawn of player.pawns) {
                    delete pawn.spaceId
                }
                player.goods.food += 2
                to.supply.haversack.food -= 2
                to.regionStacks.desert.shift()
                player.regionTiles.push(tileId)
                player.writCount += 1
                to.supply.sealPileCount -= 1
                player.sealCount += 1
            })
        )
        expect(plan.flights.length).toBeGreaterThan(4)
        expect(plan.seconds).toBeLessThanOrEqual(ContractFastSeconds)
        for (const flight of plan.flights) {
            expect(flight.flash).toBeUndefined()
            expect(flight.legs).toHaveLength(1)
            expect(flight.legs[0].at).toBe(0)
            expect(flight.legs[0].duration).toBeLessThanOrEqual(ContractFastSeconds)
            expect(flight.legs[0].arc).toBeUndefined()
            expect(flight.legs[0].turnTo).toBeUndefined()
            expect(flight.legs[0].fade).toBeUndefined()
            if (flight.face.kind === 'writ') {
                expect(flight.face.faceShown).toBe(false)
            }
        }
    })

    /** No timer to wait on: a short flight could be over before it fires. */
    function whenFlying(animator: FlightAnimator) {
        const play = animator.play.bind(animator)
        let scheduled: () => void = () => undefined
        const flying = new Promise<void>((resolve) => {
            scheduled = resolve
        })
        const plays = vi.spyOn(animator, 'play').mockImplementation(async (...args) => {
            await play(...args)
            scheduled()
        })
        return { flying, plays }
    }

    async function aboutToExplore() {
        const table = await seatedAtCards(['explore', 'tax'], (state, { seat }) => {
            placeMarker(state, seat, emptySpace(state, 'outpost'))
            buildFeudum(state, seat, emptySpace(state, 'farm'))
            state.recomputeRanks()
            returnGoods(state, seat)
        })
        host = table.host
        const stage = new FakeStage()
        table.session.flightAnimator.useStage(stage)
        return { ...table, stage, animator: table.session.flightAnimator }
    }

    it('S63 a connection coming back: the state appears with nothing on the layer', async () => {
        const { host: game, seat, session, animator } = await aboutToExplore()
        const plans = vi.spyOn(animator, 'plan')
        game.sendUnheard(seat, { type: ActionType.Explore, revealsInfo: true })
        await game.reconcile(seat)
        await settled(session)
        expect(session.gameState.flow.writDraw).toBeDefined()
        expect(session.gameState.activePlayerIds).toEqual([seat])
        expect(plans).not.toHaveBeenCalled()
        expect(animator.flights).toEqual([])
    })

    it('S63 a step in history is the fast fallback: within the bound, with a piece crossing, nothing left hidden', async () => {
        const game = new FeudumHost()
        host = game
        await game.playStartingGoods()
        await game.playStartingPawns(1)
        const seat = game.order.find((id) => id !== game.setupSeat) ?? game.setupSeat
        const session = await game.openSeat(seat)
        const stage = new FakeStage()
        session.flightAnimator.useStage(stage)
        const plays = vi.spyOn(session.flightAnimator, 'play')
        const plans = vi.spyOn(session.flightAnimator, 'plan')
        await session.history.goToPreviousAction()
        await settled(session)
        const [plan] = plays.mock.calls[0]
        expect(plans.mock.calls[0][0].action).toBeUndefined()
        expect(plan.flights.length).toBeGreaterThan(0)
        expect(plan.seconds).toBeLessThanOrEqual(ContractFastSeconds)
        expect(session.flightAnimator.flights).toEqual([])
        expect(stage.hiddenSources).toEqual([])
    })

    it('R-3.10.1 the target does not show a piece before it lands: the state waits for the last copy', async () => {
        const { host: game, seat, session, animator } = await aboutToExplore()
        const clock = new AnimationContext().actionTimeline.parent
        clock?.timeScale(1)
        try {
            const { flying, plays } = whenFlying(animator)
            const shown: { readonly at: number; readonly draw: unknown }[] = []
            const before = session.beforeNewState.bind(session)
            let flewAt = 0
            vi.spyOn(session, 'beforeNewState').mockImplementation((transition) => {
                shown.push({
                    at: performance.now() - flewAt,
                    draw: session.gameState.flow.writDraw
                })
                before(transition)
            })
            const sent = game.send(seat, { type: ActionType.Explore, revealsInfo: true })
            await flying
            expect(animator.flights.length).toBeGreaterThan(0)
            flewAt = performance.now()
            expect(session.gameState.flow.writDraw).toBeUndefined()
            await sent
            await settled(session)
            const { seconds } = plays.mock.calls[0][0]
            expect(seconds).toBeGreaterThan(0.3)
            expect(shown[0].draw).toBeUndefined()
            expect(shown[0].at).toBeGreaterThanOrEqual(seconds * 1000 * 0.8)
            expect(session.gameState.flow.writDraw).toBeDefined()
            expect(session.gameState.activePlayerIds).toEqual([seat])
        } finally {
            clock?.timeScale(40)
        }
    })

    it('S66 a second Action arriving mid-flight: the latest state shows, the layer is empty, nothing stays hidden', async () => {
        const { host: game, seat, session, animator, stage } = await aboutToExplore()
        const { flying } = whenFlying(animator)
        const first = game.send(seat, { type: ActionType.Explore, revealsInfo: true })
        await flying
        expect(animator.flights.length).toBeGreaterThan(0)
        const drawn = hydrated(game.state).getPlayerState(seat).writsDrawn
        assertExists(drawn, 'R-3.10.1 The Explore draws writs')
        const second = game.send(seat, { type: ActionType.KeepWrits, keep: drawn.slice(0, 1) })
        await Promise.all([first, second])
        await settled(session)
        expect(stage.everHidden).toBe(true)
        expect(animator.flights).toEqual([])
        expect(stage.hiddenSources).toEqual([])
        expect(session.gameState.flow.writDraw).toBeUndefined()
        expect(session.gameState.getPlayerState(seat).writCount).toBe(
            hydrated(game.state).getPlayerState(seat).writCount
        )
    })

    it('S66 R-3.6 the session settles both layers in the stroke that shows the state, a flight running or not', async () => {
        const { session, animator, stage } = await aboutToExplore()
        const playerId = session.myPlayerId
        assertExists(playerId, 'The session is a seat')
        const settledBoard = vi.spyOn(session.boardAnimator, 'settle')
        const context = new AnimationContext()
        await animator.play(
            {
                flights: [
                    {
                        id: 'one',
                        row: 'goods',
                        face: { kind: 'good', good: 'food' },
                        from: {
                            kind: 'seat',
                            playerId: playerId,
                            part: { part: 'good', good: 'food' },
                            hide: true
                        },
                        legs: [{ to: { kind: 'table' }, at: 0, duration: 1 }]
                    }
                ],
                seconds: 1
            },
            context,
            0
        )
        context.actionTimeline.pause().time(0.5)
        expect(stage.hiddenSources).toHaveLength(1)
        session.beforeNewState({ kind: 'own-action', actions: [], intent: 'actions' })
        expect(settledBoard).toHaveBeenCalledOnce()
        expect(animator.flights).toEqual([])
        expect(stage.hiddenSources).toEqual([])
    })
})

describe('R-4.9-H1 the military service disc', () => {
    it('R-4.9-H1 a service disc placed slides from its seat\u2019s free discs to its space, and rests as the board\u2019s disc', async () => {
        const table = await emptyTable()
        const { seat } = table
        const [space] = MilitaryServiceTrack
        table.host.edit((state) => {
            delete state.militaryService[seat]
        })
        const action = actionOf(seat, ActionType.PlaceDisc, {
            place: true,
            metadata: { disc: 'military', space: space.id }
        })
        const change = changeFrom(
            table,
            (to) => {
                to.militaryService[seat] = space.id
            },
            action
        )
        const discs = planFlights(change).flights.filter(({ face }) => face.kind === 'disc')
        expect(discs).toHaveLength(1)
        const [disc] = discs
        expect(disc.face).toEqual({ kind: 'disc', playerId: seat })
        expect(disc.from).toEqual({ kind: 'seat', playerId: seat, part: { part: 'discs' } })
        const key = `service:${seat}:${space.space}`
        expect(endAt(disc)).toEqual({
            kind: 'board',
            point: trackPlace(ServiceSpaces, space.id),
            size: TrackDiscSize,
            rests: key
        })
        expect(disc.legs.map(({ duration }) => duration)).toEqual([0.45])
        const board = planBoardMotion({ ...change, action })
        expect(board.tokens.filter(({ rests }) => rests === key)).toEqual([])
    })
})

describe('R-4.7 the reeve placed', () => {
    const space = GuildTrackSpaces.find(({ id }) => id === 'guild.merchant.track.master')

    async function placing(points: number) {
        assertExists(space, 'The Merchant master’s track space')
        const table = await emptyTable()
        const { seat } = table
        table.host.edit((state) => {
            setMaster(state, seat, 'merchant')
        })
        const action = actionOf(seat, ActionType.PlaceDisc, {
            place: true,
            metadata: { disc: 'reeve', guildId: 'merchant', reevePoints: points }
        })
        const change = changeFrom(
            table,
            (to) => {
                to.guilds.tracks.merchant.master = { playerId: seat, reeve: true }
                to.getPlayerState(seat).score += points
            },
            action
        )
        return { seat, space, change, action }
    }

    it('R-4.7 the disc slides from its seat’s free discs onto the spot, and rests as the board’s reeve', async () => {
        const { seat, space, change, action } = await placing(1)
        const discs = planFlights(change).flights.filter(({ face }) => face.kind === 'disc')
        expect(discs).toHaveLength(1)
        const [disc] = discs
        expect(disc.face).toEqual({ kind: 'disc', playerId: seat, reeve: true })
        expect(disc.from).toEqual({ kind: 'seat', playerId: seat, part: { part: 'discs' } })
        expect(endAt(disc)).toEqual({
            kind: 'board',
            point: guildPoint('merchant', rankReeveAt(space.id)),
            size: GuildSizes.reeve * GuildScale,
            rests: `reeve:${space.id}`
        })
        const board = planBoardMotion({ ...change, action })
        expect(board.tokens.filter(({ rests }) => rests === `reeve:${space.id}`)).toEqual([])
    })

    it('R-4.7 then its +2 flies from the spot to the seat’s score', async () => {
        const { seat, space, change } = await placing(2)
        const plan = planFlights(change)
        const [disc] = plan.flights.filter(({ face }) => face.kind === 'disc')
        const scores = rowOf(plan, 'score')
        expect(scores).toHaveLength(1)
        const [score] = scores
        expect(score.face).toEqual({ kind: 'score', playerId: seat, change: 2 })
        expect(score.from).toMatchObject({
            kind: 'board',
            point: guildPoint('merchant', rankReeveAt(space.id))
        })
        expect(endAt(score)).toEqual({ kind: 'seat', playerId: seat, part: { part: 'score' } })
        const landed = Math.max(...disc.legs.map(({ at, duration }) => at + duration))
        expect(score.legs[0].at).toBeGreaterThanOrEqual(landed)
    })

    it('R-4.7 with its board grown for the question it lands there, and goes back with it; its +1 flies from there', async () => {
        const { space, change } = await placing(1)
        const plan = planFlights({ ...change, reeveGrown: true })
        const [disc] = plan.flights.filter(({ face }) => face.kind === 'disc')
        const [lands, rides] = disc.legs
        expect(disc.legs).toHaveLength(2)
        expect(lands.to).toMatchObject({ kind: 'board', grown: space.id })
        expect(rides.to).toBe(lands.to)
        expect(rides.at).toBeCloseTo(lands.at + lands.duration, 6)
        const [score] = rowOf(plan, 'score')
        expect(score.from).toMatchObject({ kind: 'board', grown: space.id })
        expect(score.legs[0].at).toBeGreaterThanOrEqual(rides.at)
        expect(score.legs[0].at).toBeLessThan(rides.at + rides.duration)
        expect(reeveLandsAt(plan)).toBeCloseTo(rides.at, 6)
        expect(plan.seconds).toBeCloseTo(planFlights(change).seconds, 6)
    })

    it('docs/hidden-information.md, R-4.7 on any other page nothing says a board is grown', async () => {
        const { change } = await placing(1)
        const plan = planFlights(change)
        expect(JSON.stringify(plan.flights)).not.toContain('grown')
        const [disc] = plan.flights.filter(({ face }) => face.kind === 'disc')
        expect(disc.legs).toHaveLength(1)
        expect(reeveLandsAt(plan)).toBe(disc.legs[0].at + disc.legs[0].duration)
    })

    it('R-4.7 a reeve that follows its marker to another rank is the board’s slide, not a flight', async () => {
        const table = await emptyTable()
        const { seat } = table
        table.host.edit((state) => {
            state.guilds.tracks.merchant.journeyman = { playerId: seat, reeve: true }
        })
        const change = changeFrom(table, (to) => {
            delete to.guilds.tracks.merchant.journeyman
            to.guilds.tracks.merchant.master = { playerId: seat, reeve: true }
        })
        expect(planFlights(change).flights.filter(({ face }) => face.kind === 'disc')).toEqual([])
    })
})

describe('R-3.7.5 the voyage disc and the writs it draws', () => {
    const [space1, space2] = EpicVoyageTrack

    it('R-3.7.5 a disc put on the track flies from its seat’s free discs to its space, and rests as the board’s disc', async () => {
        const table = await emptyTable()
        const { seat } = table
        table.host.edit((state) => {
            delete state.voyageTrack[seat]
        })
        const action = actionOf(seat, ActionType.PlaceDisc, {
            place: true,
            metadata: { disc: 'voyage', space: space1.id }
        })
        const change = changeFrom(
            table,
            (to) => {
                to.voyageTrack[seat] = space1.id
            },
            action
        )
        const discs = planFlights(change).flights.filter(({ face }) => face.kind === 'disc')
        expect(discs).toHaveLength(1)
        const [disc] = discs
        expect(disc.face).toEqual({ kind: 'disc', playerId: seat })
        expect(disc.from).toEqual({ kind: 'seat', playerId: seat, part: { part: 'discs' } })
        expect(endAt(disc)).toEqual({
            kind: 'board',
            point: trackPlace(VoyageSpaces, space1.id),
            size: TrackDiscSize,
            rests: `voyage:${seat}`
        })
        expect(disc.legs.map(({ duration }) => duration)).toEqual([0.7])
        const board = planBoardMotion({ ...change, action })
        expect(board.tokens.filter(({ rests }) => rests === `voyage:${seat}`)).toEqual([])
    })

    it('R-3.7.5 a disc that steps on has no flight: the board slides it one space', async () => {
        const table = await emptyTable()
        const { seat } = table
        table.host.edit((state) => {
            state.voyageTrack[seat] = space1.id
        })
        const change = changeFrom(table, (to) => {
            to.voyageTrack[seat] = space2.id
        })
        expect(planFlights(change).flights.filter(({ face }) => face.kind === 'disc')).toEqual([])
    })

    it('R-3.7.5, R-5.3 a step onto 2: the two writs rise from the space, face up into the drawer’s fan, backs to the drawer’s seat for others', async () => {
        const table = await emptyTable()
        const { seat, other } = table
        const drawn: WritId[] = [RoyalWrits[0].id, RoyalWrits[1].id]
        const change = changeFrom(table, (to) => {
            to.voyageTrack[seat] = space2.id
            to.flow.writDraw = {
                drawnCount: 2,
                keep: 1,
                source: 'voyage',
                shovelsOffered: false
            }
            to.getPlayerState(seat).writsDrawn = drawn
        })
        const action = actionOf(seat, ActionType.PlaceDisc, {
            place: true,
            metadata: { disc: 'voyage', space: space2.id, drawnCount: 2, drawnWritIds: drawn }
        })
        const fromSpace = {
            kind: 'board',
            point: trackPlace(VoyageSpaces, space2.id),
            size: TrackDiscSize
        }
        const mine = writsIn(planFlights({ ...change, action, viewerId: seat }))
        expect(mine.map(({ face }) => face)).toEqual(
            drawn.map((writId) => ({ kind: 'writ', faceShown: true, writId }))
        )
        expect(mine.map(({ from }) => from)).toEqual([fromSpace, fromSpace])
        expect(mine.map(endAt)).toEqual(
            drawn.map((writId) => ({ kind: 'offer', playerId: seat, writId, hide: true }))
        )
        for (const viewerId of [other, undefined]) {
            const theirs = writsIn(planFlights({ ...change, action, viewerId }))
            expect(theirs.map(({ face }) => face)).toEqual([
                { kind: 'writ', faceShown: false },
                { kind: 'writ', faceShown: false }
            ])
            expect(theirs.map(({ from }) => from)).toEqual([fromSpace, fromSpace])
            expect(theirs.map(endAt)).toEqual([
                { kind: 'seat', playerId: seat, part: { part: 'writs' } },
                { kind: 'seat', playerId: seat, part: { part: 'writs' } }
            ])
            for (const writId of drawn) {
                expect(JSON.stringify(theirs)).not.toContain(writId)
            }
        }
    })
})
