import {
    assertExists,
    type BoundingBox,
    type Color,
    type GameAction,
    type Point
} from '@tabletop/common'
import {
    AlchemistCartSpaces,
    type BeadValue,
    beadValue,
    ChickenSpaces,
    dummyRowColour,
    FarmerBarn,
    feudumGuildOf,
    type Good,
    Goods,
    type GuildId,
    GuildTrackSpaces,
    type HydratedFeudumGameState,
    isAnswerAttack,
    isAnswerStarve,
    isBeginDawn,
    isConquer,
    isImprove,
    isMove,
    isPinned,
    isReplenishGuilds,
    isReplenishMap,
    isRollProgressDie,
    knightRows,
    type LandscapeKind,
    type LocationKind,
    locationKindOf,
    MarketSpaces,
    type Move,
    type PieceRef,
    type RegionId,
    RegionIds,
    ScrollSpaces,
    type SealId,
    type SpaceId,
    Spaces,
    sum,
    tileById,
    type TileEpoch,
    type TileId,
    type VesselType,
    VesselTypes,
    LastEpoch,
    sunray
} from '@tabletop/feudum'
import { serviceDiscs, stackView, voyageDiscs, type TrackDisc } from '$lib/model/boardView.js'
import { PlainScale } from '$lib/model/chipSize.js'
import { middleOf } from '$lib/model/boxes.js'
import type { DawnRecord } from '$lib/model/dawnScores.js'
import { combatOf } from '$lib/model/fightRow.js'
import { ViewSlideSeconds, type ViewAlong } from '$lib/model/dawnView.js'
import { knightMarkerPiece, laneOfRow } from '$lib/model/knightLanes.js'
import type { BoardTarget, StagedPiece, VesselMoved } from '$lib/model/boardOffer.js'
import { targetOf } from '$lib/model/shownPieces.js'
import {
    firstOf,
    goodKinds,
    goodStacks,
    pieceKey,
    piecesOn,
    slottedPieces,
    vesselsOn,
    type MapPiece
} from '$lib/model/mapView.js'
import { unionOfBoxes } from '$lib/model/packedChips.js'
import {
    EpochRays,
    PlateGood,
    GuildAreas,
    GuildSizes,
    guildPoint,
    GuildScale,
    ImmunitySealShift,
    MarkerSize,
    PrintedStand,
    RideDrop,
    Rider,
    RoutePaths,
    ServiceFanStep,
    ServiceSpaces,
    StackCentres,
    StackSize,
    TableArea,
    VoyageFanStep,
    VoyageSpaces,
    barnTokenAt,
    DieCentre,
    fanOffset,
    guildPrinted,
    guildSlot,
    knightCell,
    knightRowLabel,
    plateSlot,
    rosaryBead,
    routePointAt,
    spaceGeometry,
    standsAt,
    trackPlace,
    vesselForSale,
    vesselForSaleSize,
    vesselTokenAt,
    type GuildStand
} from '$lib/utils/boardGeometry.js'
import { dieNumber } from '$lib/utils/diePips.js'
import { PrintedSizes } from '$lib/utils/printedGuilds.js'
import { planScores, type ScorePlan, type ScoreStage } from './scorePlan.js'
import type { ScoreTab } from './scoreTabs.js'
import { rankMarkerAt, rankReeveAt } from '$lib/utils/rankMarkers.js'
import { keptApart, ringRound } from '$lib/utils/ringBoxes.js'

export const FastSeconds = 0.2

export type PlanRow = 'pieces' | 'markers' | 'goods' | 'tiles' | 'discs' | 'die' | 'dawn' | 'scores'

export type TokenFace =
    | { readonly kind: 'good'; readonly good: Good; readonly size: number }
    | {
          readonly kind: 'marker'
          readonly owner: { readonly playerId: string } | { readonly colour: Color }
          readonly size: number
      }
    | { readonly kind: 'vessel'; readonly vessel: VesselType; readonly size?: number }
    | { readonly kind: 'ferry' }
    | {
          readonly kind: 'location'
          readonly location: LocationKind
          readonly guild?: GuildId
          readonly start: boolean
      }
    | { readonly kind: 'seal'; readonly size?: number }
    | { readonly kind: 'bead'; readonly value: BeadValue; readonly size: number }
    | { readonly kind: 'die'; readonly number: number; readonly size: number }
    | {
          readonly kind: 'tile'
          readonly epoch: TileEpoch
          readonly landscape: LandscapeKind
          readonly size: number
      }
    /** R-4.3 */
    | {
          readonly kind: 'tile-back'
          readonly epoch: TileEpoch
          readonly region: RegionId
          readonly size: number
          readonly count?: number
      }
    | { readonly kind: 'glow' }
    /** R-4.12.1 to R-4.12.3 */
    | { readonly kind: 'score'; readonly tab: ScoreTab }

export interface MotionToken {
    readonly id: string
    readonly face: TokenFace
    readonly place: Point
    readonly layer: 'under' | 'riding' | 'over'
    readonly scaleX?: number
    readonly size?: number
    readonly rests?: string
    readonly guild?: GuildId
}

export type MotionTarget =
    | {
          readonly piece: string
          readonly part?: 'rides'
          readonly resting?: true
      }
    | { readonly token: string }

export function ridesOf(piece: string): string {
    return `rides:${piece}`
}

/** R-3.14.2 */
export function immunityOf(spaceId: SpaceId, role: 'serf' | 'subject'): string {
    return `immunity:${spaceId}:${role}`
}

export interface MotionChange {
    readonly path?: readonly Point[]
    readonly reveal?: boolean
    readonly opacity?: number
    readonly scaleX?: number
    readonly size?: number
    readonly pulse?: number
    readonly turns?: number
    /** R-4.2.2 */
    readonly rides?: boolean
}

export interface BoardMotion extends MotionChange {
    readonly row: PlanRow
    readonly target: MotionTarget
    readonly at: number
    readonly duration: number
}

export interface BoardPlan {
    readonly tokens: readonly MotionToken[]
    readonly motions: readonly BoardMotion[]
    readonly flightsAt?: number
    readonly restsUntil?: number
    readonly rings?: readonly StepRing[]
    readonly slides?: readonly ViewSlide[]
    /** R-4.12 */
    readonly scores?: ScorePlan
}

export interface StepRing {
    readonly look: 'named' | 'refused' | 'landed'
    /** In board units. */
    readonly box: BoundingBox
    readonly round?: boolean
    readonly stroke: number
    readonly at: number
    readonly seconds: number
    readonly lasts?: boolean
}

/** In board units. */
export interface ViewSlide {
    readonly at: number
    readonly corner: Point
    /** Px for each board unit. */
    readonly scale?: number
}

export interface DawnTable {
    /** Px for each board unit. */
    readonly scale: number
    readonly phone: boolean
    /** A phone held sideways stops its view so often that a refusal is held shorter. */
    readonly sideways?: boolean
    readonly view?: ViewAlong
    /** R-4.12.1 */
    readonly beside?: (corner?: Point) => ScoreStage
    readonly standOf?: (guild: GuildId) => GuildStand
    readonly startsAt?: number
}

const PlainTable: DawnTable = { scale: PlainScale, phone: false }

export interface BoardChange {
    readonly from: HydratedFeudumGameState
    readonly to: HydratedFeudumGameState
}

const PieceSpeed = 700
const PieceLeast = 0.35
const PieceMost = 0.8
export const StepGap = 0.06
const PaidGap = 0.4
const GodspeedPause = 0.3
const RouteSamples = 12
const SlideSeconds = 0.4
export const FlipSeconds = 0.18
export const PieceFlight = 0.7
const PieceGap = 0.09
const PiecesLeaveWithin = 0.5
export const GoodGap = 0.05
const ArcRise = 40
const ArcSamples = 8
const FadeSeconds = 0.2
const TumbleSeconds = 0.7
const FaceHold = 0.5
/** R-4.11.1 */
const RefusedHoldSideways = 0.3
/** R-4.11.1 */
const RollSeconds = TumbleSeconds + FaceHold
/** R-4.11.1 With more, only the last is shown. */
const LaterRefusals = 4
const PulseScale = 1.15
const PulseSeconds = 0.35
/** R-4.8.2 */
export const TallyRest = 1.7
const EpochSeconds = 0.6
const EpochRise = 26
const EpochHold = 0.4
/** By how many stops the view shows it in. */
const RingSeconds = [1, 0.6, 0.5] as const
const RingLeast = 0.3
const DropSeconds = 0.25
const DropRise = 44
const TabSeconds = 0.15
const TabStart = 0.6
const TileLift = 0.2
const TileTurn = 0.1
const TileLeave = 0.1
/** In board units. */
const StackRing = StackSize + 8
/** In px, on a phone and on a desk. */
const RingStroke = [2.5, 3.5] as const
const EpochRing = 96
const DieRise = 40
const DieBody = 44 / 60
const DieStands = 1.13
const DieTumbles = 1.27
const DieRuns = [240, 120, 76] as const
const DieBounce = 130
const DieSteps = 14
const TileRise = { phone: 170, desk: 150 } as const
const SealDrop = MarkerSize

export function pieceGap(pieces: number): number {
    return Math.min(PieceGap, PiecesLeaveWithin / Math.max(1, pieces - 1))
}

class PlanBuilder implements BoardPlan {
    readonly tokens: MotionToken[] = []
    readonly motions: BoardMotion[] = []
    readonly rings: StepRing[] = []
    readonly slides: ViewSlide[] = []
    flightsAt = 0
    restsUntil: number | undefined
    scores: ScorePlan | undefined
    pilferToken: MotionTarget | undefined

    constructor(readonly table: DawnTable = PlainTable) {}

    token(
        face: TokenFace,
        place: Point,
        layer: MotionToken['layer'] = 'over',
        {
            scaleX,
            size,
            rests,
            guild
        }: Pick<MotionToken, 'scaleX' | 'size' | 'rests' | 'guild'> = {}
    ) {
        const id = `token-${this.tokens.length}`
        this.tokens.push({
            id,
            face,
            place,
            layer,
            ...(scaleX === undefined ? {} : { scaleX }),
            ...(size === undefined ? {} : { size }),
            ...(rests ? { rests } : {}),
            ...(guild ? { guild } : {})
        })
        return { token: id }
    }

    move(
        row: PlanRow,
        target: MotionTarget,
        at: number,
        duration: number,
        change: MotionChange
    ): number {
        this.motions.push({ row, target, at, duration, ...change })
        return at + duration
    }

    show(boxes: readonly BoundingBox[], at: number) {
        const corner = this.table.view?.bring(boxes)
        if (corner) {
            this.slides.push({ at, corner })
        }
    }

    /** R-6.1 */
    openTheTable(boxes: readonly BoundingBox[], at: number): ScoreStage {
        const stage = this.table.beside?.(this.table.view?.stands) ?? this.table
        const stands = stage.view?.stands
        if (stands) {
            const corner = stage.view?.bring(boxes) ?? stands
            this.slides.push({ at, corner, scale: stage.scale })
        }
        return stage
    }

    /** R-6.1 */
    keepTheRing(until: number) {
        const ring = this.rings.pop()
        if (ring) {
            this.rings.push({ ...ring, seconds: until - ring.at, lasts: true })
        }
    }

    px(phone: number, desk: number): number {
        return (this.table.phone ? phone : desk) / this.table.scale
    }
}

function distance(a: Point, b: Point): number {
    return Math.hypot(b.x - a.x, b.y - a.y)
}

export function pathLength(path: readonly Point[]): number {
    return sum(path.slice(1).map((point, index) => distance(path[index], point)))
}

function clamp(value: number, least: number, most: number): number {
    return Math.min(most, Math.max(least, value))
}

export function shifted(path: readonly Point[], x: number, y: number): readonly Point[] {
    return path.map((point) => ({ x: point.x + x, y: point.y + y }))
}

function arc(from: Point, to: Point, rise = ArcRise): readonly Point[] {
    return Array.from({ length: ArcSamples + 1 }, (_, index) => {
        const t = index / ArcSamples
        return {
            x: from.x + (to.x - from.x) * t,
            y: from.y + (to.y - from.y) * t - rise * Math.sin(Math.PI * t)
        }
    })
}

export interface PlacedPiece {
    readonly piece: MapPiece
    readonly spaceId: SpaceId
    readonly point: Point
}

/** R-3.7.1 */
export interface StandingSteps {
    readonly steps: number
    readonly staged: readonly StagedPiece[]
    /** R-4.2.2 */
    readonly vesselsMoved?: readonly VesselMoved[]
    readonly first: ReadonlySet<BoardTarget>
}

/** R-4.1 */
export function placedPieces(
    state: HydratedFeudumGameState,
    standing?: Pick<StandingSteps, 'staged' | 'first'>
): ReadonlyMap<string, PlacedPiece> {
    const placed = new Map<string, PlacedPiece>()
    for (const { id } of Spaces) {
        const { pieceSlots } = spaceGeometry(id)
        const pieces = piecesOn(state, id, standing?.staged)
        const goesFirst = (piece: MapPiece) => standing?.first.has(targetOf(piece)) === true
        slottedPieces(firstOf(pieces, goesFirst)).shown.forEach((piece, slot) => {
            placed.set(pieceKey(piece), { piece, spaceId: id, point: pieceSlots[slot] })
        })
    }
    return placed
}

export function keyOfRef(ref: PieceRef): string {
    return ref.kind === 'pawn' ? `pawn:${ref.playerId}:${ref.n}` : `monster:${ref.monsterId}`
}

/** R-1.2.3 */
export function routeWalk(routeId: string, from: SpaceId): readonly Point[] {
    const route = [...RoutePaths].find(([id]) => id === routeId)?.[1]
    assertExists(route, `R-1.2.3 The board draws ${routeId}`)
    const points = Array.from({ length: RouteSamples + 1 }, (_, index) =>
        routePointAt(route, index / RouteSamples)
    )
    const { centre } = spaceGeometry(from)
    return distance(route.from, centre) <= distance(route.to, centre) ? points : points.reverse()
}

/** R-3.7.1 */
export interface MoveWay {
    readonly piece: PieceRef
    readonly to: SpaceId
    readonly ferry: boolean
    /** R-4.2.3 In shillings. */
    readonly fare: number
    readonly boards: boolean
    readonly places: boolean
    readonly routeId: string
    readonly from: SpaceId
    readonly vessel?: VesselType
    readonly left?: VesselType
    readonly pause: number
}

export function waysOf(action: Move): readonly MoveWay[] {
    const { metadata, steps, godspeed, playerId } = action
    if (!metadata) {
        return []
    }
    const ways: MoveWay[] = []
    steps.forEach((step, index) => {
        const record = metadata.steps.at(index)
        if (record) {
            ways.push({
                piece: step.piece,
                to: step.to,
                ferry: step.ferry === true,
                fare: record.fare ?? 0,
                boards: step.vessel === 'board',
                places: step.vessel === 'place',
                routeId: record.routeId,
                from: record.from,
                vessel: record.vessel,
                left: record.left,
                pause: 0
            })
        }
    })
    if (godspeed && metadata.godspeed && playerId) {
        const record = metadata.godspeed
        ways.push({
            piece: { kind: 'pawn', playerId, n: godspeed.pawn },
            to: godspeed.to,
            ferry: godspeed.ferry === true,
            fare: record.fare ?? 0,
            boards: godspeed.vessel === 'board',
            places: godspeed.vessel === 'place',
            routeId: record.routeId,
            from: record.from,
            vessel: record.vessel,
            left: record.left,
            pause: GodspeedPause
        })
    }
    return ways
}

export function stepPath(
    { routeId, from, to }: Pick<MoveWay, 'routeId' | 'from' | 'to'>,
    { starts, ends }: { readonly starts?: Point; readonly ends?: Point }
): readonly Point[] {
    return [
        starts ?? spaceGeometry(from).centre,
        ...routeWalk(routeId, from),
        ends ?? spaceGeometry(to).centre
    ]
}

export function stepSeconds(path: readonly Point[]): number {
    return clamp(pathLength(path) / PieceSpeed, PieceLeast, PieceMost)
}

/** In seconds from the change's start. */
export interface TimedWay extends MoveWay {
    readonly key: string
    readonly at: number
    readonly duration: number
    readonly path?: readonly Point[]
    readonly first: boolean
    /** R-4.2.2, R-4.2.3 */
    readonly paysAt: number
}

/** R-3.7.1 */
export function timedWays(
    action: Move,
    { from, to }: BoardChange,
    standing?: StandingSteps,
    start = 0
): readonly TimedWay[] {
    const before = placedPieces(from, standing)
    const after = placedPieces(to)
    const ways = waysOf(action)
    const seen = standing?.steps ?? 0
    const walked = new Set<string>()
    let cursor = start
    let paid = start
    return ways.map((way, index): TimedWay => {
        const key = keyOfRef(way.piece)
        const costs = way.ferry || way.places
        if (index < seen) {
            const paysAt = paid
            paid += costs ? PaidGap : 0
            return { ...way, key, at: start, duration: 0, first: false, paysAt }
        }
        const first = !walked.has(key)
        walked.add(key)
        const last = !ways.slice(index + 1).some(({ piece }) => keyOfRef(piece) === key)
        const starts = first ? before.get(key)?.point : undefined
        const ends = last ? after.get(key)?.point : undefined
        const path = stepPath(way, { ...(starts ? { starts } : {}), ...(ends ? { ends } : {}) })
        const duration = stepSeconds(path)
        // R-3.7.3 Nothing walked before a Godspeed pressed as the last step: it sets off at once.
        const at = cursor + (seen > 0 && index === seen ? 0 : way.pause)
        cursor = at + duration + StepGap
        const paysAt = Math.max(at, paid)
        paid = costs ? paysAt + PaidGap : paid
        return { ...way, key, at, duration, path, first, paysAt }
    })
}

/** R-4.2.3 */
const fareSeconds = (fare: number) => PieceFlight + (fare - 1) * PieceGap

/** R-3.7.1, R-4.2.2, R-4.2.3, R-3.7.3 */
function playWays(
    plan: PlanBuilder,
    action: Move,
    { from, to }: BoardChange,
    start: number,
    standing?: StandingSteps
): { readonly ends: number; readonly named: ReadonlySet<string> } {
    const before = placedPieces(from, standing)
    const named = new Set<string>()
    const riders = new Map<string, MotionTarget>()
    const ownVessel = new Map<string, boolean>()
    let cursor = start
    for (const way of timedWays(action, { from, to }, standing, start)) {
        const { key, at, duration, path, first, paysAt } = way
        if (way.ferry) {
            cursor = Math.max(cursor, paysAt + fareSeconds(way.fare))
        }
        if (!path) {
            continue
        }
        named.add(key)
        if (first) {
            const placed = before.get(key)?.piece
            ownVessel.set(key, placed?.kind === 'pawn' && placed.vessel !== undefined)
        }
        if (way.left) {
            const slot = vesselTokenAt(way.from, way.left)
            const rider = riders.get(key) ?? { piece: key, part: 'rides' as const }
            plan.move('pieces', rider, at, 0, { opacity: 0 })
            riders.delete(key)
            plan.move(
                'pieces',
                plan.token({ kind: 'vessel', vessel: way.left }, slot, 'under', {
                    rests: `vessel:${way.from}:${way.left}`
                }),
                at,
                0,
                { reveal: true }
            )
            ownVessel.set(key, false)
        }
        if (way.vessel && !ownVessel.get(key) && !riders.has(key)) {
            const [place] = shifted([path[0]], 0, RideDrop)
            const rider = plan.token(
                { kind: 'vessel', vessel: way.vessel, size: Rider.vesselSize },
                place,
                'riding',
                { rests: ridesOf(key) }
            )
            riders.set(key, rider)
            plan.move('pieces', rider, at, 0, { reveal: true })
            const lying = vesselsOn(from, way.from, standing?.vesselsMoved)[way.vessel]
            if (way.boards && lying === 1) {
                plan.move('pieces', { piece: `vessel:${way.from}:${way.vessel}` }, at, 0, {
                    opacity: 0
                })
            }
        }
        const rider = riders.get(key)
        const ridden = shifted(path, 0, RideDrop)
        if (rider) {
            plan.move('pieces', rider, at, duration, { path: ridden })
        } else if (ownVessel.get(key)) {
            plan.move('pieces', { piece: key, part: 'rides', resting: true }, at, duration, {
                path: ridden
            })
        }
        if (way.ferry) {
            const ferry = plan.token({ kind: 'ferry' }, path[0], 'under')
            plan.move('pieces', ferry, at, duration, { path, reveal: true })
            plan.move('pieces', ferry, at + duration, FadeSeconds, { opacity: 0 })
        }
        const rides = rider !== undefined || ownVessel.get(key) === true
        const lands = plan.move('pieces', { piece: key }, at, duration, { path, rides }) + StepGap
        cursor = Math.max(cursor, lands)
    }
    return { ends: cursor, named }
}

/** R-3.7.4 */
function playPilfer(
    plan: PlanBuilder,
    action: Move,
    { from, to }: BoardChange,
    at: number
): number {
    const { pilfer, metadata } = action
    const good = Goods.find((one) => one === pilfer?.resource)
    if (!pilfer || !metadata?.pilfer || !good) {
        return at
    }
    const { spaceId } = metadata.pilfer
    const landing = placedPieces(to).get(keyOfRef(pilfer.piece))?.point
    const source = spaceGoodPlace(from, spaceId, good)
    const flight = arc(
        source?.point ?? spaceGeometry(spaceId).centre,
        landing ?? spaceGeometry(spaceId).centre
    )
    if (source?.key) {
        plan.move('goods', { piece: source.key }, at, 0, { opacity: 0 })
    }
    const token = plan.token({ kind: 'good', good, size: 26 }, flight[0])
    plan.pilferToken = token
    return plan.move('goods', token, at, PieceFlight, { path: flight, reveal: true })
}

interface PiecesStanding {
    readonly moved?: ReadonlySet<string>
    readonly stands?: StandingSteps
    readonly stays?: boolean
}

/** R-4.2.4 A pinned pawn keeps still whatever the slots do. */
function slidePieces(
    plan: PlanBuilder,
    { from, to }: BoardChange,
    at: number,
    { moved, stands, stays }: PiecesStanding = {}
): number {
    let ends = at
    const after = placedPieces(to, stays ? stands : undefined)
    for (const [key, { piece, point, spaceId }] of placedPieces(from, stands)) {
        const placed = after.get(key)
        if (!placed || moved?.has(key) || sameness(placed.point, point)) {
            continue
        }
        if (moved) {
            const pinned = piece.kind === 'pawn' && isPinned(from, piece.playerId, piece.n)
            if (pinned || placed.spaceId !== spaceId) {
                continue
            }
        }
        ends = Math.max(
            ends,
            plan.move('pieces', { piece: key }, at, SlideSeconds, { path: [point, placed.point] })
        )
    }
    return ends
}

function sameness(a: Point, b: Point): boolean {
    return a.x === b.x && a.y === b.y
}

interface HeldRole {
    readonly role: 'ruler' | 'subject' | 'serf'
    readonly playerId: string
}

function rolesOn(state: HydratedFeudumGameState, spaceId: SpaceId): readonly HeldRole[] {
    const { ruler, serf } = state.spaces[spaceId]
    return [
        ...(ruler ? [{ role: 'ruler' as const, playerId: ruler.playerId }] : []),
        ...(ruler?.subject ? [{ role: 'subject' as const, playerId: ruler.playerId }] : []),
        ...(serf ? [{ role: 'serf' as const, playerId: serf.playerId }] : [])
    ]
}

/** R-4.1.2 */
function slideRoles(plan: PlanBuilder, { from, to }: BoardChange, at: number): number {
    let ends = at
    for (const { id } of Spaces) {
        const before = rolesOn(from, id)
        const after = rolesOn(to, id)
        const geometry = spaceGeometry(id)
        for (const { role, playerId } of before) {
            const kept = after.some((held) => held.role === role && held.playerId === playerId)
            const taken = after.find(
                (held) =>
                    held.playerId === playerId &&
                    !before.some((was) => was.role === held.role && was.playerId === playerId)
            )
            if (!kept && taken) {
                ends = plan.move('markers', { piece: `marker:${id}:${role}` }, at, SlideSeconds, {
                    path: [geometry[role], geometry[taken.role]]
                })
            }
        }
    }
    return ends
}

/** R-4.5.2 */
function slideRanks(plan: PlanBuilder, { from, to }: BoardChange, at: number): number {
    let ends = at
    for (const space of GuildTrackSpaces) {
        const holder = from.guilds.tracks[space.guild][space.rank]
        if (!holder || to.guilds.tracks[space.guild][space.rank]?.playerId === holder.playerId) {
            continue
        }
        const next = GuildTrackSpaces.find(
            (other) =>
                other.guild === space.guild &&
                to.guilds.tracks[other.guild][other.rank]?.playerId === holder.playerId
        )
        if (!next) {
            continue
        }
        ends = plan.move('markers', { piece: `rank:${space.id}` }, at, SlideSeconds, {
            path: [rankMarkerAt(space.id), rankMarkerAt(next.id)]
        })
        if (holder.reeve) {
            plan.move('markers', { piece: `reeve:${space.id}` }, at, SlideSeconds, {
                path: [rankReeveAt(space.id), rankReeveAt(next.id)]
            })
        }
    }
    return ends
}

const knightMarkerSize = () =>
    guildPrinted('knight') ? PrintedSizes.knightMarker : GuildSizes.marker

/** R-4.8 */
function fillKnightRows(plan: PlanBuilder, { from, to }: BoardChange, at: number): number {
    let ends = at
    for (const { rowId, row } of knightRows(to)) {
        const was = from.guilds.knight.rows[rowId]?.markers ?? 0
        const lane = laneOfRow(to, rowId)
        const label = guildPoint('knight', knightRowLabel(lane))
        for (let column = was + 1; column <= row.markers; column += 1) {
            const token = plan.token(
                {
                    kind: 'marker',
                    owner:
                        'playerId' in row.owner
                            ? { playerId: row.owner.playerId }
                            : { colour: dummyRowColour(to, rowId) },
                    size: knightMarkerSize() * GuildScale
                },
                label,
                'over',
                { rests: knightMarkerPiece(rowId, column), guild: 'knight' }
            )
            ends = plan.move('markers', token, at + (column - was - 1) * GoodGap, SlideSeconds, {
                path: [label, guildPoint('knight', knightCell(lane, column))],
                reveal: true
            })
        }
    }
    return ends
}

/** R-3.14.2 */
function slideSeals(plan: PlanBuilder, { from, to }: BoardChange, at: number): number {
    let ends = at
    const slide = (place: Point, rests: string) => {
        const under = { x: place.x + ImmunitySealShift, y: place.y + MarkerSize / 2 }
        const start = { x: under.x, y: under.y + SealDrop }
        const token = plan.token({ kind: 'seal' }, start, 'under', { rests })
        ends = plan.move('markers', token, at, SlideSeconds, { path: [start, under], reveal: true })
    }
    for (const { id } of Spaces) {
        const before = from.spaces[id]
        const after = to.spaces[id]
        if (after.serf?.immune && !before.serf?.immune) {
            slide(spaceGeometry(id).serf, immunityOf(id, 'serf'))
        }
        if (after.ruler?.subjectImmune && !before.ruler?.subjectImmune) {
            slide(spaceGeometry(id).subject, immunityOf(id, 'subject'))
        }
    }
    return ends
}

/** R-3.7.5, R-4.9.1 */
export function trackDiscPlace(
    table: ReadonlyMap<string, Point>,
    disc: TrackDisc,
    step: number
): Point {
    const at = trackPlace(table, disc.spaceId)
    return { x: at.x + fanOffset(disc.index, disc.count, step), y: at.y }
}

/** R-3.7.5, R-4.9-H2 */
function slideTrackDiscs(plan: PlanBuilder, { from, to }: BoardChange, at: number): number {
    let ends = at
    const tracks = [
        { of: voyageDiscs, table: VoyageSpaces, step: VoyageFanStep },
        { of: serviceDiscs, table: ServiceSpaces, step: ServiceFanStep }
    ]
    for (const { of, table, step } of tracks) {
        const after = of(to)
        for (const disc of of(from)) {
            const next = after.find(({ key }) => key === disc.key)
            if (!next) {
                continue
            }
            const start = trackDiscPlace(table, disc, step)
            const end = trackDiscPlace(table, next, step)
            if (!sameness(start, end)) {
                ends = plan.move('markers', { piece: disc.key }, at, SlideSeconds, {
                    path: [start, end]
                })
            }
        }
    }
    return ends
}

/** R-4.3.4 */
function flipLocations(plan: PlanBuilder, { from, to }: BoardChange, at: number): number {
    let ends = at
    for (const { id, startingSpace } of Spaces) {
        const was = from.spaces[id].location
        const now = to.spaces[id].location
        const guild = feudumGuildOf(now)
        if (locationKindOf(was) === locationKindOf(now) && feudumGuildOf(was) === guild) {
            continue
        }
        plan.move('discs', { piece: `disc:${id}` }, at, FlipSeconds, { scaleX: 0 })
        const face = plan.token(
            {
                kind: 'location',
                location: locationKindOf(now),
                ...(guild ? { guild } : {}),
                start: startingSpace === true
            },
            spaceGeometry(id).centre,
            'under',
            { scaleX: 0, rests: `disc:${id}` }
        )
        ends = plan.move('discs', face, at + FlipSeconds, FlipSeconds, { scaleX: 1, reveal: true })
    }
    return ends
}

export interface GoodPlace {
    readonly point: Point
    readonly key?: string
    /** R-1.1 */
    readonly single?: boolean
}

function spaceGoodPlace(
    state: HydratedFeudumGameState,
    spaceId: SpaceId,
    good: Good
): GoodPlace | undefined {
    const kinds = goodKinds(state.spaces[spaceId].goods)
    const slot = kinds.findIndex((kind) => kind.good === good)
    if (slot < 0) {
        return undefined
    }
    return {
        point: plateSlot(spaceGeometry(spaceId).plate, slot),
        key: `good:${spaceId}:${good}`,
        single: kinds[slot].count === 1
    }
}

function barnGoodPlace(state: HydratedFeudumGameState, good: Good): GoodPlace {
    const stack = goodStacks(state.guilds.farmer.barn).find((one) => one.good === good)
    const top = stack ? stack.tokens - 1 : 0
    return {
        point: guildPoint('farmer', barnTokenAt(good, top)),
        ...(stack && !stack.count
            ? { key: `good:${FarmerBarn.id}:${good}:${top}`, single: true }
            : {})
    }
}

interface GoodHolder {
    readonly count: (state: HydratedFeudumGameState, good: Good) => number
    readonly place?: (state: HydratedFeudumGameState, good: Good) => GoodPlace | undefined
    readonly guild?: GuildId
}

export type GuildsApart = readonly GuildId[]

const GoodHolders: readonly GoodHolder[] = [
    ...Spaces.map(({ id }): GoodHolder => ({
        count: (state, good) => state.spaces[id].goods[good],
        place: (state, good) => {
            const shown = spaceGoodPlace(state, id, good)
            return shown ?? { point: plateSlot(spaceGeometry(id).plate, 0) }
        }
    })),
    {
        count: (state, good) => state.guilds.farmer.barn[good],
        place: barnGoodPlace,
        guild: 'farmer'
    },
    ...MarketSpaces.map((space): GoodHolder => ({
        count: (state, good) =>
            space.good === good && state.guilds.merchant.market[space.id] ? 1 : 0,
        place: () => ({
            point: guildPoint('merchant', guildSlot(space.id)),
            key: `good:${space.id}`,
            single: true
        }),
        guild: 'merchant'
    })),
    ...AlchemistCartSpaces.map((space): GoodHolder => ({
        count: (state, good) =>
            space.good === good && state.guilds.alchemist.carts[space.id] ? 1 : 0,
        place: () => ({
            point: guildPoint('alchemist', guildSlot(space.id)),
            key: `good:${space.id}`,
            single: true
        }),
        guild: 'alchemist'
    })),
    { count: (state, good) => state.supply.haversack[good] }
]

export interface GoodCrossing {
    readonly good: Good
    readonly place?: GoodPlace
}

interface GoodCrossings {
    readonly pairs: readonly {
        readonly good: Good
        readonly from: GoodPlace
        readonly to: GoodPlace
    }[]
    readonly leaving: readonly GoodCrossing[]
    readonly arriving: readonly GoodCrossing[]
}

function goodCrossings(
    { from, to }: BoardChange,
    pilfered?: { readonly good: Good; readonly holder: GoodHolder },
    apart: GuildsApart = []
): GoodCrossings {
    const pairs: { good: Good; from: GoodPlace; to: GoodPlace }[] = []
    const left: GoodCrossing[] = []
    const reached: GoodCrossing[] = []
    for (const good of Goods) {
        const leaving: GoodHolder[] = []
        const arriving: GoodHolder[] = []
        for (const holder of GoodHolders) {
            let change = holder.count(to, good) - holder.count(from, good)
            if (pilfered?.good === good && pilfered.holder === holder) {
                change += 1
            }
            for (let times = change; times < 0; times += 1) {
                leaving.push(holder)
            }
            for (let times = change; times > 0; times -= 1) {
                arriving.push(holder)
            }
        }
        const onBoard = (holder: GoodHolder) =>
            holder.place !== undefined && (!holder.guild || !apart.includes(holder.guild))
        const leavingOn = leaving.filter(onBoard)
        const arrivingOn = arriving.filter(onBoard)
        const paired = Math.min(leavingOn.length, arrivingOn.length)
        for (let pair = 0; pair < paired; pair += 1) {
            const source = leavingOn[pair].place?.(from, good)
            const landing = arrivingOn[pair].place?.(to, good)
            if (source && landing) {
                pairs.push({ good, from: source, to: landing })
            }
        }
        const unpaired = (holders: readonly GoodHolder[], on: readonly GoodHolder[]) => [
            ...on.slice(paired),
            ...holders.filter((holder) => !onBoard(holder))
        ]
        for (const holder of unpaired(leaving, leavingOn)) {
            const place = holder.place?.(from, good)
            if (place || !holder.place) {
                left.push({ good, place })
            }
        }
        for (const holder of unpaired(arriving, arrivingOn)) {
            const place = holder.place?.(to, good)
            if (place || !holder.place) {
                reached.push({ good, place })
            }
        }
    }
    return { pairs, leaving: left, arriving: reached }
}

/** R-3.7.4 */
export function goodsOffTheBoard(
    change: BoardChange,
    action?: GameAction,
    apart: GuildsApart = []
): Pick<GoodCrossings, 'leaving' | 'arriving'> {
    const pilfered = action && isMove(action) ? pilferedHolder(action) : undefined
    const { leaving, arriving } = goodCrossings(change, pilfered, apart)
    return { leaving, arriving }
}

/** R-1.1 */
function flyGoods(
    plan: PlanBuilder,
    change: BoardChange,
    at: number,
    pilfered: { readonly good: Good; readonly holder: GoodHolder } | undefined,
    apart: GuildsApart
): number {
    const { pairs } = goodCrossings(change, pilfered, apart)
    const gap = pieceGap(pairs.length)
    let launch = at
    let ends = at
    for (const { good, from: source, to: landing } of pairs) {
        if (source.key) {
            const piece: MotionTarget = source.single
                ? { piece: source.key }
                : { piece: source.key, resting: true }
            plan.move('goods', piece, launch, 0, { opacity: 0 })
        }
        const token = plan.token({ kind: 'good', good, size: 24 }, source.point, 'over', {
            rests: landing.key
        })
        ends = plan.move('goods', token, launch, PieceFlight, {
            path: arc(source.point, landing.point),
            reveal: true
        })
        launch += gap
    }
    return ends
}

function epochPlace(state: HydratedFeudumGameState): Point | undefined {
    return trackPlace(EpochRays, state.epoch)
}

export function isDawnStep(action: GameAction): boolean {
    return isRollProgressDie(action) || isBeginDawn(action) || dropsOnTheBoard(action)
}

/** R-4.12.4, R-4.12.5 */
export function dropsOnTheBoard(action: GameAction): boolean {
    return isReplenishMap(action) || isReplenishGuilds(action)
}

function boxAbout({ x, y }: Point, width: number, height = width): BoundingBox {
    return { x: x - width / 2, y: y - height / 2, width, height }
}

/** R-4.12 */
function epochWay({ from, to }: BoardChange) {
    const start = epochPlace(from)
    const end = epochPlace(to)
    if (!start || !end || sameness(start, end)) {
        return undefined
    }
    return { start, end, box: unionOfBoxes([boxAbout(start, EpochRing), boxAbout(end, EpochRing)]) }
}

/** R-6.1, R-1.2.5 */
const emptyStacks = (state: HydratedFeudumGameState): readonly RegionId[] =>
    RegionIds.filter((region) => stackView(state, region).topEpoch === undefined)

/** R-4.12 */
function slideEpoch(plan: PlanBuilder, change: BoardChange, at: number, isInView = false): number {
    const way = epochWay(change)
    if (!way) {
        return at
    }
    const { start, end, box } = way
    if (!isInView) {
        plan.show([box], at)
    }
    const ends = plan.move('dawn', { piece: 'epoch-marker' }, at, EpochSeconds, {
        path: arc(start, end, EpochRise)
    })
    const glow = plan.token({ kind: 'glow' }, end)
    plan.move('dawn', glow, ends, 0, { reveal: true })
    plan.move('dawn', glow, ends + EpochHold, 0, { opacity: 0 })
    return ends
}

const stackRing = (region: RegionId) => boxAbout(StackCentres[region], StackRing)

function dieRun({ x, y }: Point, run: number): readonly Point[] {
    const short = run < DieRuns[0]
    return Array.from({ length: DieSteps }, (_, index) => {
        const gone = index / (DieSteps - 1)
        const back = run * (1 - gone ** (short ? 4 : 1))
        const high = DieBounce * (short ? Math.sqrt(1 - gone) : 1 - gone)
        return { x: x - back, y: y - Math.abs(Math.sin(gone * 7)) * high }
    })
}

/** R-4.11.1 */
interface ShownRoll {
    readonly region: RegionId
    readonly tumbles: number
    readonly stops: number
}

/**
 * R-4.11.1 The first refusal and the roll that counts take their whole time, so each stop is read.
 */
function rollsShown(faces: readonly RegionId[], sideways: boolean): readonly ShownRoll[] {
    const refused = faces.slice(0, -1)
    const later = Math.max(1, refused.length - 1)
    const shown = later > LaterRefusals ? refused.slice(-1) : refused
    const first = { tumbles: TumbleSeconds, stops: sideways ? RefusedHoldSideways : FaceHold }
    const share = RollSeconds / later
    const tumbles = Math.max(ViewSlideSeconds, (share * TumbleSeconds) / RollSeconds)
    return [
        ...shown.map((region, index) => ({
            region,
            ...(index === 0 || later === 1 ? first : { tumbles, stops: share - tumbles })
        })),
        ...faces.slice(-1).map((region) => ({ region, tumbles: TumbleSeconds, stops: FaceHold }))
    ]
}

/** R-4.11.1 */
function playDie(plan: PlanBuilder, faces: readonly RegionId[], at: number): number {
    const shown = rollsShown(faces, plan.table.sideways ?? false)
    if (shown.length === 0) {
        return at
    }
    const size = plan.px(58, 74)
    const body = size * DieBody
    const foot = TableArea.y + TableArea.height
    const spot = {
        x: DieCentre.x,
        y: Math.min(DieCentre.y - DieRise, foot - (body * DieTumbles) / 2)
    }
    const stands = boxAbout(spot, body * DieStands)
    const comes = DieRuns.map((run) => dieRun(spot, run))
    const rollsBy = (path: readonly Point[]) =>
        unionOfBoxes(path.map((at) => boxAbout(at, body * DieTumbles)))
    const { view } = plan.table
    const best = [RegionIds, shown.map(({ region }) => region), []]
        .flatMap((regions) =>
            comes.map((path) => ({
                path,
                box: unionOfBoxes([rollsBy(path), ...regions.map(stackRing)])
            }))
        )
        .find(({ box }) => !view || view.holds(box))
    const path = best?.path ?? comes[0]
    const rolls = rollsBy(path)
    const stroke = plan.px(...RingStroke)
    let cursor = at
    plan.show([best?.box ?? rolls], cursor)
    for (const [index, { region, tumbles, stops }] of shown.entries()) {
        const refused = index < shown.length - 1
        const die = plan.token({ kind: 'die', number: dieNumber(region), size }, path[0])
        plan.show([rolls], cursor)
        plan.move('die', { piece: 'progress-die' }, cursor, tumbles, { turns: 1 })
        cursor = plan.move('die', die, cursor, tumbles, {
            path,
            reveal: true,
            turns: 2
        })
        const ring = stackRing(region)
        plan.show([unionOfBoxes([stands, ring]), ring], cursor - ViewSlideSeconds)
        plan.rings.push({
            look: refused ? 'refused' : 'named',
            box: ring,
            stroke,
            at: cursor,
            seconds: stops
        })
        if (!refused) {
            plan.move('die', { piece: `stack:${region}` }, cursor, PulseSeconds, {
                pulse: PulseScale
            })
        }
        cursor += stops
        plan.move('die', die, cursor, 0, { opacity: 0 })
    }
    return cursor
}

/** R-4.11-H2 */
function turnTile(
    plan: PlanBuilder,
    to: HydratedFeudumGameState,
    {
        region,
        tileId,
        landscape
    }: { readonly region: RegionId; readonly tileId: TileId; readonly landscape: LandscapeKind },
    at: number
): number {
    const { epoch } = tileById(tileId)
    const stack = StackCentres[region]
    const size = plan.px(84, 118)
    const up = { x: stack.x, y: stack.y - (plan.table.phone ? TileRise.phone : TileRise.desk) }
    const large = boxAbout(up, size)
    let cursor = at
    plan.show([unionOfBoxes([large, stackRing(region)]), large], cursor)
    plan.move('tiles', { piece: `stack:${region}` }, cursor, 0, { opacity: 0 })
    const { topEpoch, count } = stackView(to, region)
    if (topEpoch !== undefined) {
        const left = plan.token(
            { kind: 'tile-back', epoch: topEpoch, region, size: StackSize, count },
            stack,
            'over',
            { rests: `stack:${region}` }
        )
        plan.move('tiles', left, cursor, 0, { reveal: true })
    }
    const back = plan.token({ kind: 'tile-back', epoch, region, size }, stack, 'over', {
        size: StackSize / size
    })
    const front = plan.token({ kind: 'tile', epoch, landscape, size }, up, 'over', { scaleX: 0 })
    cursor = plan.move('tiles', back, cursor, TileLift, {
        path: [stack, up],
        reveal: true,
        size: 1
    })
    cursor = plan.move('tiles', back, cursor, TileTurn, { scaleX: 0 })
    plan.move('tiles', back, cursor, 0, { opacity: 0 })
    cursor = plan.move('tiles', front, cursor, TileTurn, { scaleX: 1, reveal: true })
    cursor = plan.move('tiles', front, cursor + FaceHold, TileLeave, { size: 0 })
    return plan.move('tiles', front, cursor, 0, { opacity: 0 })
}

interface Drop {
    readonly row: PlanRow
    readonly face: TokenFace
    readonly point: Point
    readonly size: number
    readonly comesAt?: number
    readonly rests: string
    readonly group: string
    readonly guild?: GuildId
}

/** R-4.12.4 */
function newGoods({ from, to }: BoardChange, comesAt: number): readonly Drop[] {
    return Spaces.flatMap(({ id }) =>
        Goods.flatMap((good): Drop[] => {
            const more = to.spaces[id].goods[good] > from.spaces[id].goods[good]
            const place = more ? spaceGoodPlace(to, id, good) : undefined
            return place?.key
                ? [
                      {
                          row: 'goods',
                          face: { kind: 'good', good, size: PlateGood.size },
                          point: place.point,
                          size: PlateGood.size,
                          comesAt: comesAt / PlateGood.size,
                          rests: place.key,
                          group: place.key
                      }
                  ]
                : []
        })
    ).sort((a, b) => a.point.x - b.point.x)
}

/** R-4.12.5 */
function guildRefills({ from, to }: BoardChange): readonly Drop[] {
    const drops: Drop[] = []
    const add = (
        guild: GuildId,
        group: string,
        row: PlanRow,
        { at, size, rests }: { readonly at: Point; readonly size: number; readonly rests: string },
        faceOf: (size: number) => TokenFace
    ) => {
        const drawn = size * GuildScale
        drops.push({
            row,
            face: faceOf(drawn),
            point: guildPoint(guild, at),
            size: drawn,
            rests,
            group: `${guild}:${group}`,
            guild
        })
    }
    const goodFace = (good: Good) => (size: number) => ({ kind: 'good', good, size }) as const
    const was = from.guilds
    const now = to.guilds
    for (const { id, good, space } of MarketSpaces) {
        if (now.merchant.market[id] && !was.merchant.market[id]) {
            const place = { at: guildSlot(id), size: GuildSizes.good, rests: `good:${id}` }
            add('merchant', `row-${space}`, 'goods', place, goodFace(good))
        }
    }
    const cartGood = guildPrinted('alchemist') ? PrintedSizes.cartGood : GuildSizes.good
    for (const { id, good } of AlchemistCartSpaces) {
        if (now.alchemist.carts[id] && !was.alchemist.carts[id]) {
            const place = { at: guildSlot(id), size: cartGood, rests: `good:${id}` }
            add('alchemist', 'carts', 'goods', place, goodFace(good))
        }
    }
    const forSale = ({ vesselsForSale }: typeof now.alchemist, vessel: VesselType) =>
        vesselsForSale.filter((one) => one === vessel).length
    for (const vessel of VesselTypes) {
        if (forSale(now.alchemist, vessel) > forSale(was.alchemist, vessel)) {
            const place = {
                at: vesselForSale(vessel),
                size: vesselForSaleSize(),
                rests: `vessel-for-sale:${vessel}`
            }
            add('alchemist', 'vessels', 'markers', place, (size) => ({
                kind: 'vessel',
                vessel,
                size
            }))
        }
    }
    for (const { rowId, row } of knightRows(to)) {
        const owner =
            'playerId' in row.owner
                ? { playerId: row.owner.playerId }
                : { colour: dummyRowColour(to, rowId) }
        for (
            let column = (was.knight.rows[rowId]?.markers ?? 0) + 1;
            column <= row.markers;
            column += 1
        ) {
            const place = {
                at: knightCell(laneOfRow(to, rowId), column),
                size: knightMarkerSize(),
                rests: knightMarkerPiece(rowId, column)
            }
            add('knight', 'rows', 'markers', place, (size) => ({ kind: 'marker', owner, size }))
        }
    }
    const sealSize = guildPrinted('noble') ? PrintedSizes.seal : GuildSizes.seal
    for (const { id } of ScrollSpaces) {
        if (now.noble.scrolls[id] && !was.noble.scrolls[id]) {
            const place = { at: guildSlot(id), size: sealSize, rests: `seal:${id}` }
            add('noble', 'scrolls', 'markers', place, (size) => ({ kind: 'seal', size }))
        }
    }
    const beadOf = (sealId: SealId, at: Point) => ({
        at,
        size: GuildSizes.bead,
        rests: `bead:${sealId}`
    })
    const beadFace = (sealId: SealId) => (size: number) =>
        ({ kind: 'bead', value: beadValue(sealId), size }) as const
    for (const [index, sealId] of now.monk.rosary.entries()) {
        if (!was.monk.rosary.includes(sealId)) {
            add('monk', 'rosary', 'markers', beadOf(sealId, rosaryBead(index)), beadFace(sealId))
        }
    }
    for (const { id } of ChickenSpaces) {
        const sealId = now.farmer.chickens[id]
        if (sealId && !was.farmer.chickens[id]) {
            add('farmer', id, 'markers', beadOf(sealId, guildSlot(id)), beadFace(sealId))
        }
    }
    for (const { good, tokens, count } of goodStacks(now.farmer.barn)) {
        const added = now.farmer.barn[good] - was.farmer.barn[good]
        for (let index = tokens - 1; index >= tokens - added; index -= 1) {
            const onto = count ? tokens - 1 : index
            const place = {
                at: barnTokenAt(good, onto),
                size: GuildSizes.good,
                rests: `good:${FarmerBarn.id}:${good}:${onto}`
            }
            add('farmer', 'barn', 'goods', place, goodFace(good))
        }
    }
    return drops
}

function grouped(drops: readonly Drop[], by: (drop: Drop) => string): readonly (readonly Drop[])[] {
    const groups = new Map<string, Drop[]>()
    for (const drop of drops) {
        const key = by(drop)
        groups.set(key, [...(groups.get(key) ?? []), drop])
    }
    return [...groups.values()]
}

type StillRing = Omit<StepRing, 'at' | 'seconds' | 'lasts'>

function ringsRound(plan: PlanBuilder, drops: readonly Drop[]): readonly StillRing[] {
    const { table } = plan
    const stroke = plan.px(2, 2.5)
    const rooms = grouped(drops, ({ group }) => group).map((pieces) => {
        const [{ guild, face }] = pieces
        const { size: stands, ...from } = (guild && table.standOf?.(guild)) ?? PrintedStand
        const boxes = pieces.map(({ point, size }) =>
            boxAbout(standsAt({ ...from, size: stands }, point), size * stands)
        )
        const least = !guild
            ? plan.px(24, 32)
            : face.kind === 'vessel'
              ? plan.px(22, 32)
              : plan.px(18, 27)
        const across = (least + 2 * (stroke + plan.px(3, 3))) * stands
        return ringRound(boxes, stroke + plan.px(1.5, 1.5), across)
    })
    return keptApart(rooms).map(({ outer, round }) => ({
        look: 'landed',
        box: outer,
        round,
        stroke
    }))
}

function fallsTo(rings: readonly StillRing[]): BoundingBox {
    const landed = unionOfBoxes(rings.map(({ box }) => box))
    const top = Math.max(TableArea.y, landed.y - DropRise)
    return { ...landed, y: top, height: landed.y + landed.height - top }
}

function stopsFor(plan: PlanBuilder, drops: readonly Drop[]): readonly (readonly Drop[])[] {
    const { view } = plan.table
    const holds = (some: readonly Drop[]) => !view || view.holds(fallsTo(ringsRound(plan, some)))
    if (drops.length === 0 || holds(drops)) {
        return drops.length === 0 ? [] : [drops]
    }
    const guilds = grouped(drops, ({ guild, group }) => guild ?? group)
    const parts = guilds
        .flatMap((guild) => (holds(guild) ? [guild] : grouped(guild, ({ group }) => group)))
        .sort((a, b) => sideOf(a) - sideOf(b))
    const stops: (readonly Drop[])[] = []
    for (const part of parts) {
        const before = stops.at(-1)
        const together = before && [...before, ...part]
        if (together && holds(together)) {
            stops[stops.length - 1] = together
        } else {
            stops.push(part)
        }
    }
    return stops
}

function sideOf([{ guild }]: readonly Drop[]): number {
    const area = guild && GuildAreas[guild]
    return area ? area.x * TableArea.height + area.y : 0
}

/** R-4.12.4, R-4.12.5 */
function dropPieces(plan: PlanBuilder, change: BoardChange, action: GameAction, at: number) {
    const stops = stopsFor(
        plan,
        isReplenishMap(action) ? newGoods(change, plan.px(24, 32)) : guildRefills(change)
    )
    const seconds = RingSeconds.at(stops.length - 1) ?? RingLeast
    let cursor = at
    for (const [index, drops] of stops.entries()) {
        const last = index === stops.length - 1
        const rings = ringsRound(plan, drops)
        plan.show([fallsTo(rings), unionOfBoxes(rings.map(({ box }) => box))], cursor)
        for (const { row, face, point, size, comesAt = 1, rests, guild } of drops) {
            const above = {
                x: point.x,
                y: Math.max(TableArea.y + size / 2, point.y - DropRise)
            }
            const token = plan.token(face, above, 'over', {
                rests,
                size: comesAt,
                ...(guild === 'knight' ? { guild } : {})
            })
            plan.move(row, token, cursor, DropSeconds, {
                path: [above, point],
                reveal: true,
                size: 1
            })
        }
        cursor += DropSeconds
        plan.rings.push(...rings.map((ring) => ({ ...ring, at: cursor, seconds, lasts: last })))
        cursor += last ? 0 : seconds
    }
    return cursor
}

/** R-6.1 */
interface OpenedTable {
    readonly stage: ScoreStage
    readonly at: number
}

/** R-6.1 */
function openTheEnd(
    plan: PlanBuilder,
    change: BoardChange,
    { epoch }: DawnRecord,
    at: number
): OpenedTable | undefined {
    const way = epochWay(change)
    if (!way || sunray(epoch).epoch !== LastEpoch) {
        return undefined
    }
    const stacks = emptyStacks(change.to).map(stackRing)
    const stage = plan.openTheTable([unionOfBoxes([way.box, ...stacks]), way.box], at)
    const stroke = plan.px(...RingStroke)
    const seconds = EpochSeconds + EpochHold
    plan.rings.push(...stacks.map((box) => ({ look: 'named' as const, box, stroke, at, seconds })))
    return { stage, at }
}

/** R-4.12.1 to R-4.12.3 */
function playScores(
    plan: PlanBuilder,
    state: HydratedFeudumGameState,
    record: DawnRecord,
    at: number,
    opened?: OpenedTable
): number {
    const { table } = plan
    const stage = opened?.stage ?? table.beside?.(table.view?.stands) ?? table
    const stands = stage.view?.stands
    const scores = planScores(state, record, stage, at, opened?.at)
    const up: { readonly token: MotionTarget; readonly until: number }[] = []
    if (stands) {
        plan.slides.push({ at, corner: scores.stops.at(0)?.corner ?? stands, scale: stage.scale })
    }
    let head = stands?.y ?? TableArea.y
    for (const [index, stop] of scores.stops.entries()) {
        if (index > 0 && stop.corner) {
            plan.slides.push({ at: stop.at, corner: stop.corner, scale: stage.scale })
        }
        head = stop.corner?.y ?? head
        const stepEnds = scores.stops.find(
            (later, place) => place >= index && later.last && later.step === stop.step
        )
        for (const tab of stop.tabs) {
            const place = middleOf(tab.box)
            const falls = stop.step === 'fill'
            const highest = Math.min(place.y, Math.max(TableArea.y, head) + tab.box.height / 2)
            const above = { x: place.x, y: Math.max(highest, place.y - DropRise) }
            const token = plan.token({ kind: 'score', tab }, falls ? above : place, 'over', {
                size: falls ? 1 : TabStart
            })
            plan.move('scores', token, stop.showsAt, falls ? DropSeconds : TabSeconds, {
                ...(falls ? { path: [above, place] } : {}),
                reveal: true,
                size: 1
            })
            if (!falls && stepEnds) {
                up.push({ token, until: stepEnds.at + stepEnds.seconds })
            }
        }
    }
    for (const { token, until } of up) {
        plan.move('scores', token, until, 0, { opacity: 0 })
    }
    plan.scores = scores
    return scores.endsAt
}

/** R-3.14.1, R-3.14.2 */
export const CardFlightSeconds = 0.45

/** R-3.14.1, R-3.14.2 */
export function defendFlies(action: GameAction): boolean {
    return (
        (isAnswerAttack(action) && action.flipDefend) ||
        (isAnswerStarve(action) && action.royalImmunity)
    )
}

function playStateRows(
    plan: PlanBuilder,
    change: BoardChange,
    at: number,
    apart: GuildsApart,
    pilfered?: { readonly good: Good; readonly holder: GoodHolder }
): number {
    const primary = Math.max(
        slideRoles(plan, change, at),
        slideRanks(plan, change, at),
        slideTrackDiscs(plan, change, at),
        flipLocations(plan, change, at),
        slideSeals(plan, change, at),
        fillKnightRows(plan, change, at)
    )
    return flyGoods(plan, change, primary, pilfered, apart)
}

function pilferedHolder(action: Move): { good: Good; holder: GoodHolder } | undefined {
    const good = Goods.find((one) => one === action.pilfer?.resource)
    const spaceId = action.metadata?.pilfer?.spaceId
    const index = Spaces.findIndex(({ id }) => id === spaceId)
    const holder = GoodHolders.at(index)
    return good && index >= 0 && holder && action.pilfer?.from === 'space'
        ? { good, holder }
        : undefined
}

/** R-3.9.1 */
export function paysGoodsFirst({ from, to }: BoardChange, action: GameAction | undefined): boolean {
    if (!isImprove(action)) {
        return false
    }
    const before = from.getPlayerState(action.playerId).goods
    const after = to.getPlayerState(action.playerId).goods
    return Goods.some((good) => after[good] < before[good])
}

/** docs/hidden-information.md: only public state is read, so no motion reveals another seat's hand. */
export function planBoardMotion({
    from,
    to,
    action,
    flightRoom = 0,
    apart = [],
    table,
    standing
}: BoardChange & {
    readonly action: GameAction
    readonly standing?: StandingSteps
    readonly flightRoom?: number
    readonly apart?: GuildsApart
    readonly table?: DawnTable
}): BoardPlan {
    const plan = new PlanBuilder(table)
    const change = { from, to }
    let cursor = table?.startsAt ?? 0
    if (dropsOnTheBoard(action)) {
        plan.flightsAt = dropPieces(plan, change, action, cursor)
        return plan
    }
    let pilfered: { good: Good; holder: GoodHolder } | undefined
    if (isMove(action)) {
        const { ends, named } = playWays(plan, action, change, cursor, standing)
        cursor = slidePieces(plan, change, ends, {
            moved: named,
            ...(standing ? { stands: standing } : {})
        })
        cursor = playPilfer(plan, action, change, cursor)
        pilfered = pilferedHolder(action)
    } else {
        cursor = slidePieces(
            plan,
            change,
            cursor,
            standing ? { stands: standing, stays: true } : {}
        )
    }
    if (isRollProgressDie(action) && action.metadata) {
        const { faces, removed, epochTriggered } = action.metadata
        cursor = playDie(plan, faces, cursor)
        cursor = removed ? turnTile(plan, to, removed, cursor) : cursor
        if (epochTriggered && sunray(epochTriggered).epoch === LastEpoch) {
            plan.keepTheRing(cursor)
        }
    }
    // R-4.12
    if (isBeginDawn(action) && action.metadata) {
        const opened = openTheEnd(plan, change, action.metadata, cursor)
        const dawns = slideEpoch(plan, change, cursor, opened !== undefined)
        const opensAt = dawns > cursor ? dawns + EpochHold : cursor
        plan.flightsAt = playScores(plan, to, action.metadata, opensAt, opened)
        return plan
    }
    const dawns = slideEpoch(plan, change, cursor)
    cursor = dawns
    // R-3.14.1, R-3.14.2
    const cardFirst = defendFlies(action)
    // R-3.9.1
    const paidFirst = paysGoodsFirst(change, action)
    const flightsFirst = cardFirst || paidFirst
    if (flightsFirst) {
        cursor += cardFirst ? CardFlightSeconds : PieceFlight
    }
    if (!isConquer(action) && combatOf(action)) {
        cursor += TallyRest
        plan.restsUntil = cursor
    }
    cursor = playStateRows(plan, change, cursor, apart, pilfered)
    if (flightRoom > 0 && plan.pilferToken) {
        // R-3.7.4
        plan.move('goods', plan.pilferToken, cursor, 0, { opacity: 0 })
    }
    plan.flightsAt = flightsFirst ? 0 : cursor
    return plan
}

export function planDirect(change: BoardChange, apart: GuildsApart = []): BoardPlan {
    const plan = new PlanBuilder()
    slidePieces(plan, change, 0)
    playStateRows(plan, change, 0, apart)
    slideEpoch(plan, change, 0)
    return {
        tokens: plan.tokens,
        motions: plan.motions.flatMap((motion) => {
            const { path, pulse, turns, ...kept } = motion
            if ((pulse || turns) && !path && kept.opacity === undefined && !kept.reveal) {
                return []
            }
            return [
                {
                    ...kept,
                    at: 0,
                    duration: Math.min(motion.duration, FastSeconds),
                    ...(path ? { path: [path[0], path[path.length - 1]] } : {})
                }
            ]
        })
    }
}
