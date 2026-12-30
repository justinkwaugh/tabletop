import type { Point } from '@tabletop/common'
import {
    BuildFault,
    BuildStatus,
    DIMENSIONS,
    FloorKind,
    MachineState,
    ROTATIONS,
    StationKind,
    SubmitBuild,
    WithdrawBuild,
    accessibleLevel,
    brochuresOf,
    buildProblems,
    contains,
    draftLayout,
    emptyOrder,
    floorRect,
    hasAccess,
    indicatorLimit,
    kindOf,
    ownSupply,
    stationRect,
    type Brochure,
    type BuildOrder,
    type BuildProblem,
    type Cell,
    type Dimension,
    type FactoryLayout,
    type HydratedHorselessPlayerState,
    type PlacedStation,
    type Placement,
    type StationType
} from '@tabletop/horseless-carriage'
import {
    UPRIGHT,
    cellAt,
    centerOf,
    expansionPlaces,
    fitOver,
    flipped,
    flippedExpansion,
    isFlippable,
    isTurnable,
    nearestExpansion,
    nearestFit,
    turned,
    turnedExpansion,
    type Pose
} from '$lib/factory/placing.js'
import {
    arrowCells,
    countArrows,
    isEmptyPlan,
    isSameCell,
    ownPieces,
    withArrow,
    withExpansion,
    withStation,
    withStationAt,
    withStationMoved,
    withoutStation
} from '$lib/factory/planning.js'
import { SavedPlans, type PlanOwner } from '$lib/factory/savedPlan.js'
import { isUnfinished } from '$lib/words/buildWords.js'
import type { HorselessGameSession } from './session.svelte.js'
import type { PlanChange, Tool } from './stagedSelection.js'

/** The colors of arrow a station can still have, with how many of each. */
export type ArrowOffer = { dimension: Dimension; left: number }

type Held =
    | { kind: 'station'; station: PlacedStation; grip: Point; placement: Placement }
    | { kind: 'expansion'; grip: Point; placement: Placement }

function piecesOf(problems: readonly BuildProblem[]): Set<string> {
    return new Set(problems.flatMap(({ pieces }) => pieces))
}

/** The player's own build of the year, laid out on their floor before it is handed in. */
export class WorksDesk {
    private readonly saved = new SavedPlans()

    constructor(private readonly session: HorselessGameSession) {}

    building: boolean = $derived.by(
        () => this.session.acting && this.session.machineState === MachineState.Building
    )

    waiting: boolean = $derived.by(
        () =>
            !this.session.isViewingHistory &&
            this.session.machineState === MachineState.Building &&
            this.session.me?.building === BuildStatus.Submitted
    )

    private base: BuildOrder = $derived.by(() => {
        const { me } = this.session
        const saved = me && this.building ? this.saved.find(this.ownerOf(me)) : undefined
        return saved ?? me?.order ?? emptyOrder()
    })

    plan: BuildOrder = $derived.by(() => this.session.chosen('plan') ?? this.base)
    isEmpty: boolean = $derived(isEmptyPlan(this.plan))
    settled: FactoryLayout | undefined = $derived.by(() =>
        this.session.me ? draftLayout(this.session.me.factory, this.plan) : undefined
    )

    // What a finger or the mouse is dragging just now.
    private held: Held | undefined = $state.raw()
    aim: Point | undefined = $state.raw()
    /** A part being dragged from the belt, and where on the screen it is. */
    carried: { type: StationType; screen: Point } | undefined = $state.raw()
    /** The point of the floor under a point of the screen, set by the floor while it is shown. */
    floorAt: ((screen: Point) => Point | undefined) | undefined
    /** Whether the last press was on a spot too small for the station in hand. */
    lacksRoom: boolean = $state(false)

    /** The plan as it is drawn, with a dragged piece where it would come to lie. */
    shown: BuildOrder = $derived.by(() => {
        const { held, plan } = this
        const { me } = this.session
        if (!held || !me) return plan
        return held.kind === 'expansion'
            ? withExpansion(plan, held.placement)
            : withStationAt(me.factory, plan, held.station, held.placement)
    })

    layout: FactoryLayout | undefined = $derived.by(() =>
        this.held && this.session.me
            ? draftLayout(this.session.me.factory, this.shown)
            : this.settled
    )

    get isHolding(): boolean {
        return this.held !== undefined
    }

    problems: BuildProblem[] = $derived.by(() => {
        const { me, gameState } = this.session
        return this.building && me ? buildProblems(gameState, me, this.plan) : []
    })

    /** What stands in the way beyond what is merely missing yet. */
    faults: BuildProblem[] = $derived(
        this.problems.filter(
            ({ fault }) =>
                fault !== BuildFault.ExpansionMissing && fault !== BuildFault.FirstDepartments
        )
    )
    faulty: ReadonlySet<string> = $derived(piecesOf(this.faults.filter((it) => !isUnfinished(it))))
    unfinished: ReadonlySet<string> = $derived(piecesOf(this.faults.filter(isUnfinished)))
    /** The first thing that each unfinished station waits for. */
    needs: ReadonlyMap<string, BuildProblem> = $derived.by(() => {
        const waiting = this.faults
            .filter(isUnfinished)
            .flatMap((problem) =>
                problem.pieces
                    .filter((id) => this.settled?.station(id))
                    .map((id): [string, BuildProblem] => [id, { ...problem, pieces: [id] }])
            )
        return new Map(waiting.toReversed())
    })
    needsExpansion: boolean = $derived(
        this.problems.some(({ fault }) => fault === BuildFault.ExpansionMissing)
    )
    ready: boolean = $derived(this.building && this.problems.length === 0)

    brochures: Brochure[] = $derived.by(() => {
        const { me, gameState } = this.session
        return me && this.settled ? brochuresOf(gameState, me, this.settled) : []
    })

    get tool(): Tool | undefined {
        return this.building ? this.session.chosen('tool') : undefined
    }

    /** The station the player is busy with: the one chosen, or the one an arrow goes to. */
    chosen: PlacedStation | undefined = $derived.by(() => {
        const { tool } = this
        const id = tool && 'stationId' in tool ? tool.stationId : undefined
        return id === undefined ? undefined : this.layout?.station(id)
    })

    arrowOffers: ArrowOffer[] = $derived.by(() =>
        this.chosen ? this.offersFor(this.chosen, this.shown) : []
    )

    arrowCells: Cell[] = $derived.by(() => {
        const { tool, chosen, layout } = this
        return tool?.kind === 'arrow' && chosen && layout ? arrowCells(layout, chosen) : []
    })

    /** Stations of earlier years that could have another arrow by now. */
    improvable: PlacedStation[] = $derived.by(() => {
        const { settled } = this
        if (!this.building || !settled || !this.session.me) return []
        return this.session.me.factory.stations.filter(
            (station) =>
                this.offersFor(station, this.plan).length > 0 &&
                arrowCells(settled, station).length > 0
        )
    })

    private pose: Pose = $state.raw(UPRIGHT)

    /** Where the station in hand would come to lie. */
    ghost: { type: StationType; placement: Placement } | undefined = $derived.by(() => {
        const { tool, aim, settled, carried } = this
        if (tool?.kind !== 'station' || !aim || !settled) return undefined
        const placement = carried
            ? this.fitNear(settled, tool.type, aim)
            : this.fitFor(settled, tool.type, aim)
        return placement && { type: tool.type, placement }
    })

    private places: Placement[] = $derived.by(() =>
        this.session.me ? expansionPlaces(this.session.me.factory) : []
    )

    /** Where the new floor would come to lie, until it is laid. */
    floorGhost: Placement | undefined = $derived.by(() =>
        this.aim ? this.floorFor(this.aim) : undefined
    )

    levelOf(dimension: Dimension): number {
        const { me, gameState } = this.session
        return me ? accessibleLevel(gameState, me.playerId, dimension) : 0
    }

    isAccessible(type: StationType): boolean {
        const { me, gameState } = this.session
        return me !== undefined && hasAccess(gameState, me.playerId, type)
    }

    /** How many of a station the player could still add to the plan. */
    leftOf(type: StationType): number {
        const { me, gameState } = this.session
        const planned = this.plan.stations.filter((station) => station.type === type).length
        // The factory opens with one department of each kind.
        if (gameState.year === 0) return 1 - planned
        const own = ownSupply(type)
        const left = own === undefined ? gameState.supplyLeft(type) : own - (me?.countOf(type) ?? 0)
        return left - planned
    }

    private offersFor(station: PlacedStation, plan: BuildOrder): ArrowOffer[] {
        const { me, gameState } = this.session
        if (!me || kindOf(station.type) !== StationKind.Technology) return []
        const arrows = [...me.factory.indicators, ...plan.indicators]
        return DIMENSIONS.flatMap((dimension) => {
            const limit = indicatorLimit(gameState, me.playerId, station.type, dimension)
            const left = limit - countArrows(arrows, station.id, dimension)
            return left > 0 ? [{ dimension, left }] : []
        })
    }

    private fitFor(layout: FactoryLayout, type: StationType, point: Point) {
        const cell = cellAt(point)
        const { pose } = this
        return (
            fitOver(layout, type, pose, cell) ??
            (isTurnable(type) ? fitOver(layout, type, turned(type, pose), cell) : undefined)
        )
    }

    // A part that is dragged comes to lie round its own middle.
    private fitNear(layout: FactoryLayout, type: StationType, point: Point) {
        const { pose } = this
        const reach = { reach: 2.5 }
        return (
            nearestFit(layout, type, pose, point, reach) ??
            (isTurnable(type)
                ? nearestFit(layout, type, turned(type, pose), point, reach)
                : undefined)
        )
    }

    private commit(plan: BuildOrder, next?: Tool) {
        if (!this.building || this.session.busy) return
        this.layBase()
        this.session.push('plan', plan)
        if (next) this.session.suggest('tool', next)
    }

    // What Undo goes back to from the first change.
    private layBase() {
        if (this.session.chosen('plan') === undefined) this.session.suggest('plan', this.base)
    }

    // Where a piece lies is no step of its own for Undo.
    private amend(change: PlanChange, next: Tool) {
        if (!this.building || this.session.busy) return
        this.layBase()
        this.session.amendPlan(change)
        this.session.suggest('tool', next)
    }

    private moveStation(stationId: string, placement: Placement) {
        const { me } = this.session
        if (!me) return
        this.amend((plan) => withStationMoved(me.factory, plan, stationId, placement), {
            kind: 'chosen',
            stationId
        })
    }

    private moveExpansion(placement: Placement) {
        this.amend((plan) => plan.expansion && withExpansion(plan, placement), {
            kind: 'expansion'
        })
    }

    private ownerOf({ playerId, order }: HydratedHorselessPlayerState): PlanOwner {
        const { gameState, isDeveloperHarness } = this.session
        const { gameId, year } = gameState
        // A prepared position of the harness starts over whenever it is opened.
        const isScenario = isDeveloperHarness && gameId.startsWith('scenario-')
        return { gameId, playerId, year, handedIn: order, isScenario }
    }

    /** Stores the plan as it now stands, after a change or an Undo. */
    keepSaved() {
        const { me } = this.session
        if (me && this.building) this.saved.keep(this.ownerOf(me), this.plan)
    }

    take(tool: Tool) {
        if (!this.building) return
        const { tool: current } = this
        const isSame = current !== undefined && JSON.stringify(current) === JSON.stringify(tool)
        if (!isSame) this.pose = UPRIGHT
        this.aim = undefined
        this.lacksRoom = false
        this.session.showWorks()
        this.session.choose('tool', isSame ? undefined : tool)
    }

    drop() {
        if (this.tool) this.session.choose('tool', undefined)
    }

    /** Whether something placed this year could stay as it is. */
    canAccept: boolean = $derived.by(() => {
        const { tool, chosen, plan } = this
        if (tool?.kind === 'expansion') return plan.expansion !== undefined
        if (!chosen) return false
        const hasArrow = this.ownArrows(chosen.id).length > 0
        return hasArrow || (tool?.kind !== 'arrow' && this.isPlanned(chosen.id))
    })

    /** Leaves what was placed where it is. */
    accept() {
        if (this.canAccept) this.drop()
    }

    /** A press on the floor. */
    press(point: Point) {
        const { tool, settled } = this
        if (!settled || !this.building) return
        const cell = cellAt(point)
        if (tool?.kind === 'arrow' && this.arrowCells.some((free) => isSameCell(free, cell))) {
            this.putArrow(tool.stationId, tool.dimension, cell)
            return
        }
        // Once it is laid only a drag moves it, so that a press elsewhere leaves it alone.
        const floor = this.floorFor(point)
        if (floor) {
            this.commit(withExpansion(this.plan, floor), { kind: 'expansion' })
            return
        }
        const [piece] = settled.piecesAt(cell)
        if (piece) {
            if ('station' in piece) this.choose(piece.station.id)
            else this.choose(piece.indicator.stationId)
            return
        }
        if (tool?.kind === 'station') this.put(tool.type, point)
        else if (this.isOnExpansion(cell)) this.take({ kind: 'expansion' })
        else this.drop()
    }

    isOnExpansion(cell: Cell): boolean {
        const { expansion } = this.shown
        return (
            expansion !== undefined &&
            contains(floorRect({ kind: FloorKind.Expansion, ...expansion }), cell)
        )
    }

    private choose(stationId: string) {
        if (this.tool?.kind === 'chosen' && this.tool.stationId === stationId) this.drop()
        else this.session.choose('tool', { kind: 'chosen', stationId })
    }

    private put(type: StationType, point: Point) {
        const { settled } = this
        const placement = settled && this.fitFor(settled, type, point)
        this.lacksRoom = placement === undefined
        if (placement) this.place(type, placement)
    }

    private place(type: StationType, placement: Placement) {
        const { plan, id } = withStation(this.plan, this.session.year, type, placement)
        this.aim = undefined
        this.commit(plan, this.nextArrow(id, plan) ?? { kind: 'chosen', stationId: id })
    }

    /** Drags a part from the belt to a point of the screen. */
    carry(type: StationType, screen: Point) {
        if (!this.building || this.session.busy) return
        const { tool } = this
        if (tool?.kind !== 'station' || tool.type !== type) this.take({ kind: 'station', type })
        this.carried = { type, screen }
        this.aim = this.floorAt?.(screen)
    }

    /** Lets go of a part from the belt, which goes back unless it is over the floor. */
    setDown() {
        const { carried, ghost, aim } = this
        this.stopCarrying()
        if (!carried) return
        this.lacksRoom = aim !== undefined && ghost === undefined
        if (ghost) this.place(ghost.type, ghost.placement)
        else if (!aim) this.drop()
    }

    takeBack() {
        if (!this.carried) return
        this.stopCarrying()
        this.drop()
    }

    private stopCarrying() {
        this.carried = undefined
        this.aim = undefined
    }

    /** The first arrow a station still lacks, so that it can be placed at once. */
    private nextArrow(stationId: string, plan: BuildOrder): Tool | undefined {
        const { me } = this.session
        const layout = me && draftLayout(me.factory, plan)
        const station = layout?.station(stationId)
        if (!layout || !station || arrowCells(layout, station).length === 0) return undefined
        const [offer] = this.offersFor(station, plan)
        return offer && { kind: 'arrow', stationId, dimension: offer.dimension }
    }

    private putArrow(stationId: string, dimension: Dimension, { x, y }: Cell) {
        const plan = withArrow(this.plan, { x, y, dimension, stationId })
        this.commit(plan, this.nextArrow(stationId, plan) ?? { kind: 'chosen', stationId })
    }

    chooseArrow(dimension: Dimension) {
        if (!this.chosen) return
        this.session.choose('tool', { kind: 'arrow', stationId: this.chosen.id, dimension })
    }

    isPlanned(stationId: string): boolean {
        return this.plan.stations.some(({ id }) => id === stationId)
    }

    ownArrows(stationId: string): BuildOrder['indicators'] {
        return this.plan.indicators.filter((arrow) => arrow.stationId === stationId)
    }

    /** Takes this year's floor or station out of the plan, or the new arrows of an older station. */
    remove() {
        const { tool, chosen, plan } = this
        if (tool?.kind === 'expansion') this.commit(withExpansion(plan, undefined))
        else if (chosen && (this.isPlanned(chosen.id) || this.ownArrows(chosen.id).length > 0)) {
            this.commit(withoutStation(plan, chosen.id))
        }
    }

    /** Starts the plan over, with nothing left for Undo to bring back. */
    clear() {
        if (this.building) this.session.suggest('plan', emptyOrder())
    }

    /** Turns what is in hand, or what was placed last. */
    turn() {
        const { tool, chosen } = this
        if (!this.building) return
        if (tool?.kind === 'station') this.pose = turned(tool.type, this.pose)
        else if (tool?.kind === 'expansion') this.turnExpansion()
        else if (chosen && isTurnable(chosen.type)) this.lay(turned(chosen.type, chosen))
    }

    /** Whether there is something in hand, or placed last, that can be mirrored. */
    isFlipping: boolean = $derived.by(() => {
        const { tool, chosen } = this
        if (tool?.kind === 'expansion') return true
        if (tool?.kind === 'station') return isFlippable(tool.type)
        return chosen !== undefined && isFlippable(chosen.type) && this.isPlanned(chosen.id)
    })

    flip() {
        const { tool, chosen } = this
        if (!this.building) return
        if (tool?.kind === 'expansion') this.flipExpansion()
        else if (tool?.kind === 'station' && isFlippable(tool.type)) this.pose = flipped(this.pose)
        else if (chosen && isFlippable(chosen.type)) this.lay(flipped(chosen))
    }

    // Round its own middle, a few cells away if it has to be.
    private lay(pose: Pose) {
        const { chosen, settled, plan } = this
        const station = plan.stations.find(({ id }) => id === chosen?.id)
        if (!station || !settled) return
        const middle = centerOf(stationRect(station))
        const placement = nearestFit(settled, station.type, pose, middle, {
            own: ownPieces(plan, station.id),
            reach: 5
        })
        if (placement) this.moveStation(station.id, placement)
    }

    // Once it is laid only a drag moves it, so that a press elsewhere leaves it alone.
    private floorFor(point: Point): Placement | undefined {
        const { tool, settled, plan } = this
        const cell = cellAt(point)
        if (tool?.kind !== 'expansion' || plan.expansion || !settled || settled.isOpen(cell)) {
            return undefined
        }
        return nearestExpansion(this.places, this.pose, point)
    }

    private turnExpansion() {
        const { expansion } = this.plan
        if (expansion) this.moveExpansion(turnedExpansion(this.places, expansion))
        else {
            const rotation = ROTATIONS[(this.pose.rotation + 1) % ROTATIONS.length]
            this.pose = { ...this.pose, rotation }
        }
    }

    private flippedFloor: Placement | undefined = $derived.by(() =>
        this.plan.expansion ? flippedExpansion(this.places, this.plan.expansion) : undefined
    )
    // The plan in which the new floor could not be mirrored.
    private stuck: BuildOrder | undefined = $state.raw()

    canFlip: boolean = $derived.by(
        () => this.tool?.kind !== 'expansion' || this.flippedFloor !== undefined
    )
    /** Whether the player tried to mirror the new floor where it cannot be. */
    lacksFlip: boolean = $derived.by(
        () => this.tool?.kind === 'expansion' && this.stuck === this.plan
    )

    private flipExpansion() {
        if (!this.plan.expansion) this.pose = flipped(this.pose)
        else if (this.flippedFloor) this.moveExpansion(this.flippedFloor)
        else this.stuck = this.plan
    }

    /** The cells round the factory in which the next piece of floor may lie. */
    expansionRoom: Placement[] = $derived.by(() =>
        this.tool?.kind === 'expansion' ? this.places : []
    )

    /** Whether a piece at this point would come along with the pointer. */
    isDraggable(point: Point): boolean {
        const { tool, plan } = this
        if (!this.building || this.session.busy) return false
        const cell = cellAt(point)
        if (tool?.kind === 'expansion') return this.isOnExpansion(cell)
        if (tool?.kind === 'station') return false
        return plan.stations.some((station) => contains(stationRect(station), cell))
    }

    grab(point: Point) {
        const cell = cellAt(point)
        const { expansion, stations } = this.plan
        if (this.tool?.kind === 'expansion' && expansion) {
            const middle = centerOf(floorRect({ kind: FloorKind.Expansion, ...expansion }))
            const grip = { x: point.x - middle.x, y: point.y - middle.y }
            this.held = { kind: 'expansion', grip, placement: expansion }
            return
        }
        const station = stations.find((candidate) => contains(stationRect(candidate), cell))
        if (!station) return
        const middle = centerOf(stationRect(station))
        this.held = {
            kind: 'station',
            station,
            grip: { x: point.x - middle.x, y: point.y - middle.y },
            placement: station
        }
        this.session.choose('tool', { kind: 'chosen', stationId: station.id })
    }

    dragTo(point: Point) {
        const { held, settled, plan } = this
        if (!held || !settled) return
        const middle = { x: point.x - held.grip.x, y: point.y - held.grip.y }
        if (held.kind === 'expansion') {
            const placement = nearestExpansion(this.places, held.placement, middle)
            if (placement) this.held = { ...held, placement }
            return
        }
        const { station } = held
        const placement = nearestFit(settled, station.type, station, middle, {
            own: ownPieces(plan, station.id),
            reach: 6
        })
        if (placement) this.held = { ...held, placement }
    }

    release() {
        const { held } = this
        this.held = undefined
        if (!held) return
        const before = held.kind === 'expansion' ? this.plan.expansion : held.station
        const isMoved =
            before?.x !== held.placement.x ||
            before.y !== held.placement.y ||
            before.rotation !== held.placement.rotation ||
            before.mirrored !== held.placement.mirrored
        if (!isMoved) return
        if (held.kind === 'expansion') this.moveExpansion(held.placement)
        else this.moveStation(held.station.id, held.placement)
    }

    letGo() {
        this.held = undefined
    }

    async submit() {
        const { me } = this.session
        if (!me || !this.ready) return
        const { stations, indicators, expansion } = this.plan
        await this.session.submit(
            this.session.createPlayerAction(SubmitBuild, {
                order: { stations, indicators, ...(expansion ? { expansion } : {}) }
            })
        )
    }

    async withdraw() {
        if (!this.waiting) return
        await this.session.submit(this.session.createPlayerAction(WithdrawBuild, {}))
    }
}
