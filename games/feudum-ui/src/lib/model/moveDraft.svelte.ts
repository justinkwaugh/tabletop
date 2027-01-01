import { assertExists } from '@tabletop/common'
import {
    popHighestManualStagedSelection,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import {
    type CardPlayInput,
    FerryFare,
    type GodspeedStep,
    type HydratedFeudumGameState,
    Move,
    type MoveInput,
    moveOffers,
    type MoveOffers,
    type MovePieceOffer,
    type MoveStep,
    type PawnNumber,
    type PieceRef,
    type Pilfer,
    type PilferOffer,
    type PilferResource,
    reasonMoveRefused,
    type RouteId,
    type RouteMedium,
    type RouteStep,
    spaced,
    type SpaceId,
    titled,
    type VesselType,
    VesselTypes
} from '@tabletop/feudum'
import {
    pawnTarget,
    pieceTarget,
    pilferTarget,
    spaceTarget,
    vesselsMovedBy,
    wayTarget,
    type BoardTarget,
    type ChipArt,
    type ChipNote,
    type PickTarget,
    type ReachRoute,
    type WayPicture,
    type StagedPiece,
    type StagePick,
    type TrailStep
} from './boardOffer.js'
import {
    type ChoiceArt,
    type FlowPick,
    type FlowPlay,
    type FlowPopup,
    type PanelChoice,
    pickIn
} from './cardFlows.js'
import { primaryLabel } from './confirmingSend.js'
import { heldPawns } from './heldPawns.js'
import { nothingLeft } from './nothingLeft.js'
import { StagedDraft, withLoneChoice } from './stagedDraft.svelte.js'
import type { TurnPrimary } from './turnDraft.svelte.js'

export type MoveDraftValues = {
    /** R-3.7.1 */
    steps: readonly MoveStep[]
    piece: PieceRef | 'none'
    to: SpaceId
    /** R-3.7.1 */
    stopped: true
    /** R-3.7.3 */
    godspeedPawn: PawnNumber
    godspeedTo: SpaceId
    godspeed: GodspeedStep | 'none'
    /** R-3.7.4 */
    pilferOut: readonly BoardTarget[]
    /** R-3.7.4 */
    pilfer: Pilfer | 'none'
    /** R-4.10.2 */
    barrel: boolean
}

export const MoveStageOrder = [
    'steps',
    'piece',
    'to',
    'stopped',
    'godspeedPawn',
    'godspeedTo',
    'godspeed',
    'pilferOut',
    'pilfer',
    'barrel'
] as const satisfies readonly (keyof MoveDraftValues)[]
type MissingStages = Exclude<keyof MoveDraftValues, (typeof MoveStageOrder)[number]>
const stageCoverage: MissingStages extends never ? true : never = true
void stageCoverage

export type MoveStageName = 'steps' | 'godspeed' | 'pilfer' | 'send'

/** R-X.1 */
export interface MoveContext {
    readonly state: HydratedFeudumGameState
    readonly playerId: string
    /** R-3.3, R-3.15 */
    readonly input: CardPlayInput
    /** R-X.2 */
    readonly cardManual: boolean
}

export interface MovePanel {
    readonly stage: MoveStageName
    readonly popup?: FlowPopup
    /** R-3.7.1 */
    readonly steps: { readonly allowance: number; readonly left: number }
    /** R-3.2 */
    readonly forfeits: boolean
    /** R-3.7.1 */
    readonly done: boolean
    /** R-X.2 */
    readonly send?: TurnPrimary
}

/** R-3.7.1 */
export interface StepsTakenBack {
    readonly piece: PieceRef
    readonly steps: readonly TrailStep[]
    readonly to: SpaceId
    readonly vessel?: VesselType
}

interface MoveView {
    readonly stage: MoveStageName
    readonly picks: readonly FlowPick[]
    readonly unlit: readonly PickTarget[]
    readonly picked: readonly BoardTarget[]
    readonly rows: readonly PanelChoice[]
    readonly popup?: FlowPopup
    readonly reach: ReadonlyMap<BoardTarget, number>
    readonly reachRoutes: readonly ReachRoute[]
    /** R-4.2 */
    readonly ways: ReadonlyMap<BoardTarget, readonly RouteMedium[]>
}

/** R-3.7.1 */
export const ReachShown = 3

/** R-3.7.1, R-3.7.3 */
export type SpaceMove =
    | {
          readonly kind: 'step'
          readonly piece: PieceRef
          readonly from: SpaceId
          readonly before: readonly RouteStep[]
          readonly way: RouteStep
      }
    | {
          readonly kind: 'godspeed'
          readonly pawn: PawnNumber
          readonly from: SpaceId
          readonly way: RouteStep
      }

const PilferWord: Partial<Record<PilferResource, string>> = {
    shillings: 'shilling',
    targets: 'target'
}

/** R-3.7.3 */
const GodspeedNote: ChipNote = {
    kind: 'role',
    label: 'Godspeed',
    art: [{ kind: 'word', word: 'Godspeed' }]
}

function vesselOf(medium: string): VesselType | undefined {
    return VesselTypes.find((vessel) => vessel === medium)
}

/** R-4.2 */
function roadsFirst(ways: readonly RouteStep[]): RouteStep[] {
    return ways.toSorted(
        (a, b) => Number(a.route.medium !== 'road') - Number(b.route.medium !== 'road')
    )
}

function offRoad(ways: readonly RouteStep[]): number {
    return ways.filter(({ route }) => route.medium !== 'road').length
}

/** R-3.7 */
export class MoveDraft extends StagedDraft<MoveDraftValues> {
    private readonly seeing: StagedSelectionState<MoveDraftValues> = $derived.by(() =>
        this.withLoneChoices(super.read())
    )

    constructor(
        private readonly contextOf: () => MoveContext | undefined,
        decisionOf?: () => string | undefined
    ) {
        super(MoveStageOrder, decisionOf)
    }

    /** R-X.1 */
    protected override read(): StagedSelectionState<MoveDraftValues> {
        return this.seeing
    }

    private withLoneChoices(
        stored: StagedSelectionState<MoveDraftValues>
    ): StagedSelectionState<MoveDraftValues> {
        const context = this.contextOf()
        if (!context) {
            return {}
        }
        const steps = stored.steps?.value ?? []
        const { pieces } = moveOffers(context.state, context.playerId, { steps })
        return withLoneChoice<MoveDraftValues, 'piece'>(
            stored,
            MoveStageOrder,
            'piece',
            pieces.filter(({ ways }) => ways.length > 0).map(({ piece }) => piece)
        )
    }

    private get steps(): readonly MoveStep[] {
        return this.value('steps') ?? []
    }

    /** R-3.7.1, R-3.7.3 */
    get lastSteps(): StepsTakenBack | undefined {
        const context = this.contextOf()
        if (!context) {
            return undefined
        }
        const { state, playerId } = context
        const { nextState } = popHighestManualStagedSelection(this.read(), MoveStageOrder)
        const kept = MoveDraft.movedIn(nextState, playerId)
        const steps = this.trail(state, playerId).slice(kept.length)
        const [first] = steps
        if (!first) {
            return undefined
        }
        const before = kept.findLast((step) => this.samePiece(step.piece, first.piece))
        const vessel = before ? MoveDraft.riddenOn(before) : this.pawnOf(state, first.piece)?.vessel
        return { piece: first.piece, steps, to: first.from, ...(vessel ? { vessel } : {}) }
    }

    /** R-3.7.1 */
    protected override takeBack(pop: () => boolean): boolean {
        const taken = this.lastSteps
        const before = this.steps.length
        const undone = pop()
        if (undone && taken && this.steps.length < before) {
            this.set('piece', taken.piece, 'auto')
        }
        return undone
    }

    private get godspeed(): GodspeedStep | undefined {
        const godspeed = this.value('godspeed')
        return godspeed === 'none' ? undefined : godspeed
    }

    private offers: MoveOffers | undefined = $derived.by(() => {
        const context = this.contextOf()
        const { steps, godspeed } = this
        return (
            context &&
            moveOffers(context.state, context.playerId, {
                steps,
                ...(godspeed ? { godspeed } : {})
            })
        )
    })

    private pickedPiece(movable: readonly MovePieceOffer[]): MovePieceOffer | undefined {
        const staged = this.value('piece')
        const piece = staged === 'none' ? undefined : (staged ?? this.steps.at(-1)?.piece)
        return piece && movable.find((offer) => this.samePiece(offer.piece, piece))
    }

    private pressPiece(piece: PieceRef, picked: boolean): void {
        if (!picked) {
            this.set('piece', piece)
        } else if (this.entry('piece')?.source === 'manual') {
            this.clearFrom('piece')
        } else {
            this.set('piece', 'none')
        }
    }

    /** R-3.7.1, R-3.7.3 */
    private takeMove(move: SpaceMove): void {
        if (move.kind === 'step') {
            const taken = [...move.before, move.way].map((way): MoveStep => ({
                piece: move.piece,
                ...this.wayOfStep(way)
            }))
            this.push('steps', [...this.steps, ...taken])
        } else {
            this.set('godspeed', { pawn: move.pawn, ...this.wayOfStep(move.way) })
        }
    }

    /** R-3.7.1 */
    stop(): void {
        if (this.panel?.done) {
            this.set('stopped', true)
        }
    }

    private placeNow(context: MoveContext, piece: PieceRef): SpaceId {
        const from =
            this.steps.findLast((step) => this.samePiece(step.piece, piece))?.to ??
            this.placeOf(context.state, piece)
        assertExists(from, 'R-3.7.1 The piece stands on the board')
        return from
    }

    /** R-3.7.3 */
    private godspeedMoves(context: MoveContext, monks: MoveOffers['godspeed']): SpaceMove[] {
        return monks.flatMap(({ pawn, ways }) => {
            const from = this.placeNow(context, {
                kind: 'pawn',
                playerId: context.playerId,
                n: pawn
            })
            return ways.map((way): SpaceMove => ({ kind: 'godspeed', pawn, from, way }))
        })
    }

    /** R-3.7.1 Each hop is judged by the logic, on the draft so far. */
    private reachMoves(context: MoveContext, piece: PieceRef, stepsLeft: number): SpaceMove[] {
        const start = this.placeNow(context, piece)
        const depth = Math.min(stepsLeft, ReachShown)
        const found = new Map<SpaceId, { before: readonly RouteStep[]; ways: RouteStep[] }>()
        let frontier: (readonly RouteStep[])[] = [[]]
        for (let hop = 1; hop <= depth && frontier.length > 0; hop += 1) {
            const reached = new Map<SpaceId, { before: readonly RouteStep[]; ways: RouteStep[] }>()
            for (const before of frontier) {
                const steps = [
                    ...this.steps,
                    ...before.map((way): MoveStep => ({ piece, ...this.wayOfStep(way) }))
                ]
                const offer = moveOffers(context.state, context.playerId, { steps }).pieces.find(
                    (each) => this.samePiece(each.piece, piece)
                )
                if (!offer || offer.pinned) {
                    continue
                }
                for (const way of roadsFirst(offer.ways)) {
                    if (way.to === start || found.has(way.to)) {
                        continue
                    }
                    const known = reached.get(way.to)
                    if (!known) {
                        reached.set(way.to, { before, ways: [way] })
                    } else if (known.before === before) {
                        known.ways.push(way)
                    } else if (
                        offRoad([...before, way]) < offRoad([...known.before, ...known.ways])
                    ) {
                        reached.set(way.to, { before, ways: [way] })
                    }
                }
            }
            for (const [spaceId, entry] of reached) {
                found.set(spaceId, entry)
            }
            frontier = [...reached.values()].flatMap(({ before, ways }) => {
                const [first] = roadsFirst(ways)
                return first ? [[...before, first]] : []
            })
        }
        return [...found.values()].flatMap(({ before, ways }) =>
            ways.map((way): SpaceMove => ({
                kind: 'step',
                piece,
                from: before.at(-1)?.to ?? start,
                before,
                way
            }))
        )
    }

    private spacePicks(
        moves: readonly SpaceMove[],
        ask: (spaceId: SpaceId) => void
    ): readonly FlowPick[] {
        const take = (spaceId: SpaceId, toSpace: readonly SpaceMove[]) => () => {
            const [only] = toSpace
            if (toSpace.length === 1 && only) {
                this.takeMove(only)
            } else {
                ask(spaceId)
            }
        }
        return [...this.movesBySpace(moves)].flatMap(([spaceId, toSpace]): FlowPick[] => {
            const near = toSpace.filter((move) => this.hops(move) === 1)
            const pictures = [...MoveDraft.byRoute(near)].flatMap(([routeId, onRoute]) => {
                const [first] = onRoute
                return first && MoveDraft.wayPictureArt(first) ? [{ routeId, onRoute }] : []
            })
            return [
                {
                    target: spaceTarget(spaceId),
                    press: take(spaceId, toSpace)
                },
                ...pictures.map(({ routeId, onRoute }): FlowPick => ({
                    target: wayTarget(routeId),
                    press: take(spaceId, onRoute)
                }))
            ]
        })
    }

    /** R-4.2 */
    private static byRoute(near: readonly SpaceMove[]): ReadonlyMap<RouteId, readonly SpaceMove[]> {
        const routes = new Map<RouteId, SpaceMove[]>()
        for (const way of roadsFirst(near.map((move) => move.way))) {
            const move = near.find((each) => each.way === way)
            if (move) {
                routes.set(way.route.id, [...(routes.get(way.route.id) ?? []), move])
            }
        }
        return routes
    }

    /** R-4.2, R-4.2.3, R-4.2.4 */
    private static wayPictureArt(move: SpaceMove): WayPicture['art'] | undefined {
        if (move.kind === 'step' && move.piece.kind !== 'pawn') {
            return undefined
        }
        if (move.way.ferry) {
            return { kind: 'fare', count: FerryFare }
        }
        const vessel = vesselOf(move.way.route.medium)
        return vessel ? { kind: 'vessel', vessel } : undefined
    }

    private hops(move: SpaceMove): number {
        return move.kind === 'step' ? move.before.length + 1 : 1
    }

    /** R-3.7.1, R-4.2 */
    private reachOf(moves: readonly SpaceMove[]): {
        readonly counts: ReadonlyMap<BoardTarget, number>
        readonly routes: readonly ReachRoute[]
        readonly ways: ReadonlyMap<BoardTarget, readonly RouteMedium[]>
    } {
        const counts = new Map<BoardTarget, number>()
        const routes: ReachRoute[] = []
        const ways = new Map<BoardTarget, readonly RouteMedium[]>()
        for (const [spaceId, toSpace] of this.movesBySpace(moves)) {
            const hops = Math.min(...toSpace.map((move) => this.hops(move)))
            counts.set(spaceTarget(spaceId), hops)
            if (hops === 1) {
                const near = toSpace.filter((move) => this.hops(move) === 1)
                const onRoutes = [...MoveDraft.byRoute(near)]
                ways.set(
                    spaceTarget(spaceId),
                    onRoutes.flatMap(([, onRoute]) => onRoute.map(({ way }) => way.route.medium))
                )
                for (const [routeId, onRoute] of onRoutes) {
                    const [first] = onRoute
                    if (!first) {
                        continue
                    }
                    const art = MoveDraft.wayPictureArt(first)
                    const label =
                        onRoute.length > 1
                            ? spaced(first.way.route.medium)
                            : MoveDraft.wayWords(first.way)
                    const picture: WayPicture | undefined = art && {
                        target: wayTarget(routeId),
                        art,
                        label: titled(label),
                        ring: near.length > 1
                    }
                    routes.push({
                        routeId,
                        from: first.from,
                        to: spaceId,
                        medium: first.way.route.medium,
                        far: false,
                        ...(picture ? { picture } : {})
                    })
                }
                continue
            }
            const nearest = toSpace.filter((move) => this.hops(move) === hops)
            const [best] = roadsFirst(nearest.map(({ way }) => way))
            const from = nearest.find(({ way }) => way === best)?.from
            if (best && from) {
                routes.push({
                    routeId: best.route.id,
                    from,
                    to: spaceId,
                    medium: best.route.medium,
                    far: true
                })
            }
        }
        return { counts, routes, ways }
    }

    private popupFor(
        spaceId: SpaceId | undefined,
        moves: readonly SpaceMove[]
    ): FlowPopup | undefined {
        const toSpace = moves.filter(({ way }) => way.to === spaceId)
        return spaceId && toSpace.length > 1
            ? {
                  anchor: spaceTarget(spaceId),
                  choices: MoveDraft.moveChoices(toSpace, (move) => {
                      this.takeMove(move)
                  }),
                  pictures: true,
                  joined: 'ways'
              }
            : undefined
    }

    lightsOpening(context: Omit<MoveContext, 'cardManual'>): readonly BoardTarget[] {
        const offers = moveOffers(context.state, context.playerId, { steps: [] })
        const movable = offers.pieces.filter(({ ways }) => ways.length > 0)
        const [lone] = movable
        const ways = movable.length === 1 ? lone.ways : []
        const monks = movable.length === 0 ? offers.godspeed.filter((monk) => monk.ways.length) : []
        return [
            ...movable.map(({ piece }) => pieceTarget(piece)),
            ...monks.map(({ pawn }) => pawnTarget(context.playerId, pawn)),
            ...[...new Set(ways.map(({ to }) => to))].map((spaceId) => spaceTarget(spaceId))
        ]
    }

    private litSpaces(moves: readonly SpaceMove[], ask: (spaceId: SpaceId) => void) {
        const { counts, routes, ways } = this.reachOf(moves)
        return { picks: this.spacePicks(moves, ask), reach: counts, routes, ways }
    }

    /** R-3.7.1, R-3.7.3 The logic builds both from one trial, so this stage offers only steps. */
    private stepsView(
        context: MoveContext,
        offers: MoveOffers,
        unlit: readonly PickTarget[]
    ): MoveView {
        const movable = offers.pieces.filter(({ ways }) => ways.length > 0)
        const picked = this.pickedPiece(movable)
        const moves: readonly SpaceMove[] = picked
            ? this.reachMoves(context, picked.piece, offers.stepsLeft)
            : []
        const pieces = movable.map(({ piece }): FlowPick => {
            const isPicked = picked !== undefined && this.samePiece(picked.piece, piece)
            return {
                target: pieceTarget(piece),
                press: () => {
                    this.pressPiece(piece, isPicked)
                }
            }
        })
        const popup = this.popupFor(this.value('to'), moves)
        const spaces = this.litSpaces(moves, (spaceId) => {
            this.set('to', spaceId)
        })
        return {
            stage: 'steps',
            picks: [...pieces, ...spaces.picks],
            unlit,
            picked: picked ? [pieceTarget(picked.piece)] : [],
            rows: [],
            reach: spaces.reach,
            reachRoutes: spaces.routes,
            ways: spaces.ways,
            ...(popup ? { popup } : {})
        }
    }

    /** R-3.7.3 */
    private godspeedView(
        context: MoveContext,
        monks: MoveOffers['godspeed'],
        unlit: readonly PickTarget[]
    ): MoveView {
        const picked = this.value('godspeedPawn')
        const moves = this.godspeedMoves(
            context,
            monks.filter(({ pawn }) => pawn === picked)
        )
        const popup = this.popupFor(this.value('godspeedTo'), moves)
        const spaces = this.litSpaces(moves, (spaceId) => {
            this.set('godspeedTo', spaceId)
        })
        const chips = monks.map(({ pawn }): FlowPick => ({
            target: pawnTarget(context.playerId, pawn),
            press: () => {
                if (pawn === picked) {
                    this.clearFrom('godspeedPawn')
                } else {
                    this.set('godspeedPawn', pawn)
                }
            },
            ...(pawn === picked
                ? {}
                : {
                      notes: [GodspeedNote],
                      decline: () => {
                          this.set('godspeed', 'none')
                      }
                  })
        }))
        return {
            stage: 'godspeed',
            picks: [...chips, ...spaces.picks],
            unlit,
            picked: picked === undefined ? [] : [pawnTarget(context.playerId, picked)],
            rows: [],
            reach: spaces.reach,
            reachRoutes: spaces.routes,
            ways: spaces.ways,
            ...(popup ? { popup } : {})
        }
    }

    private isPicked(offer: PilferOffer): boolean {
        const pilfer = this.value('pilfer')
        return (
            pilfer !== undefined &&
            pilfer !== 'none' &&
            this.samePiece(pilfer.piece, offer.piece) &&
            pilfer.from === offer.from &&
            pilfer.resource === offer.resource
        )
    }

    /** R-4.10.2 */
    private barrelPopup(
        context: MoveContext,
        offers: readonly PilferOffer[]
    ): FlowPopup | undefined {
        const pilfer = this.value('pilfer')
        const offer = offers.find((row) => this.isPicked(row))
        if (
            !offer ||
            pilfer === undefined ||
            pilfer === 'none' ||
            this.value('barrel') !== undefined ||
            reasonMoveRefused(context.state, context.playerId, {
                ...this.inputOf(context),
                pilfer: { ...pilfer, sulfurToBarrel: true }
            })
        ) {
            return undefined
        }
        const choice = (label: string, art: ChoiceArt, barrel: boolean): PanelChoice => ({
            label,
            art,
            picked: false,
            press: () => {
                this.set('barrel', barrel)
            }
        })
        return {
            anchor: this.pilferKey(offer),
            pictures: true,
            byChip: true,
            choices: [
                choice('Keep it', { kind: 'good', good: 'sulfur' }, false),
                choice('Into the barrel', { kind: 'barrel' }, true)
            ]
        }
    }

    /** R-3.7.4 */
    private pilferView(context: MoveContext, offers: readonly PilferOffer[]): MoveView {
        const once = [...new Map(offers.map((offer) => [this.pilferKey(offer), offer])).values()]
        const popup = this.barrelPopup(context, offers)
        const asked = popup ? once.filter((offer) => this.isPicked(offer)) : once
        const staged = this.value('pilfer')
        const out = this.value('pilferOut') ?? []
        return {
            stage: 'pilfer',
            picks: asked.map((offer): FlowPick => ({
                target: this.pilferKey(offer),
                notes: [this.pilferNote(offer.resource)],
                press: () => {
                    if (this.isPicked(offer)) {
                        this.clearFrom('pilfer')
                    } else {
                        const { piece, from, resource } = offer
                        this.set('pilfer', { piece, from, resource })
                    }
                },
                ...(staged === undefined
                    ? {
                          decline: () => {
                              this.push('pilferOut', [...out, this.pilferKey(offer)])
                          }
                      }
                    : {})
            })),
            unlit: [],
            picked: once
                .filter((offer) => this.isPicked(offer))
                .map((offer) => this.pilferKey(offer)),
            rows: [],
            reach: new Map(),
            reachRoutes: [],
            ways: new Map(),
            ...(popup ? { popup } : {})
        }
    }

    private view: MoveView | undefined = $derived.by(() => {
        const context = this.contextOf()
        const { offers } = this
        if (!context || !offers) {
            return undefined
        }
        const { state, playerId } = context
        const unlit = heldPawns(state, offers.pieces, this.staged(state, playerId))
        const godspeed = this.value('godspeed')
        if (
            !this.value('stopped') &&
            !godspeed &&
            offers.pieces.some(({ ways }) => ways.length > 0)
        ) {
            return this.stepsView(context, offers, unlit)
        }
        const monks = offers.godspeed.filter(({ ways }) => ways.length > 0)
        if (!godspeed && monks.length > 0) {
            return this.godspeedView(context, monks, unlit)
        }
        const out = this.value('pilferOut') ?? []
        const pilfers = offers.pilfers.filter((offer) => !out.includes(this.pilferKey(offer)))
        return pilfers.length > 0
            ? this.pilferView(context, pilfers)
            : {
                  stage: 'send',
                  picks: [],
                  unlit: [],
                  picked: [],
                  rows: [],
                  reach: new Map(),
                  reachRoutes: [],
                  ways: new Map()
              }
    })

    private inputOf(context: MoveContext): MoveInput {
        const { godspeed } = this
        return {
            ...context.input,
            steps: [...this.steps],
            ...(godspeed ? { godspeed } : {})
        }
    }

    private answered: boolean = $derived.by(() => {
        const { view } = this
        return (
            view !== undefined &&
            !view.popup &&
            (view.stage === 'send' || (view.stage === 'pilfer' && !!this.value('pilfer')))
        )
    })

    play: FlowPlay | undefined = $derived.by(() => {
        const context = this.contextOf()
        if (!context || !this.answered) {
            return undefined
        }
        const pilfer = this.value('pilfer')
        const input: MoveInput = {
            ...this.inputOf(context),
            ...(pilfer && pilfer !== 'none'
                ? {
                      pilfer: {
                          ...pilfer,
                          ...(this.value('barrel') ? { sulfurToBarrel: true as const } : {})
                      }
                  }
                : {})
        }
        return reasonMoveRefused(context.state, context.playerId, input)
            ? undefined
            : {
                  build: (maker) =>
                      maker.createPlayerAction(Move, {
                          ...input,
                          steps: [...input.steps]
                      })
              }
    })

    /** R-X.2 */
    private pressSends: boolean = $derived.by(
        () => this.contextOf()?.cardManual === true && this.hasManual && !this.sendFailed
    )

    get sendsNow(): FlowPlay | undefined {
        return this.pressSends ? this.play : undefined
    }

    /** R-3.7.3 */
    private sendName(): string {
        const count = this.steps.length + (this.godspeed ? 1 : 0)
        const steps = `Move · ${count} ${count === 1 ? 'step' : 'steps'}`
        const pilfer = this.value('pilfer')
        return pilfer && pilfer !== 'none'
            ? `${steps} · pilfer 1 ${this.pilferWord(pilfer.resource)}`
            : steps
    }

    panel: MovePanel | undefined = $derived.by(() => {
        const { view, offers, play } = this
        if (!view || !offers) {
            return undefined
        }
        const staged = this.steps.length > 0 || this.godspeed !== undefined
        return {
            stage: view.stage,
            ...(view.popup ? { popup: view.popup } : {}),
            steps: { allowance: offers.allowance, left: offers.stepsLeft },
            forfeits: !staged,
            done: view.stage === 'steps' && this.steps.length > 0,
            ...(this.answered && !this.pressSends
                ? {
                      send: {
                          label: primaryLabel(this.sendName(), play),
                          enabled: play !== undefined,
                          ...(play && nothingLeft(view) ? { ready: true as const } : {})
                      }
                  }
                : {})
        }
    })

    /** R-3.7.1, R-3.7.3 */
    private trail(state: HydratedFeudumGameState, playerId: string): readonly TrailStep[] {
        const at = new Map<BoardTarget, { readonly from?: SpaceId; readonly on?: VesselType }>()
        return this.moved(playerId).flatMap((step, index): TrailStep[] => {
            const { piece, to, medium, vessel } = step
            const target = pieceTarget(piece)
            const { from, on } = at.get(target) ?? {
                from: this.placeOf(state, piece),
                on: this.pawnOf(state, piece)?.vessel
            }
            const rides = MoveDraft.riddenOn(step)
            at.set(target, { from: to, ...(rides ? { on: rides } : {}) })
            return from
                ? [
                      {
                          n: index + 1,
                          piece,
                          from,
                          to,
                          medium,
                          ...(rides ? { rides } : {}),
                          ...(rides && vessel === 'board' ? { boards: true } : {}),
                          ...(on && on !== rides ? { leaves: on } : {}),
                          ...(index >= this.steps.length ? { godspeed: true } : {})
                      }
                  ]
                : []
        })
    }

    private moved(playerId: string): readonly MoveStep[] {
        return MoveDraft.movedIn(this.selection, playerId)
    }

    private static movedIn(
        { steps, godspeed: staged }: StagedSelectionState<MoveDraftValues>,
        playerId: string
    ): readonly MoveStep[] {
        const godspeed = staged?.value
        return [
            ...(steps?.value ?? []),
            ...(godspeed && godspeed !== 'none'
                ? [
                      {
                          ...godspeed,
                          piece: { kind: 'pawn', playerId, n: godspeed.pawn } satisfies PieceRef
                      }
                  ]
                : [])
        ]
    }

    /** R-3.7.1, R-4.2.2 */
    private staged(state: HydratedFeudumGameState, playerId: string): readonly StagedPiece[] {
        const last = new Map<BoardTarget, MoveStep>()
        for (const step of this.moved(playerId)) {
            last.set(pieceTarget(step.piece), step)
        }
        return [...last].flatMap(([target, step]): StagedPiece[] => {
            const from = this.placeOf(state, step.piece)
            const vessel = MoveDraft.riddenOn(step)
            return from && (from !== step.to || vessel !== this.pawnOf(state, step.piece)?.vessel)
                ? [{ target, from, to: step.to, ...(vessel ? { vessel } : {}) }]
                : []
        })
    }

    pick: StagePick | undefined = $derived.by(() => {
        const context = this.contextOf()
        const { view } = this
        const trail = context ? this.trail(context.state, context.playerId) : []
        return context && view
            ? {
                  targets: [
                      ...view.picks.map(({ target, notes, decline }): PickTarget => {
                          const reach = view.reach.get(target)
                          const ways = view.ways.get(target)
                          return {
                              target,
                              ...(notes && notes.length > 0 ? { notes } : {}),
                              ...(decline ? { declines: true } : {}),
                              ...(reach ? { reach } : {}),
                              ...(ways ? { ways } : {})
                          }
                      }),
                      ...view.unlit
                  ],
                  picked: view.picked,
                  trail,
                  reachRoutes: view.reachRoutes,
                  staged: this.staged(context.state, context.playerId),
                  vesselsMoved: vesselsMovedBy(trail)
              }
            : undefined
    })

    pickOf(target: BoardTarget): FlowPick | undefined {
        return pickIn(this.view, target)
    }

    /** R-3.7.1, R-4.2 */
    private wayOfStep({ to, route, vessel, ferry }: RouteStep): Omit<GodspeedStep, 'pawn'> {
        return {
            to,
            medium: route.medium,
            ...(vessel ? { vessel } : {}),
            ...(ferry ? { ferry } : {})
        }
    }

    private movesBySpace(moves: readonly SpaceMove[]): ReadonlyMap<SpaceId, readonly SpaceMove[]> {
        const spaces = new Map<SpaceId, SpaceMove[]>()
        for (const move of moves) {
            spaces.set(move.way.to, [...(spaces.get(move.way.to) ?? []), move])
        }
        return spaces
    }

    private placeOf(state: HydratedFeudumGameState, piece: PieceRef): SpaceId | undefined {
        return piece.kind === 'pawn'
            ? this.pawnOf(state, piece)?.spaceId
            : state.monsters[piece.monsterId].spaceId
    }

    private pawnOf(state: HydratedFeudumGameState, piece: PieceRef) {
        return piece.kind === 'pawn'
            ? state.getPlayerState(piece.playerId).pawns.find(({ n }) => n === piece.n)
            : undefined
    }

    /** R-4.2.2, R-4.2.3 */
    private static riddenOn({ piece, ferry, medium }: MoveStep): VesselType | undefined {
        return ferry || piece.kind === 'monster' ? undefined : vesselOf(medium)
    }

    private samePiece(a: PieceRef, b: PieceRef): boolean {
        return pieceTarget(a) === pieceTarget(b)
    }

    private pilferKey({ spaceId, from, resource }: PilferOffer): BoardTarget {
        return pilferTarget(spaceId, from, resource)
    }

    private pilferWord(resource: PilferResource): string {
        return PilferWord[resource] ?? resource
    }

    /** R-3.7.4 */
    private pilferNote(resource: PilferResource): ChipNote {
        const art: ChipArt =
            resource === 'shillings'
                ? { kind: 'shilling' }
                : resource === 'targets'
                  ? { kind: 'marker' }
                  : { kind: 'good', good: resource }
        return {
            kind: 'gain',
            label: `Pilfer ${this.pilferWord(resource)}`,
            art: [art, { kind: 'word', word: 'Pilfer' }]
        }
    }

    /** R-4.2, R-4.2.2, R-4.2.3 */
    private static wayWords(way: RouteStep): string {
        const medium = spaced(way.route.medium)
        if (way.ferry) {
            return `${medium} · ${FerryFare}s`
        }
        if (way.vessel === 'place') {
            return `place your ${medium}`
        }
        return way.vessel === 'board' ? `board the ${medium}` : medium
    }

    /** R-4.2, R-4.2.2 */
    private static wayArt(way: RouteStep): ChoiceArt {
        if (way.ferry) {
            return { kind: 'fare', count: FerryFare }
        }
        const vessel = vesselOf(way.route.medium)
        if (!vessel) {
            return { kind: 'road' }
        }
        return way.vessel === 'place'
            ? { kind: 'vessel', vessel, cost: [{ kind: 'vessel', vessel, count: 1 }] }
            : { kind: 'vessel', vessel }
    }

    private static moveChoices(
        moves: readonly SpaceMove[],
        take: (move: SpaceMove) => void
    ): readonly PanelChoice[] {
        return moves.map((move): PanelChoice => {
            return {
                label: titled(MoveDraft.wayWords(move.way)),
                art: MoveDraft.wayArt(move.way),
                picked: false,
                press: () => {
                    take(move)
                }
            }
        })
    }
}
