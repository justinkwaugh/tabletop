import { addPawn, giveSeal, giveTile, showLocation, showOnStacks } from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { AnimationContext } from '@tabletop/frontend-components'
import { ActionSource, assertExists, type GameAction, type Point } from '@tabletop/common'
import {
    ActionType,
    type BeginDawn,
    ChickenSpaces,
    EpicVoyageTrack,
    FarmerBarn,
    Goods,
    GuildTrackSpaces,
    HydratedFeudumGameState,
    isAnswerAttack,
    isBeginDawn,
    isCommitAttack,
    isRollProgressDie,
    KnightMonsterIcons,
    knightRows,
    locationKindOf,
    MachineState,
    MarketSpaces,
    MonsterIds,
    RegionIds,
    type Move,
    returnGoodToHaversack,
    type RollProgressDie,
    Routes,
    ScrollSpaces,
    seatKnightRow,
    Spaces,
    type SealId,
    type SpaceId,
    type TileId
} from '@tabletop/feudum'
import { askedToDefend, askedToStarve, type AskTable } from '$lib/testing/askTable.js'
import { FeudumHost, settled } from '$lib/testing/sessionHarness.js'
import { atPlayingCards, giveBead } from '$lib/testing/turnTable.js'
import { spaceTarget } from '$lib/model/boardOffer.js'
import type { WalkedPiece } from '$lib/model/dawnView.js'
import type { FeudumGameSession } from '$lib/model/session.svelte.js'
import {
    GuildAreaWidth,
    GuildAreas,
    ImmunitySealShift,
    GuildBox,
    GuildScale,
    GuildSizes,
    guildAreaAt,
    guildPrinted,
    RoutePaths,
    knightCell,
    routePointAt,
    spaceGeometry,
    vesselTokenAt,
    type GuildStand
} from '$lib/utils/boardGeometry.js'
import { PrintedSizes } from '$lib/utils/printedGuilds.js'
import { BoardAnimator, type MotionElement, type MotionSurface } from './boardAnimator.svelte.js'
import type { RestingCopy } from './flightAnimator.svelte.js'
import { planFlights } from './flightPlan.js'
import {
    immunityOf,
    isDawnStep,
    keyOfRef,
    placedPieces,
    planBoardMotion,
    ridesOf,
    timedWays,
    planDirect,
    type BoardChange,
    type BoardMotion,
    type BoardPlan,
    type MotionTarget,
    type MotionToken,
    type PlanRow,
    TallyRest
} from './boardPlan.js'
import { laneOfRow } from '$lib/model/knightLanes.js'
import { hydrated, anAction } from '$lib/testing/sessionSteps.js'

/** Apart from the plan's own constant, which it checks. */
const ContractFastSeconds = 0.2

class FakeElement implements MotionElement {
    readonly attributes = new Map<string, string>()
    readonly writes: string[] = []

    constructor(
        readonly selector: string,
        private readonly world: Point | undefined,
        private readonly surface: BoardSurface
    ) {}

    get parentElement() {
        const { world } = this
        return {
            getAttribute: () => (world ? `translate(${world.x} ${world.y})` : null)
        }
    }

    setAttribute(name: string, value: string) {
        this.attributes.set(name, value)
        this.writes.push(`${name}=${value}`)
        this.surface.log.push(this.selector)
        this.surface.onWrite()
    }

    removeAttribute(name: string) {
        this.attributes.delete(name)
    }

    get point(): Point {
        const found = this.attributes.get('transform')?.match(/translate\((-?[\d.]+) (-?[\d.]+)\)/)
        return found
            ? {
                  x: Number(found[1]) + (this.world?.x ?? 0),
                  y: Number(found[2]) + (this.world?.y ?? 0)
              }
            : (this.world ?? { x: 0, y: 0 })
    }

    get scaleX(): number {
        return Number(this.attributes.get('transform')?.match(/scale\((-?[\d.]+) /)?.[1] ?? 1)
    }

    get opacity(): number {
        return Number(this.attributes.get('opacity') ?? 1)
    }
}

class BoardSurface implements MotionSurface {
    readonly elements = new Map<string, FakeElement>()
    readonly log: string[] = []
    onWrite: () => void = () => {}
    private readonly worlds: ReadonlyMap<string, Point | undefined>
    private mounted: () => readonly MotionToken[] = () => []

    constructor(pieces: Iterable<string | readonly [key: string, groupPlacedAt: Point]> = []) {
        this.worlds = new Map(
            [...pieces].map((piece) =>
                typeof piece === 'string' ? ([piece, undefined] as const) : piece
            )
        )
    }

    mount(animator: BoardAnimator): BoardAnimator {
        this.mounted = () => animator.tokens
        animator.attach(this)
        return animator
    }

    querySelector(selector: string): FakeElement | null {
        const known = this.elements.get(selector)
        if (known) {
            return known
        }
        if (!this.draws(selector)) {
            return null
        }
        const key = selector.match(/data-motion="([^"]+)"/)?.[1]
        const element = new FakeElement(
            selector,
            key === undefined ? undefined : this.worlds.get(key),
            this
        )
        this.elements.set(selector, element)
        return element
    }

    of(target: MotionTarget): FakeElement {
        const selector =
            'token' in target
                ? `[data-transient="${target.token}"]`
                : target.part === 'rides'
                  ? `[data-motion="${target.piece}"] [data-rides]`
                  : `[data-motion="${target.piece}"]`
        const element = this.querySelector(selector)
        assertExists(element, `The board draws ${selector}`)
        return element
    }

    piece(key: string): FakeElement {
        return this.of({ piece: key })
    }

    private draws(selector: string): boolean {
        const token = selector.match(/^\[data-transient="([^"]+)"\]$/)?.[1]
        if (token !== undefined) {
            return this.mounted().some(({ id }) => id === token)
        }
        const key = selector.match(/^\[data-motion="([^"]+)"\]$/)?.[1]
        return key !== undefined && this.worlds.has(key)
    }
}

let host: FeudumHost | undefined

afterEach(() => {
    host?.close()
    host = undefined
})

/** R-1.4 */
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

function freeRoute(state: HydratedFeudumGameState) {
    const held = new Set(Object.values(state.monsters).map(({ spaceId }) => spaceId))
    const route = Routes.find(
        ({ medium, a, b }) => medium === 'road' && !held.has(a) && !held.has(b)
    )
    if (!route) {
        throw new Error('A road is free')
    }
    return route
}

function changeFrom(
    table: { readonly host: FeudumHost },
    edit: (to: HydratedFeudumGameState) => void
): BoardChange {
    const from = hydrated(table.host.state)
    const to = hydrated(table.host.state)
    edit(to)
    return { from, to }
}

function moved(playerId: string, fields: Pick<Move, 'steps' | 'metadata'> & Partial<Move>): Move {
    return {
        id: 'action',
        gameId: 'game',
        source: ActionSource.User,
        type: ActionType.Move,
        playerId,
        ...fields
    }
}

interface Scene extends BoardChange {
    readonly action: GameAction
}

interface DrawnScene extends Scene {
    readonly drawn: readonly string[]
}

function fixedPieces(state: HydratedFeudumGameState): readonly string[] {
    return [
        'progress-die',
        'epoch-marker',
        ...state.players.map(({ playerId }) => `score:${playerId}`),
        ...RegionIds.filter((region) => state.regionStacks[region].length > 0).map(
            (region) => `stack:${region}`
        )
    ]
}

function withFixed(scene: Scene): DrawnScene {
    return { ...scene, drawn: fixedPieces(scene.from) }
}

interface WalkScene extends DrawnScene {
    readonly action: Move
    readonly seat: string
    readonly route: (typeof Routes)[number]
}

async function walkScene(): Promise<WalkScene> {
    const table = await emptyTable()
    const { seat, host: game } = table
    const route = freeRoute(hydrated(game.state))
    game.edit((state) => addPawn(state, seat, 'knight', route.a))
    const n = hydrated(game.state)
        .getPlayerState(seat)
        .pawns.find((pawn) => pawn.spaceId)?.n
    if (n === undefined) {
        throw new Error('The pawn stands')
    }
    const change = changeFrom(table, (to) => {
        const pawn = to.getPlayerState(seat).pawns.find((one) => one.n === n)
        if (pawn) {
            pawn.spaceId = route.b
        }
    })
    return {
        ...change,
        seat,
        route,
        drawn: [`pawn:${seat}:${n}`],
        action: moved(seat, {
            steps: [{ piece: { kind: 'pawn', playerId: seat, n }, to: route.b, medium: 'road' }],
            metadata: { steps: [{ routeId: route.id, from: route.a }] }
        })
    }
}

async function roundEndScene(arrange?: (state: HydratedFeudumGameState, seat: string) => void) {
    const { host: game, seat, other } = await atPlayingCards(['move'], { otherCards: ['move'] })
    host = game
    game.edit((state) => {
        arrange?.(state, seat)
        showOnStacks(state, [2, 2, 2, 2, 1, 1])
        state.epoch = 'track.epoch.i'
    })
    const session = await game.openSeat(seat)
    await settled(session)
    return { game, seat, other, session }
}

interface Captured extends Scene {
    readonly kind: string
}

function listen(session: FeudumGameSession): Captured[] {
    const heard: Captured[] = []
    session.addGameStateChangeListener(async ({ from, to, action, kind }) => {
        if (from && action) {
            heard.push({ from, to, action, kind })
        }
    })
    return heard
}

async function forfeitAll(game: FeudumHost, session: FeudumGameSession) {
    while (hydrated(game.state).machineState === MachineState.PlayingCards) {
        const [asked] = hydrated(game.state).activePlayerIds
        const kind = hydrated(game.state).getPlayerState(asked).hand?.[0]
        await game.send(asked, { type: ActionType.ForfeitCard, kind })
        await settled(session)
    }
}

async function systemScenes() {
    const { game, session } = await roundEndScene()
    const heard = listen(session)
    await forfeitAll(game, session)
    const die = heard.find(({ action }) => isRollProgressDie(action))
    const dawn = heard.find(({ action }) => isBeginDawn(action))
    if (!die || !dawn) {
        throw new Error('The round ended in a die and a dawn')
    }
    return { heard, die, dawn }
}

const Scenes: Readonly<Record<PlanRow, () => Promise<DrawnScene>>> = {
    pieces: walkScene,
    markers: async () => {
        const table = await emptyTable()
        const { seat, other } = table
        const { id } = Spaces[0]
        table.host.edit((state) => {
            state.spaces[id].ruler = { playerId: seat, subject: false }
            state.spaces[id].serf = { playerId: other }
        })
        return {
            ...changeFrom(table, (to) => {
                to.spaces[id].ruler = { playerId: other, subject: false }
                to.spaces[id].serf = { playerId: seat }
            }),
            drawn: [`marker:${id}:ruler`, `marker:${id}:serf`],
            action: anAction(seat)
        }
    },
    goods: async () => {
        const table = await emptyTable()
        const [market] = MarketSpaces
        table.host.edit((state) => {
            state.guilds.farmer.barn[market.good] = 2
            state.guilds.merchant.market[market.id] = false
        })
        return {
            ...changeFrom(table, (to) => {
                to.guilds.farmer.barn[market.good] = 1
                to.guilds.merchant.market[market.id] = true
            }),
            drawn: [0, 1].map((index) => `good:${FarmerBarn.id}:${market.good}:${index}`),
            action: anAction(table.seat)
        }
    },
    tiles: async () => {
        const { die } = await systemScenes()
        return withFixed(withRemovedTile(die))
    },
    discs: async () => {
        const table = await emptyTable()
        const { id } = Spaces[0]
        return {
            ...changeFrom(table, (to) => {
                showLocation(
                    to,
                    id,
                    locationKindOf(to.spaces[id].location) === 'farm' ? 'outpost' : 'farm'
                )
            }),
            drawn: [`disc:${id}`],
            action: anAction(table.seat)
        }
    },
    die: async () => withFixed((await systemScenes()).die),
    dawn: async () => withFixed((await systemScenes()).dawn),
    scores: async () => withFixed((await systemScenes()).dawn)
}

function withRemovedTile(die: Scene): Scene {
    if (!isRollProgressDie(die.action)) {
        throw new Error('A die')
    }
    const action: RollProgressDie = {
        ...die.action,
        metadata: {
            faces: ['desert'],
            removed: { region: 'desert', tileId: 'tile.sea.i', landscape: 'orchard' }
        }
    }
    return { ...die, action }
}

/** R-3.14.1 */
async function conquerAnswered(cards: Parameters<typeof askedToDefend>[0], flip: boolean) {
    const table: AskTable = await askedToDefend(cards)
    host = table.host
    const seats = [table.session, table.asked, table.third]
    const heardBy = seats.map((session) => listen(session))
    await table.host.send(table.other, {
        type: ActionType.AnswerAttack,
        flipDefend: flip,
        revealsInfo: true
    })
    for (const session of seats) {
        await settled(session)
    }
    const answers = heardBy.map((heard) => heard.find(({ action }) => isAnswerAttack(action)))
    const [heard] = answers
    if (!heard) {
        throw new Error('The answer was heard')
    }
    return { table, heard, answers }
}

/** R-4.8.2 */
async function conquerCommitted(): Promise<Captured> {
    const { table } = await conquerAnswered(['defend', 'tax'], true)
    const heard = listen(table.session)
    await table.host.send(table.seat, {
        type: ActionType.CommitAttack,
        saltpeter: 0,
        weapons: [],
        revealsInfo: true
    })
    await settled(table.session)
    const commit = heard.find(({ action }) => isCommitAttack(action))
    if (!commit) {
        throw new Error('The attack was committed')
    }
    return commit
}

function play(context: AnimationContext) {
    const timeline = context.actionTimeline
    timeline.pause()
    const duration = timeline.duration()
    for (let time = 0; time < duration; time += 0.02) {
        timeline.time(time)
    }
    timeline.progress(1)
}

async function animate(
    scene: BoardChange & { readonly action?: GameAction; readonly drawn?: readonly string[] },
    {
        reduced = false,
        surface = new BoardSurface(scene.drawn),
        animator = surface.mount(new BoardAnimator(() => reduced))
    }: { reduced?: boolean; surface?: BoardSurface; animator?: BoardAnimator } = {}
) {
    const context = new AnimationContext()
    await animator.onGameStateChange({ ...scene, animationContext: context })
    return { animator, surface, context, duration: context.actionTimeline.duration() }
}

function stepped(plan: BoardPlan): BoardPlan {
    const own = (target: MotionTarget): MotionTarget =>
        'token' in target ? { token: `1-${target.token}` } : target
    return {
        tokens: plan.tokens,
        motions: plan.motions.map((motion) => ({ ...motion, target: own(motion.target) }))
    }
}

function drawn(motion: BoardMotion): boolean {
    return (
        motion.path !== undefined ||
        motion.reveal === true ||
        motion.opacity !== undefined ||
        motion.scaleX !== undefined ||
        motion.size !== undefined
    )
}

const RowNames = Object.keys(Scenes).filter((row): row is PlanRow => row in Scenes)

class FakeResting implements RestingCopy {
    opacity = 1
    readonly moves: Point[] = []
    readonly fades: number[] = []

    moveTo(point: Point) {
        this.moves.push(point)
    }

    fadeTo(opacity: number) {
        this.opacity = opacity
        this.fades.push(opacity)
    }
}

describe('Contract, Guild and Feast: a board slid in over the map', () => {
    it('R-1.1 a good crossing two boards moves where they stand, not where they are printed', async () => {
        const scene = await Scenes.goods()
        const places = async (stand: GuildStand) => {
            const surface = new BoardSurface(scene.drawn)
            const { animator, context } = await animate(scene, {
                surface,
                animator: surface.mount(
                    new BoardAnimator(
                        () => false,
                        undefined,
                        undefined,
                        () => stand
                    )
                )
            })
            const [token] = animator.tokens
            assertExists(token, 'A good crosses the table')
            play(context)
            const at = surface.of({ token: token.id }).attributes.get('transform')
            const [x, y, , size] = (at?.match(/-?[\d.]+/g) ?? []).map(Number)
            return { x, y, size }
        }
        const printed = await places({ x: 0, y: 0, size: 1 })
        const slid = await places({ x: 400, y: 0, size: 1 })
        expect(slid.x - printed.x).toBeCloseTo(400)
        expect(slid.y).toBeCloseTo(printed.y)
        const small = await places({ x: 400, y: 100, size: 0.5 })
        expect(small.x).toBeCloseTo(400 + printed.x / 2, 0)
        expect(small.y).toBeCloseTo(100 + printed.y / 2, 0)
        expect(small.size).toBeCloseTo(printed.size / 2)
    })
})

describe('Contract, Replay: a piece an earlier Action brought on, not on the board yet', () => {
    it('R-3.7.1 its walk carries the resting copy, where a lookup of the piece finds nothing', async () => {
        const scene = await walkScene()
        const key = `pawn:${scene.seat}:1`
        const resting = new FakeResting()
        const carried = resting.moves
        const asked: string[] = []
        const animator = new BoardAnimator(
            () => false,
            (piece) => {
                asked.push(piece)
                return resting
            }
        )
        new BoardSurface().mount(animator)
        const context = new AnimationContext()
        await animator.onGameStateChange({ ...scene, animationContext: context })
        play(context)
        expect(asked).toContain(key)
        expect(carried.length).toBeGreaterThan(5)
        const end = carried.at(-1)
        assertExists(end, 'The walk ends somewhere')
        const first = carried[0]
        expect(Math.hypot(end.x - first.x, end.y - first.y)).toBeGreaterThan(5)
    })

    it('R-3.7.1 with reduced motion the copy is simply carried to where the walk ends', async () => {
        const scene = await walkScene()
        const resting = new FakeResting()
        const carried = resting.moves
        const animator = new BoardAnimator(
            () => true,
            () => resting
        )
        new BoardSurface().mount(animator)
        const context = new AnimationContext()
        await animator.onGameStateChange({ ...scene, animationContext: context })
        play(context)
        expect(carried).toHaveLength(1)
    })
})

describe('Contract, Replay: every kind a flight lands on the board rests as the piece the state will draw', () => {
    it('R-1.1 a good flown to a guild space rests as that space’s good', async () => {
        const scene = await Scenes.goods()
        const [market] = MarketSpaces
        const west = ['alchemist', 'merchant', 'farmer'] as const
        const [good] = planFlights({ ...scene, apart: west }).flights.filter(
            ({ row }) => row === 'goods'
        )
        expect(good.legs.at(-1)?.to).toMatchObject({ kind: 'board', rests: `good:${market.id}` })
    })

    it('R-4.3.4 a tile laid on a space rests as its landscape', async () => {
        const table = await emptyTable()
        const { id } = Spaces[0]
        let given: TileId | undefined
        table.host.edit((state) => {
            given = giveTile(state, table.seat)
        })
        const tileId = given
        assertExists(tileId, 'R-4.3.1 The seat holds a tile')
        const change = changeFrom(table, (to) => {
            const player = to.getPlayerState(table.seat)
            player.regionTiles = player.regionTiles.filter((one) => one !== tileId)
            to.spaces[id].landscape = { tileId, amount: 0 }
        })
        const [tile] = planFlights({ ...change, action: anAction(table.seat) }).flights.filter(
            ({ row }) => row === 'tiles'
        )
        expect(tile.legs.at(-1)?.to).toMatchObject({ kind: 'board', rests: `landscape:${id}` })
    })

    it('R-3.11.2 a bead laid on the board rests as its bead; a seal laid on a scroll as that scroll’s seal', async () => {
        const table = await emptyTable()
        const chicken = ChickenSpaces.find((space) => !space.setupBead)
        assertExists(chicken, 'R-1.4 A chicken space starts with no bead')
        const [scroll] = ScrollSpaces
        let held: SealId | undefined
        table.host.edit((state) => {
            giveBead(state, table.seat)
            giveSeal(state, table.seat)
            held = state.getPlayerState(table.seat).beads[0]
            state.guilds.noble.scrolls[scroll.id] = false
        })
        const sealId = held
        assertExists(sealId, 'R-3.11 The seat holds a bead')
        const change = changeFrom(table, (to) => {
            const player = to.getPlayerState(table.seat)
            player.beads = []
            to.guilds.farmer.chickens[chicken.id] = sealId
            player.sealCount -= 1
            to.guilds.noble.scrolls[scroll.id] = true
        })
        const ends = planFlights({ ...change, action: anAction(table.seat) })
            .flights.filter(({ row }) => row === 'seals')
            .map(({ legs }) => legs.at(-1)?.to)
        expect(ends).toContainEqual(expect.objectContaining({ rests: `bead:${sealId}` }))
        expect(ends).toContainEqual(expect.objectContaining({ rests: `seal:${scroll.id}` }))
    })

    it('R-1.1 a good flown on to a space that holds one already rests as that space’s good', async () => {
        const table = await emptyTable()
        const [{ id }] = Spaces
        table.host.edit((state) => {
            state.spaces[id].goods.food = 1
        })
        const [good] = planFlights({
            ...changeFrom(table, (to) => {
                to.spaces[id].goods.food = 2
            }),
            action: anAction(table.seat)
        }).flights.filter(({ row }) => row === 'goods')
        expect(good.legs.at(-1)?.to).toMatchObject({ kind: 'board', rests: `good:${id}:food` })
    })

    it('R-1.1 a good leaving a space that holds two leaves from that space’s good, and the drawn count stays', async () => {
        const table = await emptyTable()
        const [{ id }] = Spaces
        table.host.edit((state) => {
            state.spaces[id].goods.food = 2
        })
        const [good] = planFlights({
            ...changeFrom(table, (to) => {
                to.spaces[id].goods.food = 1
            }),
            action: anAction(table.seat)
        }).flights.filter(({ row }) => row === 'goods')
        expect(good.from).toMatchObject({ kind: 'board', piece: `good:${id}:food`, hide: false })
    })

    it('R-3.14.2 a crowned seal lost leaves from the seal under its marker', async () => {
        const table = await emptyTable()
        const [{ id }] = Spaces
        table.host.edit((state) => {
            state.spaces[id].serf = { playerId: table.other, immune: true }
        })
        const [seal] = planFlights({
            ...changeFrom(table, (to) => {
                to.spaces[id].serf = { playerId: table.other }
                to.supply.sealPileCount += 1
            }),
            action: anAction(table.seat)
        }).flights.filter(({ row }) => row === 'seals')
        expect(seal.from).toMatchObject({
            kind: 'board',
            piece: immunityOf(id, 'serf'),
            hide: true
        })
    })

    it('R-1.1 a good an earlier Action flew on hides with the step that takes it on: its resting copy fades', async () => {
        const scene = await Scenes.goods()
        const resting = new FakeResting()
        const asked: string[] = []
        const animator = new BoardAnimator(
            () => false,
            (piece) => {
                asked.push(piece)
                return resting
            }
        )
        new BoardSurface().mount(animator)
        const context = new AnimationContext()
        await animator.onGameStateChange({ ...scene, animationContext: context })
        play(context)
        const [market] = MarketSpaces
        expect(asked).toContain(`good:${FarmerBarn.id}:${market.good}:1`)
        expect(resting.fades).toEqual([0])
    })

    it('R-1.1 a good an earlier step’s token left on a guild space is the token the next step takes on', async () => {
        const first = await Scenes.goods()
        const [market] = MarketSpaces
        const second = {
            from: first.to,
            to: (() => {
                const to = new HydratedFeudumGameState(structuredClone(first.to.dehydrate()))
                to.guilds.merchant.market[market.id] = false
                to.guilds.farmer.barn[market.good] += 1
                return to
            })(),
            action: first.action
        }
        const tokens = ['[data-transient="1-token-0"]', '[data-transient="2-token-0"]']
        const surface = new BoardSurface()
        const animator = surface.mount(new BoardAnimator(() => false))
        for (const scene of [first, second]) {
            const context = new AnimationContext()
            await animator.onGameStateChange({ ...scene, animationContext: context })
            play(context)
        }
        const left = surface.elements.get(tokens[0])
        const taken = surface.elements.get(tokens[1])
        expect(left?.opacity).toBe(0)
        expect(taken?.opacity).toBe(1)
    })
})

function copied(
    state: HydratedFeudumGameState,
    edit: (copy: HydratedFeudumGameState) => void = () => {}
): HydratedFeudumGameState {
    const copy = new HydratedFeudumGameState(structuredClone(state.dehydrate()))
    edit(copy)
    return copy
}

async function replay(
    animator: BoardAnimator,
    steps: readonly (BoardChange & { readonly action: GameAction })[]
) {
    for (const step of steps) {
        const context = new AnimationContext()
        await animator.onGameStateChange({ ...step, animationContext: context })
        play(context)
    }
}

describe('Contract, Replay: every piece a replay step puts on the board rests as that piece', () => {
    it('R-4.2.2 a vessel left behind rests as the space’s vessel; one taken up as the pawn’s ride', async () => {
        const scene = await walkScene()
        const key = `pawn:${scene.seat}:1`
        const record = { routeId: scene.route.id, from: scene.route.a }
        const walking = (way: object) =>
            planBoardMotion({
                ...scene,
                action: moved(scene.seat, {
                    steps: scene.action.steps,
                    metadata: { steps: [{ ...record, ...way }] }
                })
            })
        expect(walking({ left: 'ship' }).tokens[0]).toMatchObject({
            face: { kind: 'vessel', vessel: 'ship' },
            rests: `vessel:${scene.route.a}:ship`
        })
        expect(walking({ vessel: 'ship' }).tokens[0]).toMatchObject({
            face: { kind: 'vessel', vessel: 'ship' },
            rests: ridesOf(key)
        })
    })

    it('R-4.2.2 a ship ridden on one step and left on the next goes from under its pawn to its place on the space, each at its own size', async () => {
        const scene = await walkScene()
        const [step] = scene.action.steps
        const { a, b, id } = scene.route
        const { tokens, motions } = planBoardMotion({
            ...scene,
            action: moved(scene.seat, {
                steps: [step, { ...step, to: a }],
                metadata: {
                    steps: [
                        { routeId: id, from: a, vessel: 'ship' },
                        { routeId: id, from: b, left: 'ship' }
                    ]
                }
            })
        })
        const [ridden, left] = tokens
        expect(ridden.face).toMatchObject({ kind: 'vessel', size: 42 })
        expect(ridden.place.y - spaceGeometry(a).pieceSlots[0].y).toBeCloseTo(1 + 42 / 2)
        expect(left.face).toEqual({ kind: 'vessel', vessel: 'ship' })
        expect(left.rests).toBe(`vessel:${b}:ship`)
        // A token is drawn from half its width over its place, the vessel at rest from a third.
        const slot = spaceGeometry(b).vessels.ship
        expect(left.place.x).toBe(slot.x)
        expect(left.place.y - 36 / 2).toBeCloseTo(slot.y - 36 / 3)
        const hides = motions.find(
            ({ target, opacity }) =>
                'token' in target && target.token === ridden.id && opacity === 0
        )
        const shows = motions.find(
            ({ target, reveal }) => 'token' in target && target.token === left.id && reveal
        )
        assertExists(hides, 'The ship leaves the pawn')
        expect(shows?.at).toBe(hides.at)
    })

    it('R-4.2.2 a pawn stands up on its vessel as it sails and down as it walks, its vessel over what lies on land', async () => {
        const scene = await walkScene()
        const key = `pawn:${scene.seat}:1`
        const { id, a, b } = scene.route
        const [step] = scene.action.steps
        const walk = (way: object) => ({
            ...scene,
            action: moved(scene.seat, {
                steps: [step],
                metadata: { steps: [{ routeId: id, from: a, ...way }] }
            })
        })
        const landsAt = async (way: object) => {
            const surface = new BoardSurface([[key, spaceGeometry(a).pieceSlots[0]]])
            await replay(surface.mount(new BoardAnimator(() => false)), [walk(way)])
            return surface.piece(key).point
        }
        const [end] = spaceGeometry(b).pieceSlots
        expect((await landsAt({})).y).toBeCloseTo(end.y, 1)
        expect((await landsAt({ vessel: 'ship' })).y).toBeCloseTo(end.y - 12, 1)
        expect(planBoardMotion(walk({ vessel: 'ship' })).tokens[0].layer).toBe('riding')
    })

    it('R-4.2.2 the vessel an earlier step put a pawn on rides with the pawn’s next walk', async () => {
        const scene = await walkScene()
        const [step] = scene.action.steps
        const boarding = {
            ...scene,
            action: moved(scene.seat, {
                steps: [step],
                metadata: {
                    steps: [{ routeId: scene.route.id, from: scene.route.a, vessel: 'ship' }]
                }
            })
        }
        const aboard = (state: HydratedFeudumGameState, spaceId: SpaceId) => {
            const pawn = state.getPlayerState(scene.seat).pawns.find(({ n }) => n === 1)
            assertExists(pawn, 'R-1.4 The pawn stands')
            pawn.spaceId = spaceId
            pawn.vessel = 'ship'
        }
        const from = copied(scene.to, (state) => aboard(state, scene.route.b))
        const back = {
            from,
            to: copied(from, (state) => aboard(state, scene.route.a)),
            action: moved(scene.seat, {
                steps: [{ ...step, to: scene.route.a }],
                metadata: { steps: [{ routeId: scene.route.id, from: scene.route.b }] }
            })
        }
        const ride = planBoardMotion(back).motions.find(
            ({ target }) => 'part' in target && target.part === 'rides'
        )
        const token = '[data-transient="1-token-0"]'
        const surface = new BoardSurface()
        const animator = surface.mount(new BoardAnimator(() => false))
        await replay(animator, [boarding])
        const boarded = surface.elements.get(token)?.point
        await replay(animator, [back])
        const end = ride?.path?.at(-1)
        expect(end).toBeDefined()
        expect(surface.elements.get(token)?.point).toEqual(end)
        expect(end).not.toEqual(boarded)
    })

    it('R-1.3 a Knight row’s new marker rests as that marker; a tame after it moves no row marker on the board', async () => {
        const table = await emptyTable()
        const [icon] = KnightMonsterIcons
        table.host.edit((state) => {
            const own = seatKnightRow(state, table.seat)?.row
            assertExists(own, 'R-1.4 The seat has a Knight row')
            own.markers = 1
        })
        const fill = changeFrom(table, (to) => {
            const own = seatKnightRow(to, table.seat)?.row
            assertExists(own, 'R-1.4 The seat has a Knight row')
            own.markers = 3
        })
        const rowId = seatKnightRow(fill.to, table.seat)?.rowId
        assertExists(rowId, 'R-1.4 The seat has a Knight row')
        const filled = planBoardMotion({ ...fill, action: anAction(table.seat) })
        expect(filled.tokens.map(({ rests, guild }) => ({ rests, guild }))).toEqual([
            { rests: `knight:${rowId}:2`, guild: 'knight' },
            { rests: `knight:${rowId}:3`, guild: 'knight' }
        ])
        const sizes = filled.tokens.map(({ face }) => ('size' in face ? face.size : undefined))
        const marker = guildPrinted('knight') ? PrintedSizes.knightMarker : GuildSizes.marker
        const drawn = marker * GuildScale
        expect(sizes, 'as large as the row draws it').toEqual([drawn, drawn])
        const control = {
            from: fill.to,
            to: copied(fill.to, (to) => {
                to.monsters[icon.monster] = { playerId: table.seat }
                const own = seatKnightRow(to, table.seat)?.row
                assertExists(own, 'R-1.4 The seat has a Knight row')
                own.markers -= 1
            }),
            action: anAction(table.seat)
        }
        // R-4.6.3
        expect(planBoardMotion(control).motions).toEqual([])
    })

    it('R-3.14.2 a crowned seal rests as the seal under its marker; R-1.2 a turned disc as that disc', async () => {
        const table = await emptyTable()
        const [{ id }] = Spaces
        table.host.edit((state) => {
            state.spaces[id].serf = { playerId: table.other }
        })
        const crowned = planBoardMotion({
            ...changeFrom(table, (to) => {
                to.spaces[id].serf = { playerId: table.other, immune: true }
            }),
            action: anAction(table.seat)
        })
        expect(crowned.tokens[0]).toMatchObject({
            face: { kind: 'seal' },
            rests: immunityOf(id, 'serf')
        })
        const turned = planBoardMotion(await Scenes.discs())
        expect(turned.tokens).toContainEqual(
            expect.objectContaining({
                face: expect.objectContaining({ kind: 'location' }),
                rests: `disc:${Spaces[0].id}`
            })
        )
    })

    it('R-4.7 a reeve placed and R-3.7.5 a voyage disc are each left to their flight from the seat', async () => {
        const table = await emptyTable()
        const [space] = GuildTrackSpaces
        const [voyage] = EpicVoyageTrack
        table.host.edit((state) => {
            const track = state.guilds.tracks[space.guild]
            delete track.master
            delete track.journeyman
            delete track.apprentice
            delete state.voyageTrack[table.seat]
        })
        const { tokens } = planBoardMotion({
            ...changeFrom(table, (to) => {
                to.guilds.tracks[space.guild][space.rank] = { playerId: table.seat, reeve: true }
                to.voyageTrack[table.seat] = voyage.id
            }),
            action: anAction(table.seat)
        })
        expect(tokens).toEqual([])
    })
})

describe('each row of the animation plan inside the board', () => {
    for (const row of RowNames) {
        it(`R-1.2 ${row}: plays as a tween with an Action, frame by frame`, async () => {
            const scene = await Scenes[row]()
            const plan = stepped(planBoardMotion(scene))
            const motions = plan.motions.filter(
                (motion) => motion.row === row && motion.duration > 0
            )
            expect(motions.length).toBeGreaterThan(0)
            const { surface, context } = await animate(scene)
            play(context)
            for (const { target } of motions) {
                expect(new Set(surface.of(target).writes).size).toBeGreaterThan(2)
            }
        })

        it(`R-1.2 ${row}: without an Action takes at most ${ContractFastSeconds} s, straight`, async () => {
            const scene = await Scenes[row]()
            const { duration } = await animate({ ...scene, action: undefined })
            expect(duration).toBeLessThanOrEqual(ContractFastSeconds)
            const direct = planDirect(scene)
            for (const motion of direct.motions) {
                expect(motion.at).toBe(0)
                expect(motion.at + motion.duration).toBeLessThanOrEqual(ContractFastSeconds)
                expect(motion.path?.length ?? 2).toBe(2)
                expect(motion.pulse).toBeUndefined()
                expect(motion.turns).toBeUndefined()
            }
        })

        it(`S65 ${row}: under reduced motion follows each step with no tween, in order`, async () => {
            const scene = await Scenes[row]()
            const plan = stepped(planBoardMotion(scene))
            const shown = plan.motions.filter(drawn)
            const tweened = await animate(scene)
            play(tweened.context)
            const { surface, context } = await animate(scene, { reduced: true })
            const timeline = context.actionTimeline
            expect(
                timeline
                    .getChildren(false, true, true)
                    .every((one: { duration(): number }) => one.duration() === 0)
            ).toBe(true)
            expect(timeline.getChildren(false, true, true)).toHaveLength(shown.length)
            const paced = isDawnStep(scene.action)
            expect(timeline.duration() > 0).toBe(paced)
            play(context)
            const landing = [...shown].sort((a, b) =>
                paced ? a.at - b.at : a.at + a.duration - (b.at + b.duration)
            )
            expect(firstWrites(surface.log)).toEqual(
                firstWrites(landing.map(({ target }) => surface.of(target).selector))
            )
            for (const { target } of shown) {
                const still = surface.of(target)
                const flowing = tweened.surface.of(target)
                expect(still.point).toEqual(flowing.point)
                expect(still.opacity).toBe(flowing.opacity)
                expect(still.scaleX).toBe(flowing.scaleX)
                expect(still.writes.length / 2).toBeLessThanOrEqual(
                    shown.filter((one) => sameTarget(one.target, target)).length
                )
            }
        })
    }
})

function sameTarget(a: MotionTarget, b: MotionTarget): boolean {
    return JSON.stringify(a) === JSON.stringify(b)
}

function firstWrites(log: readonly string[]): readonly string[] {
    return [...new Set(log)]
}

describe('Contract, The board’s view: it goes with the pieces its own seat walks', () => {
    async function wentWith(walkers: readonly string[], reduced = false, way: object = {}) {
        const walk = await walkScene()
        const [step] = walk.action.steps
        const { id: routeId, a: starts } = walk.route
        const metadata = { steps: [{ routeId, from: starts, ...way }] }
        const scene = { ...walk, action: moved(walk.seat, { steps: [step], metadata }) }
        const { a } = scene.route
        const key = `pawn:${scene.seat}:1`
        const other = `pawn:${scene.seat}:2`
        const from = spaceGeometry(a).pieceSlots[0]
        const surface = new BoardSurface([
            [key, from],
            [other, from]
        ])
        const went: WalkedPiece[] = []
        const drawn: Point[] = []
        const animator = surface.mount(
            new BoardAnimator(
                () => reduced,
                undefined,
                undefined,
                undefined,
                undefined,
                (walk) => {
                    went.push(walk)
                    drawn.push(surface.piece(walk.piece).point)
                }
            )
        )
        const context = new AnimationContext()
        await animator.onGameStateChange({
            ...scene,
            animationContext: context,
            walkers: new Set(walkers.map((which) => `pawn:${scene.seat}:${which}`))
        })
        play(context)
        const lands = spaceGeometry(scene.route.b).pieceSlots[0]
        return { went, drawn, from, lands, key }
    }

    it('R-3.7.1 on each frame it is told where the walking piece is drawn, from its slot to the one it lands on', async () => {
        const { went, drawn, from, lands, key } = await wentWith(['1'])
        expect(went.length).toBeGreaterThan(10)
        expect(new Set(went.map(({ piece }) => piece))).toEqual(new Set([key]))
        for (const [index, { at }] of went.entries()) {
            expect(Math.hypot(at.x - drawn[index].x, at.y - drawn[index].y)).toBeLessThan(0.02)
        }
        const [first] = went
        expect(Math.hypot(first.at.x - from.x, first.at.y - from.y)).toBeLessThan(5)
        expect(went.at(-1)).toMatchObject({ piece: key, at: lands, along: 1, rides: false })
        const along = went.map((walk) => walk.along)
        expect(along).toEqual(along.toSorted((a, b) => a - b))
    })

    it('R-3.7.1 it is told of the road between two frames too, with no gap in it', async () => {
        const { went } = await wentWith(['1'])
        const road = went.flatMap(({ at, passed = [] }) => [...passed, at])
        const gaps = road
            .slice(1)
            .map((point, index) => Math.hypot(point.x - road[index].x, point.y - road[index].y))
        expect(Math.max(...gaps)).toBeLessThan(5)
    })

    it('R-3.7.1 with reduced motion it is told once, where the piece lands', async () => {
        const { went, lands, key } = await wentWith(['1'], true)
        expect(went).toEqual([{ piece: key, at: lands, along: 1, rides: false }])
    })

    it('R-4.2.2 it is told where a pawn stands up on its vessel, sailing or placed at once', async () => {
        for (const reduced of [false, true]) {
            const { went, lands, key } = await wentWith(['1'], reduced, { vessel: 'ship' })
            const up = { x: lands.x, y: lands.y - 12 }
            expect(went.at(-1)).toMatchObject({ piece: key, at: up, along: 1, rides: true })
        }
    })

    it('it is told of no piece but those', async () => {
        expect((await wentWith([])).went).toEqual([])
        expect((await wentWith(['2'])).went).toEqual([])
        expect((await wentWith(['2'], true)).went).toEqual([])
    })
})

describe('R-3.7.1 pawns and monsters on a Move', () => {
    it('R-3.7.1 step along the route line, not straight across, from slot to slot', async () => {
        const scene = await walkScene()
        const { motions } = planBoardMotion(scene)
        const [walk] = motions
        const key = motions.find(({ target }) => 'piece' in target)?.target
        expect(key).toMatchObject({ piece: expect.stringMatching(/^pawn:/) })
        const route = RoutePaths.get(scene.route.id)
        if (!route || !walk.path) {
            throw new Error('A route walked')
        }
        expect(walk.path[0]).toEqual(spaceGeometry(scene.route.a).pieceSlots[0])
        expect(walk.path.at(-1)).toEqual(spaceGeometry(scene.route.b).pieceSlots[0])
        const line = Array.from({ length: 100 }, (_, index) => routePointAt(route, index / 100))
        const onLine = walk.path
            .slice(1, -1)
            .every((point) => line.some(({ x, y }) => Math.hypot(point.x - x, point.y - y) < 12))
        expect(onLine).toBe(true)
        const { surface, context } = await animate(scene)
        play(context)
        if (!('piece' in walk.target)) {
            throw new Error('The piece walks')
        }
        expect(surface.piece(walk.target.piece).point).toEqual(walk.path.at(-1))
    })

    it('R-3.7.1 a world placement stays: the offset is from where the piece is drawn', async () => {
        const scene = await walkScene()
        const key = `pawn:${scene.seat}:1`
        const slot = spaceGeometry(scene.route.a).pieceSlots[0]
        const surface = new BoardSurface([[key, slot]])
        const { context } = await animate(scene, { surface })
        play(context)
        const end = spaceGeometry(scene.route.b).pieceSlots[0]
        const element = surface.piece(key)
        expect(element.attributes.get('transform')).toContain(
            `translate(${Math.round((end.x - slot.x) * 100) / 100} ${Math.round((end.y - slot.y) * 100) / 100})`
        )
        expect(element.writes.every((write) => !write.includes('matrix'))).toBe(true)
    })

    it('R-3.7.1 a step its seat has seen walk is left out: the piece stands, and the next starts there', async () => {
        const scene = await walkScene()
        const [{ target }] = planBoardMotion(scene).motions
        const piece = `pawn:${scene.seat}:1` as const
        expect(target).toEqual({ piece })
        const { a: from, b: to, id: routeId } = scene.route
        const standing = {
            steps: 1,
            staged: [{ target: piece, from, to }],
            first: new Set([piece])
        }
        expect(planBoardMotion({ ...scene, standing }).motions).toEqual([])

        const there = scene.action.steps[0]
        const action = moved(scene.seat, {
            steps: [there, { ...there, to: from }],
            metadata: {
                steps: [
                    { routeId, from },
                    { routeId, from: to }
                ]
            }
        })
        const { motions } = planBoardMotion({ ...scene, to: scene.from, action, standing })
        expect(motions).toHaveLength(1)
        expect(motions[0]).toMatchObject({ target: { piece }, at: 0 })
        expect(motions[0].path?.[0]).toEqual(spaceGeometry(to).pieceSlots[0])
        expect(motions[0].path?.at(-1)).toEqual(spaceGeometry(from).pieceSlots[0])
    })

    it('R-4.2.3 each ferry is paid as its pawn sets off; one walked before, at the send, in turn', async () => {
        const scene = await walkScene()
        const { a: from, b: to, id: routeId } = scene.route
        const there = { ...scene.action.steps[0], ferry: true as const }
        const action = moved(scene.seat, {
            steps: [there, { ...there, to: from }],
            metadata: {
                steps: [
                    { routeId, from },
                    { routeId, from: to }
                ]
            }
        })
        const change = { ...scene, to: scene.from }
        const [out, back] = timedWays(action, change)
        expect([out.paysAt, back.paysAt]).toEqual([out.at, back.at])
        const seen = timedWays(action, change, {
            steps: 2,
            staged: [],
            first: new Set()
        })
        expect(seen.map(({ path }) => path)).toEqual([undefined, undefined])
        expect(seen[0].paysAt).toBe(0)
        expect(seen[1].paysAt).toBeGreaterThan(0.3)
    })

    it('R-3.7.1 the named pieces go one after another, and R-3.7.3 Godspeed after a pause', async () => {
        const table = await emptyTable()
        const { seat, host: game } = table
        const route = freeRoute(hydrated(game.state))
        game.edit((state) => {
            addPawn(state, seat, 'knight', route.a)
            addPawn(state, seat, 'noble', route.a)
        })
        const [first, second] = hydrated(game.state)
            .getPlayerState(seat)
            .pawns.filter((pawn) => pawn.spaceId)
        const scene = changeFrom(table, (to) => {
            for (const pawn of to.getPlayerState(seat).pawns) {
                if (pawn.spaceId) {
                    pawn.spaceId = route.b
                }
            }
        })
        const record = { routeId: route.id, from: route.a }
        const { motions } = planBoardMotion({
            ...scene,
            action: moved(seat, {
                steps: [
                    {
                        piece: { kind: 'pawn', playerId: seat, n: first.n },
                        to: route.b,
                        medium: 'road'
                    }
                ],
                godspeed: { pawn: second.n, to: route.b, medium: 'road' },
                metadata: { steps: [record], godspeed: record }
            })
        })
        const [walk, speed] = motions
        expect(speed.target).toEqual({ piece: `pawn:${seat}:${second.n}` })
        expect(speed.at).toBeGreaterThan(walk.at + walk.duration + 0.2)
    })

    it('R-4.2.2 a pawn on its vessel takes it along, and the one it steps off stays behind', async () => {
        const table = await emptyTable()
        const { seat, host: game } = table
        const route = freeRoute(hydrated(game.state))
        game.edit((state) => {
            addPawn(state, seat, 'knight', route.a)
            const pawn = state.getPlayerState(seat).pawns.find((one) => one.spaceId)
            if (pawn) {
                pawn.vessel = 'ship'
            }
        })
        const pawn = hydrated(game.state)
            .getPlayerState(seat)
            .pawns.find((one) => one.spaceId)
        if (!pawn) {
            throw new Error('A pawn')
        }
        const piece = { kind: 'pawn' as const, playerId: seat, n: pawn.n }
        const scene = changeFrom(table, (to) => {
            const walking = to.getPlayerState(seat).pawns.find((one) => one.n === pawn.n)
            if (walking) {
                walking.spaceId = route.b
            }
        })
        const step = { piece, to: route.b, medium: 'road' as const }
        const riding = planBoardMotion({
            ...scene,
            action: moved(seat, {
                steps: [step],
                metadata: { steps: [{ routeId: route.id, from: route.a, vessel: 'ship' }] }
            })
        })
        expect(riding.tokens).toEqual([])
        expect(riding.motions.map(({ target }) => target)).toEqual([
            { piece: keyOfRef(piece), part: 'rides', resting: true },
            { piece: keyOfRef(piece) }
        ])
        const leaving = planBoardMotion({
            ...scene,
            action: moved(seat, {
                steps: [step],
                metadata: { steps: [{ routeId: route.id, from: route.a, left: 'ship' }] }
            })
        })
        expect(leaving.tokens[0]).toMatchObject({
            face: { kind: 'vessel', vessel: 'ship' },
            place: vesselTokenAt(route.a, 'ship'),
            layer: 'under'
        })
        expect(leaving.motions[0]).toMatchObject({
            target: { piece: `pawn:${seat}:${pawn.n}`, part: 'rides' },
            opacity: 0
        })
        const boarding = planBoardMotion({
            ...scene,
            action: moved(seat, {
                steps: [{ ...step, vessel: 'board' }],
                metadata: { steps: [{ routeId: route.id, from: route.a, vessel: 'ship' }] }
            })
        })
        expect(boarding.tokens).toEqual([])
    })

    it('R-4.2.2 a vessel taken up rides as a token under the pawn; R-4.2.3 the ferry crosses and goes', async () => {
        const scene = await walkScene()
        const steps = scene.action.steps.map((step) => ({ ...step, ferry: true as const }))
        const record = { routeId: scene.route.id, from: scene.route.a, vessel: 'ship' as const }
        const { tokens, motions } = planBoardMotion({
            ...scene,
            action: moved(scene.seat, { steps, metadata: { steps: [record] } })
        })
        const kinds = tokens.map(({ face }) => face.kind)
        expect(kinds).toEqual(['vessel', 'ferry'])
        const ferry = motions.filter(
            ({ target }) => 'token' in target && target.token === tokens[1].id
        )
        expect(ferry.at(-1)?.opacity).toBe(0)
        const vessel = motions.find(
            ({ target, path }) => 'token' in target && target.token === tokens[0].id && path
        )
        const walk = motions.find(({ target }) => 'piece' in target && !('part' in target))
        const walkEnd = walk?.path?.at(-1)
        assertExists(walkEnd, 'The pawn walks a path')
        expect(vessel?.path?.at(-1)?.y).toBeGreaterThan(walkEnd.y)
    })

    it('R-4.2.4 a pinned pawn never moves, even when the slot beside it opens; a free one settles', async () => {
        const table = await emptyTable()
        const { host: game } = table
        const stateNow = hydrated(game.state)
        const [leaver, stayer] = stateNow.players.map(({ playerId }) => playerId)
        const [monster] = MonsterIds
        const way = freeRoute(stateNow)
        const { a: at, b: to } = way
        const scene = (controller: string | undefined) => {
            game.edit((state) => {
                for (const player of state.players) {
                    for (const pawn of player.pawns) {
                        delete pawn.spaceId
                    }
                }
                addPawn(state, leaver, 'knight', at)
                addPawn(state, stayer, 'knight', at)
                state.monsters[monster].spaceId = at
                state.monsters[monster].playerId = controller
                if (controller === undefined) {
                    delete state.monsters[monster].playerId
                }
            })
            const [pawn] = hydrated(game.state)
                .getPlayerState(leaver)
                .pawns.filter((one) => one.spaceId)
            const change = changeFrom(table, (next) => {
                const walking = next.getPlayerState(leaver).pawns.find((one) => one.n === pawn.n)
                if (walking) {
                    walking.spaceId = to
                }
            })
            return planBoardMotion({
                ...change,
                action: moved(leaver, {
                    steps: [
                        {
                            piece: { kind: 'pawn', playerId: leaver, n: pawn.n },
                            to,
                            medium: way.medium
                        }
                    ],
                    metadata: { steps: [{ routeId: way.id, from: at }] }
                })
            }).motions.map(({ target }) => target)
        }
        const [stayerPawn] = [`pawn:${stayer}:`]
        const stayerMoved = (targets: readonly MotionTarget[]) =>
            targets.some((target) => 'piece' in target && target.piece.startsWith(stayerPawn))
        expect(stayerMoved(scene(leaver))).toBe(false)
        expect(stayerMoved(scene(stayer))).toBe(true)
    })

    it('R-3.7.4 a pilfered good hops from its space onto the piece', async () => {
        const scene = await walkScene()
        const good = Goods[0]
        scene.from.spaces[scene.route.b].goods[good] = 1
        const { motions, tokens } = planBoardMotion({
            ...scene,
            action: moved(scene.seat, {
                steps: scene.action.steps,
                pilfer: { piece: scene.action.steps[0].piece, from: 'space', resource: good },
                metadata: {
                    steps: [{ routeId: scene.route.id, from: scene.route.a }],
                    pilfer: { spaceId: scene.route.b }
                }
            })
        })
        expect(tokens).toHaveLength(1)
        const hop = motions.find(({ row, duration }) => row === 'goods' && duration > 0)
        expect(hop?.path?.at(-1)).toEqual(spaceGeometry(scene.route.b).pieceSlots[0])
        expect(motions).toContainEqual(
            expect.objectContaining({
                target: { piece: `good:${scene.route.b}:${good}` },
                opacity: 0
            })
        )
    })
})

describe('R-4.1.2 markers inside the board', () => {
    it('R-4.1.2 a ruler and serf swap across the space', async () => {
        const scene = await Scenes.markers()
        const { motions } = planBoardMotion(scene)
        const geometry = spaceGeometry(Spaces[0].id)
        expect(motions.map(({ target, path }) => [target, path])).toEqual([
            [{ piece: `marker:${Spaces[0].id}:ruler` }, [geometry.ruler, geometry.serf]],
            [{ piece: `marker:${Spaces[0].id}:serf` }, [geometry.serf, geometry.ruler]]
        ])
    })

    it('R-4.5.2 a guild marker slides between its rank spaces, in the guild area, with its reeve', async () => {
        const table = await emptyTable()
        const [low, high] = GuildTrackSpaces
        table.host.edit((state) => {
            const track = state.guilds.tracks[low.guild]
            delete track.master
            delete track.journeyman
            delete track.apprentice
            track[low.rank] = { playerId: table.seat, reeve: true }
        })
        const { motions } = planBoardMotion({
            ...changeFrom(table, (to) => {
                const track = to.guilds.tracks[low.guild]
                delete track[low.rank]
                track[high.rank] = { playerId: table.seat, reeve: true }
            }),
            action: anAction(table.seat)
        })
        expect(motions.map(({ target }) => target)).toEqual([
            { piece: `rank:${low.id}` },
            { piece: `reeve:${low.id}` }
        ])
    })

    it('R-1.3 a Knight row fills one a beat after another; R-4.2.4 the top marker goes on to the icon', async () => {
        const table = await emptyTable()
        const scene = changeFrom(table, (to) => {
            knightRows(to)[0].row.markers += 2
        })
        const { rowId, row } = knightRows(scene.to)[0]
        const { motions, tokens } = planBoardMotion({ ...scene, action: anAction(table.seat) })
        expect(tokens.map(({ face }) => face.kind)).toEqual(['marker', 'marker'])
        expect(motions[1].at).toBeGreaterThan(motions[0].at)
        const area = GuildAreas.knight
        const scale = GuildAreaWidth / GuildBox.width
        const cell = knightCell(laneOfRow(scene.to, rowId), row.markers)
        expect(motions[1].path?.at(-1)).toEqual({
            x: area.x + cell.x * scale,
            y: area.y + cell.y * scale
        })
    })

    it('R-4.6.3, R-4.2.4 a monster tamed onto the map is the flight layer’s: the board moves nothing', async () => {
        const table = await emptyTable()
        const [icon] = KnightMonsterIcons
        const [{ id }] = Spaces
        const change = changeFrom(table, (to) => {
            to.monsters[icon.monster] = { playerId: table.seat, spaceId: id }
        })
        expect(placedPieces(change.to).has(`monster:${icon.monster}`)).toBe(true)
        expect(planBoardMotion({ ...change, action: anAction(table.seat) }).motions).toEqual([])
    })

    it('S38 R-3.14.2 a crowned seal slides in under the serf, off its centre', async () => {
        const table = await emptyTable()
        const { id } = Spaces[0]
        table.host.edit((state) => {
            state.spaces[id].serf = { playerId: table.other }
        })
        const { motions, tokens } = planBoardMotion({
            ...changeFrom(table, (to) => {
                to.spaces[id].serf = { playerId: table.other, immune: true }
            }),
            action: anAction(table.seat)
        })
        expect(tokens[0]).toMatchObject({ face: { kind: 'seal' }, layer: 'under' })
        const { serf } = spaceGeometry(id)
        const end = motions[0].path?.at(-1)
        assertExists(end, 'The seal flies a path')
        expect(end.x).toBe(serf.x + ImmunitySealShift)
        expect(motions[0].path?.[0].y).toBeGreaterThan(end.y)
    })
})

describe('R-1.1 goods between spaces and guild areas', () => {
    it('R-1.1 fly a short arc from the barn to the market, leaving the stack', async () => {
        const scene = await Scenes.goods()
        const { motions, tokens } = planBoardMotion(scene)
        expect(tokens.map(({ face }) => face.kind)).toEqual(['good'])
        const flight = motions.find(({ path }) => path)
        const path = flight?.path
        assertExists(path, 'R-1.1 The good flies')
        const [start, ...rest] = path
        const end = rest.at(-1)
        const middle = rest[Math.floor(rest.length / 2) - 1]
        if (!end || !middle) {
            throw new Error('A flight')
        }
        expect(middle.y).toBeLessThan((start.y + end.y) / 2 - 20)
        expect(motions).toContainEqual(
            expect.objectContaining({
                target: { piece: `good:${FarmerBarn.id}:${MarketSpaces[0].good}:1` },
                opacity: 0
            })
        )
    })

    it('Contract, Desk layout: with the West side open, the barn-to-market good is the flight layer’s, from one upright area to the other', async () => {
        const scene = await Scenes.goods()
        const west = ['alchemist', 'merchant', 'farmer'] as const
        const east = ['knight', 'noble', 'monk'] as const
        const { tokens, motions } = planBoardMotion({ ...scene, apart: west })
        expect(tokens).toEqual([])
        expect(motions.filter(({ row }) => row === 'goods')).toEqual([])
        const [market] = MarketSpaces
        const goods = planFlights({ ...scene, apart: west }).flights.filter(
            ({ row }) => row === 'goods'
        )
        expect(goods).toHaveLength(1)
        const [good] = goods
        expect(good.from).toMatchObject({
            kind: 'board',
            piece: `good:${FarmerBarn.id}:${market.good}:1`,
            hide: true
        })
        const landing = good.legs.at(-1)?.to
        expect(landing?.kind === 'board' ? guildAreaAt(landing.point) : undefined).toBe('merchant')
        expect(planBoardMotion({ ...scene, apart: east }).tokens).toHaveLength(1)
        const eastGoods = planFlights({ ...scene, apart: east }).flights
        expect(eastGoods.filter(({ row }) => row === 'goods')).toEqual([])
    })

    it('R-1.1 go one after another, a few frames apart', async () => {
        const table = await emptyTable()
        const [first, second] = [Spaces[0].id, Spaces[1].id]
        const [good, next] = Goods
        table.host.edit((state) => {
            state.guilds.farmer.barn[good] = 2
            state.guilds.farmer.barn[next] = 2
        })
        const { motions } = planBoardMotion({
            ...changeFrom(table, (to) => {
                to.guilds.farmer.barn[good] = 1
                to.guilds.farmer.barn[next] = 1
                to.spaces[first].goods[good] = 1
                to.spaces[second].goods[next] = 1
            }),
            action: anAction(table.seat)
        })
        const flights = motions.filter(({ path }) => path)
        expect(flights).toHaveLength(2)
        const gap = flights[1].at - flights[0].at
        expect(gap).toBeGreaterThan(0)
        expect(gap).toBeLessThan(0.1)
    })

    it('R-1.1 a good that left for a seat has no pair: its flight is the seat panel layer’s', async () => {
        const table = await emptyTable()
        const [good] = Goods
        const space = Spaces[0].id
        table.host.edit((state) => {
            state.spaces[space].goods[good] = 1
        })
        const { motions, tokens } = planBoardMotion({
            ...changeFrom(table, (to) => {
                to.spaces[space].goods[good] = 0
            }),
            action: anAction(table.seat)
        })
        expect(tokens).toEqual([])
        expect(motions).toEqual([])
    })
})

describe('R-4.11.1 the die, the tile and R-4.12 the dawn', () => {
    it('R-4.11.1 the die tumbles for every face, a reroll again, and the stack named pulses', async () => {
        const { die } = await systemScenes()
        if (!isRollProgressDie(die.action)) {
            throw new Error('A die')
        }
        const action: RollProgressDie = {
            ...die.action,
            metadata: { faces: ['desert', 'forest'] }
        }
        const { motions, tokens } = planBoardMotion({ ...die, action })
        const tumbles = motions.filter(({ turns }) => turns === 1)
        expect(tumbles).toHaveLength(2)
        expect(tumbles[1].at).toBeGreaterThanOrEqual(tumbles[0].at + tumbles[0].duration)
        expect(tokens.map(({ face }) => face)).toEqual([
            expect.objectContaining({ kind: 'die', number: 4 }),
            expect.objectContaining({ kind: 'die', number: 3 })
        ])
        const pulse = motions.find(({ pulse: swell }) => swell)
        expect(pulse?.target).toEqual({ piece: 'stack:forest' })
        expect(pulse?.at).toBeGreaterThanOrEqual(tumbles[1].at + tumbles[1].duration)
    })

    it('R-4.11-H2 the tile removed fades out of its stack', async () => {
        const scene = await Scenes.tiles()
        const { motions, tokens } = planBoardMotion(scene)
        const tile = tokens.find(({ face }) => face.kind === 'tile')
        expect(tile).toBeDefined()
        expect(
            motions
                .filter(
                    ({ target, row }) =>
                        row === 'tiles' && 'token' in target && target.token === tile?.id
                )
                .at(-1)?.opacity
        ).toBe(0)
    })

    it('R-4.12 the epoch marker goes to the next ray and glows; no score disc slides', async () => {
        const { dawn } = await systemScenes()
        if (!isBeginDawn(dawn.action)) {
            throw new Error('A dawn')
        }
        const action: BeginDawn = dawn.action
        const rows = action.metadata?.sheet
        assertExists(rows, 'R-4.12 The dawn carries its sheet')
        expect(rows.length).toBeGreaterThan(1)
        const { from, to } = dawn
        expect(to.epoch).not.toBe(from.epoch)
        const { motions, tokens } = planBoardMotion({ from, to, action })
        const epoch = motions.find(({ target }) => sameTarget(target, { piece: 'epoch-marker' }))
        assertExists(epoch, 'R-4.12 The epoch marker moves')
        expect(epoch.duration).toBeGreaterThan(0)
        expect(tokens.map(({ face }) => face.kind)).toContain('glow')
        expect(
            motions.some(({ target }) => 'piece' in target && target.piece.startsWith('score:'))
        ).toBe(false)
    })
})

describe('R-4.8.2 combat', () => {
    it("R-3.14.1 the flipped Defend flies from its seat's hand to the tally, then its vp; the board draws no card", async () => {
        const { answers, table } = await conquerAnswered(['defend', 'tax'], true)
        const plans = answers.map((heard) => {
            assertExists(heard, 'Every seat heard the answer')
            return planFlights(heard).flights
        })
        const [card] = plans[0].filter(({ row }) => row === 'cards')
        expect(card).toMatchObject({
            face: { kind: 'card', card: 'defend', playerId: table.other },
            from: { kind: 'hand', playerId: table.other, card: 'defend' },
            legs: [{ to: { kind: 'board', piece: 'tally:shield' } }]
        })
        const score = plans[0].find(({ row }) => row === 'score')
        assertExists(score, 'The flip scores its vp')
        expect(score.legs[0].at).toBeGreaterThan(card.legs[0].at)
        // R-5-H1
        expect(plans[1]).toEqual(plans[0])
        expect(plans[2]).toEqual(plans[0])
        const [heard] = answers
        assertExists(heard, 'The answer was heard')
        expect(planBoardMotion(heard).tokens.map(({ face }) => face.kind)).not.toContain('defend')
    })

    it('R-4.8.2 the tally rests with both totals, nothing drawn over the space, and what follows waits for it', async () => {
        const commit = await conquerCommitted()
        const { action } = commit
        assertExists(isCommitAttack(action) ? action.metadata : undefined, 'The fight was settled')
        const { motions, tokens, flightsAt } = planBoardMotion(commit)
        expect(tokens).toEqual([])
        expect(motions).toEqual([])
        expect(flightsAt).toBe(TallyRest)
        const { duration } = await animate(commit)
        expect(duration).toBe(TallyRest)
    })
})

describe('R-3.14.2 Royal Immunity', () => {
    async function immunity() {
        const table = await askedToStarve(['defend', 'tax'])
        host = table.host
        const starve = table.session.gameState.flow.starve
        assertExists(starve, 'The starve is asked')
        const heard = listen(table.session)
        await table.host.send(table.other, {
            type: ActionType.AnswerStarve,
            royalImmunity: true,
            revealsInfo: true
        })
        await settled(table.session)
        const answer = heard.find(({ action }) => action.type === ActionType.AnswerStarve)
        assertExists(answer, 'The answer was heard')
        return { table, starve, answer }
    }

    it('R-3.14.2 the card flies from the hand to the marker first; the food follows; the board waits for the card', async () => {
        const { table, starve, answer } = await immunity()
        const { flights } = planFlights(answer)
        const [card] = flights
        expect(card).toMatchObject({
            row: 'cards',
            face: { kind: 'card', card: 'defend', playerId: table.other },
            from: { kind: 'hand', playerId: table.other, card: 'defend' },
            legs: [{ to: { kind: 'board', point: spaceGeometry(starve.spaceId)[starve.role] } }]
        })
        const food = flights.find(({ row }) => row === 'goods')
        assertExists(food, 'A food flies from the panel')
        expect(food.legs[0].at).toBeGreaterThan(card.legs[0].at)
        const board = planBoardMotion({ ...answer, flightRoom: planFlights(answer).seconds })
        expect(board.flightsAt).toBe(0)
        const seal = board.motions.find(({ row, reveal }) => row === 'markers' && reveal)
        assertExists(seal, 'The seal drops in')
        expect(seal.at).toBeGreaterThanOrEqual(card.legs[0].duration)
    })

    it('R-3.14.2 the seal drops in under the marker, off its centre so its crown shows', async () => {
        const { starve, answer } = await immunity()
        const { motions } = planBoardMotion(answer)
        const seal = motions.find(({ row, reveal }) => row === 'markers' && reveal)
        const end = seal?.path?.at(-1)
        assertExists(end, 'The seal slides to its place')
        const marker = spaceGeometry(starve.spaceId)[starve.role]
        expect(end.x).toBe(marker.x + ImmunitySealShift)
    })
})

describe('R-5-H1 no motion differs by what another seat holds', () => {
    it('R-5-H1 every seat of one Defend answer plans the same, holding the card or not', async () => {
        const { answers } = await conquerAnswered(['defend', 'tax'], true)
        const plans = answers.map((heard) => {
            if (!heard) {
                throw new Error('Every seat heard the answer')
            }
            return { board: planBoardMotion(heard), flights: planFlights(heard) }
        })
        expect(plans[0].flights.flights.length).toBeGreaterThan(0)
        expect(plans[1]).toEqual(plans[0])
        expect(plans[2]).toEqual(plans[0])
    })

    it('R-5-H1 no flip: a defender holding Defend and one who does not show the same motion', async () => {
        const held = await conquerAnswered(['defend', 'tax'], false)
        const heldPlans = held.answers.map((heard) => heard && planBoardMotion(heard))
        host?.close()
        const none = await conquerAnswered(['tax', 'guild'], false)
        const nonePlans = none.answers.map((heard) => heard && planBoardMotion(heard))
        expect(heldPlans[0]).toEqual(nonePlans[0])
        expect(heldPlans[2]).toEqual(nonePlans[2])
        expect(heldPlans[1]).toEqual(nonePlans[1])
    })

    it('R-5-H1 a Move plans the same whatever the seats hold, and reads no hand, pouch, writ or charter', async () => {
        const scene = await walkScene()
        const plain = planBoardMotion(scene)
        for (const state of [scene.from, scene.to]) {
            for (const player of state.players) {
                for (const field of ['hand', 'writs', 'sealedCharters', 'pouchGood']) {
                    Object.defineProperty(player, field, {
                        get() {
                            throw new Error(`The plan read ${field}`)
                        }
                    })
                }
            }
            Object.defineProperty(state, 'vault', {
                get() {
                    throw new Error('The plan read the vault')
                }
            })
        }
        expect(planBoardMotion(scene)).toEqual(plain)
        expect(planDirect(scene).motions).toEqual(planDirect(scene).motions)
    })
})

describe('System Actions after one user Action, and the gate', () => {
    beforeAll(() => {
        // The presenter plays them for real: a spec need not wait as long as a player.
        new AnimationContext().actionTimeline.parent?.timeScale(40)
    })

    it('R-4.11.1 R-4.12 they play in sequence, from where the last left off, gated all the while', async () => {
        const { game, session } = await roundEndScene()
        const surface = new BoardSurface(fixedPieces(session.gameState))
        surface.mount(session.boardAnimator)
        const heard = listen(session)
        const shownBefore = session.gameState
        const gate: {
            readonly updating: boolean
            readonly shown: boolean
            readonly offered: number
        }[] = []
        surface.onWrite = () => {
            gate.push({
                updating: session.updatingVisibleState,
                shown: session.gameState === shownBefore,
                offered: session.boardOffer.targets.size
            })
        }
        await forfeitAll(game, session)
        expect(heard.some(({ action }) => isRollProgressDie(action))).toBe(true)
        expect(heard.some(({ action }) => isBeginDawn(action))).toBe(true)
        expect(gate.length).toBeGreaterThan(0)
        expect(gate.every(({ updating }) => updating)).toBe(true)
        expect(gate.every(({ offered }) => offered === 0)).toBe(true)
        const die = surface.log.indexOf('[data-motion="progress-die"]')
        const lastDie = surface.log.lastIndexOf('[data-motion="progress-die"]')
        const epoch = surface.log.indexOf('[data-motion="epoch-marker"]')
        expect(die).toBeGreaterThanOrEqual(0)
        expect(epoch).toBeGreaterThan(lastDie)
        expect(session.boardAnimator.tokens).toEqual([])
        for (const element of surface.elements.values()) {
            expect(element.attributes.size).toBe(0)
        }
    }, 30000)

    it("R-3.2 the seat's own Move: the gate is shut from the first write, and the board offers nothing", async () => {
        const table = await emptyTable()
        const { host: game, seat } = table
        game.edit((state) => addPawn(state, seat, 'knight', 'space.desert.3'))
        const session = await game.openSeat(seat)
        await settled(session)
        const walker = session.gameState.getPlayerState(seat).pawns.find(({ spaceId }) => spaceId)
        assertExists(walker, 'R-3.6 The seat has a pawn on the board')
        const surface = new BoardSurface([`pawn:${seat}:${walker.n}`])
        surface.mount(session.boardAnimator)
        session.pressTurnCard('move')
        flushSync()
        await session.pressTurnTarget(spaceTarget('space.desert.1'))
        flushSync()
        let gated = false
        let offered = -1
        surface.onWrite = () => {
            if (offered < 0) {
                gated = session.updatingVisibleState
                offered = session.boardOffer.targets.size
            }
        }
        await session.sendTurnCard()
        await settled(session)
        expect(gated).toBe(true)
        expect(offered).toBe(0)
        expect(game.sent.get(seat)).toHaveLength(1)
        expect(session.updatingVisibleState).toBe(false)
    }, 30000)
})

describe('R-1.2 history and interruption', () => {
    it('R-1.2 a state-only step plays only the interpolation, and no cinematic', async () => {
        const scene = await walkScene()
        const { motions } = planDirect(scene)
        expect(motions).toHaveLength(1)
        expect(motions[0].path).toHaveLength(2)
        expect(motions[0].row).toBe('pieces')
    })

    it('R-1.2 a publish in mid-tween leaves no piece part way, and a stale tween writes nothing', async () => {
        const scene = await walkScene()
        const { surface, context, animator } = await animate(scene)
        const timeline = context.actionTimeline
        timeline.pause()
        timeline.time(timeline.duration() / 2)
        const walking = [...surface.elements.values()].find(
            (element) => element.attributes.size > 0
        )
        expect(walking).toBeDefined()
        animator.settle()
        expect(walking?.attributes.size).toBe(0)
        const writes = walking?.writes.length
        timeline.progress(1)
        expect(walking?.attributes.size).toBe(0)
        expect(walking?.writes.length).toBe(writes)
    })

    it('R-1.2 no surface mounted, no motion and nothing to wait for', async () => {
        const scene = await walkScene()
        const context = new AnimationContext()
        await new BoardAnimator(() => false).onGameStateChange({
            ...scene,
            animationContext: context
        })
        expect(context.actionTimeline.duration()).toBe(0)
    })

    it('S65 under reduced motion a state-only step asks for nothing', async () => {
        const scene = await walkScene()
        const { duration } = await animate({ from: scene.from, to: scene.to }, { reduced: true })
        expect(duration).toBe(0)
    })
})
