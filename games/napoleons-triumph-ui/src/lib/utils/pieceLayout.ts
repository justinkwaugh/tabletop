import { assertExists, type Point } from '@tabletop/common'
import {
    AUSTERLITZ,
    samePosition,
    standingGroupKey,
    type Commander,
    type HydratedNapoleonsTriumphGameState,
    type Position,
    type ProjectedUnit
} from '@tabletop/napoleons-triumph'
import {
    APPROACH_GEOMETRY,
    LOCALE_GEOMETRY,
    type ApproachGeometry,
    type LocaleGeometry
} from '$lib/map/boardGeometry.js'
import {
    BLOCK_LENGTH,
    BLOCK_THICKNESS,
    blockCorners,
    coveredBy,
    blockSamples,
    type BlockFootprint
} from './blockShape.js'
import { screenAxes, uprightAngle } from './boardView.js'
import { nearBox, type OrientedBox } from './orientedBox.js'
import { insidePolygon } from './polygon.js'
import { TARGET_BAR_DEPTH, approachBarBox, targetBarBox } from './targetBar.js'
import { inReadingOrder } from './unitTypeOrder.js'
import { byCommander } from './groupOrder.js'

export const BAR_HALF_THICKNESS = 6
const BAR_GAP = 3
const NEAREST_TO_THE_BAR = BAR_HALF_THICKNESS + BAR_GAP
const COLUMN_GAP = 6
const RESERVE_ROW_GAP = 5
const FILE_GROUP_GAP = 10
const MIN_RANK_SPACING = 7
const INSIDE_STEP = 2
const FAR_SIDE_CLEARANCE = 6
const ROOM_CHOICES = 5
const FULL_RANK_SPACING = BLOCK_THICKNESS + 2
const LEVEL_TOLERANCE = 0.5
const SETTLE_STEP = 12
// Deliberate: files keep the same clear gap from a neighbouring stack as groups in one file keep from
// each other, so two stacks in adjoining locales are not read as one.
const NEIGHBOUR_CLEARANCE = FILE_GROUP_GAP
// Deliberate: a reserve stands as far from the pieces fronting an approach as groups in one file do,
// so the two are never read as one stack.
const RESERVE_CLEARANCE = FILE_GROUP_GAP
// Deliberate: a reserve keeps the same gap from its locale's approach bars, so that where a bar runs
// level across the screen the reserve is not read as a corps blocking that approach.
const RESERVE_BAR_CLEARANCE = RESERVE_CLEARANCE
const OVERLAP_COST = 12
// Deliberate: a reserve gets off a level approach bar only by moving where it lies over no piece, no
// offered target bar a player taps, and no edge of its locale it did not cross before.
const BAR_CROWDING_COST = 1
const STRAY_COST = 3
const DRIFT_COST = 0.02
const AT_THE_ANCHOR: Point = { x: 0, y: 0 }

export interface BlockSprite extends BlockFootprint {
    unit: ProjectedUnit
}

export interface PieceGroup {
    key: string
    playerId: string
    position?: Position
    commander?: Commander
    units: ProjectedUnit[]
}

export interface PlacedGroup extends PieceGroup {
    position: Position
    /** Where its singled-out units are shown nearest, when the viewer does not read the stack. */
    singledOutTowards?: Point
}

/**
 * Units an attack or a history picture singles out, the ones to show outermost first, and the place
 * they are shown nearest: the approach they fight at, or where they went.
 */
export interface SingledOut {
    towards?: Point
    unitIds: readonly string[]
}

export interface GroupSprite {
    group: PlacedGroup
    blocks: BlockSprite[]
    /** Its blocks lie closer than a block is thick, so each lies over part of the next. */
    closedUp: boolean
    flagFeetByPreference?: Point[]
    centre: Point
    radius: number
}

export interface HeldApproach {
    approach: number
    playerId: string
}

export function heldApproaches(sprites: readonly GroupSprite[]): HeldApproach[] {
    const holders = new Map<number, string>()
    for (const { group } of sprites) {
        if (group.position.approach !== undefined) {
            holders.set(group.position.approach, group.playerId)
        }
    }
    return [...holders].map(([approach, playerId]) => ({ approach, playerId }))
}

export type BoardPieces = Pick<HydratedNapoleonsTriumphGameState, 'units' | 'commander'>

// Deliberate: where a singled-out unit really stands among the others of its stack is the owner's
// to know. Anyone else sees those units at one end of the stack, whichever of it they are.
function withTheSingledOutForward(
    group: PlacedGroup,
    singledOut: readonly SingledOut[]
): PlacedGroup {
    const here = singledOut.filter(({ unitIds }) =>
        group.units.some((unit) => unitIds.includes(unit.id))
    )
    if (here.length === 0) {
        return group
    }
    const forward = here.flatMap(({ unitIds }) => unitIds)
    const place = (unit: ProjectedUnit) => {
        const at = forward.indexOf(unit.id)
        return at < 0 ? forward.length : at
    }
    return {
        ...group,
        singledOutTowards: here[0].towards,
        units: group.units.toSorted((a, b) => place(a) - place(b))
    }
}

export function pieceGroups(state: BoardPieces, options: LayoutOptions): PlacedGroup[] {
    const groups = new Map<string, PlacedGroup>()
    for (const unit of state.units) {
        const position = unit.position
        if (!position) {
            continue
        }
        const key = standingGroupKey(unit)
        const group = groups.get(key)
        if (group) {
            group.units.push(unit)
            continue
        }
        const commander = unit.commanderId ? state.commander(unit.commanderId) : undefined
        groups.set(key, { key, playerId: unit.playerId, position, commander, units: [unit] })
    }
    return [...groups.values()].map((group) =>
        group.playerId === options.readBy
            ? { ...group, units: inReadingOrder(group.units) }
            : withTheSingledOutForward(group, options.singledOut ?? [])
    )
}

export interface LayoutOptions {
    rotation: number
    looseLocales?: readonly number[]
    /** The player looking at the board, whose own stacks are put in reading order. */
    readBy?: string
    /** Units that stacks the viewer does not read show at one end, so their place in the stack tells nothing. */
    singledOut?: readonly SingledOut[]
    /** Approaches on offer as targets, whose target bars every piece stands clear of. */
    offeredApproaches?: readonly number[]
}

function isLoose(localeId: number, options: LayoutOptions): boolean {
    return options.looseLocales?.includes(localeId) === true
}

function rankSpacing(count: number, room: number, loose: boolean): number {
    if (count <= 1 || loose) {
        return FULL_RANK_SPACING
    }
    const fitted = (room - BLOCK_THICKNESS) / (count - 1)
    return Math.max(MIN_RANK_SPACING, Math.min(FULL_RANK_SPACING, fitted))
}

// A file with groups behind one another gives room to the gaps between them as well as to its ranks.
// Where its blocks lie over one another, each gap also takes the overlap back, so the fit allows for both.
function fileSpacing(ranks: number, gaps: number, room: number, loose: boolean): number {
    const open = rankSpacing(ranks, room - gaps * FILE_GROUP_GAP, loose)
    if (gaps === 0 || open >= BLOCK_THICKNESS) {
        return open
    }
    const closedUp =
        (room - BLOCK_THICKNESS - gaps * (BLOCK_THICKNESS + FILE_GROUP_GAP)) /
        Math.max(1, ranks - 1 - gaps)
    return Math.max(MIN_RANK_SPACING, Math.min(open, closedUp))
}

export function midpoint(points: readonly Point[]): Point {
    return {
        x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
        y: points.reduce((sum, point) => sum + point.y, 0) / points.length
    }
}

function flagFeetOnTopOfStack(blocks: BlockSprite[], rotation: number): Point[] {
    const { down } = screenAxes(rotation)
    const height = (point: Point) => -(point.x * down.x + point.y * down.y)
    const level = (a: Point, b: Point) => Math.abs(height(a) - height(b)) < LEVEL_TOLERANCE
    const topBlockCorners = blocks
        .map(blockCorners)
        .reduce((highest, corners) =>
            Math.max(...corners.map(height)) > Math.max(...highest.map(height)) ? corners : highest
        )
    const [top, shoulder] = topBlockCorners.toSorted((a, b) => height(b) - height(a))
    return level(top, shoulder) ? [midpoint([top, shoulder]), top, shoulder] : [top, shoulder]
}

function sprite(
    group: PlacedGroup,
    blocks: BlockSprite[],
    spacing: number,
    rotation: number
): GroupSprite {
    const xs = blocks.map((block) => block.centre.x)
    const ys = blocks.map((block) => block.centre.y)
    const centre = {
        x: (Math.min(...xs) + Math.max(...xs)) / 2,
        y: (Math.min(...ys) + Math.max(...ys)) / 2
    }
    const radius =
        Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 +
        BLOCK_LENGTH / 2
    const flagFeetByPreference = group.commander
        ? flagFeetOnTopOfStack(blocks, rotation)
        : undefined
    const closedUp = blocks.length > 1 && spacing < BLOCK_THICKNESS
    return { group, blocks, closedUp, flagFeetByPreference, centre, radius }
}

function angleFacingAcross(bar: ApproachGeometry): number {
    return (Math.atan2(-bar.inward.x, bar.inward.y) * 180) / Math.PI
}

interface FiledGroup {
    group: PlacedGroup
    file: number
    ranksAhead: number
    groupsAhead: number
}

function fileGroups(groups: PlacedGroup[], files: number): FiledGroup[] {
    const ranks = Array.from({ length: files }, () => 0)
    const filled = Array.from({ length: files }, () => 0)
    return groups.map((group) => {
        const file = ranks.indexOf(Math.min(...ranks))
        const filed = { group, file, ranksAhead: ranks[file], groupsAhead: filled[file] }
        ranks[file] += group.units.length
        filled[file] += 1
        return filed
    })
}

// Rule 4: a wide approach is as wide as two pieces, so two groups can front it side by side.
function filesAcross(bar: ApproachGeometry): number {
    return bar.length > BLOCK_LENGTH * 2 ? 2 : 1
}

/** How far along its bar, from the middle, the pieces fronting an approach reach. */
export function reachOfFiles(bar: ApproachGeometry): number {
    return filesAcross(bar) === 1 ? BLOCK_LENGTH / 2 : BLOCK_LENGTH + COLUMN_GAP / 2
}

/**
 * A file the viewer reads runs Guard to artillery from the top of the screen down where it stands
 * more upright than level on screen, and from inside its locale out to the bar where it lies level.
 */
function ranksFromTheBar(
    group: PlacedGroup,
    bar: ApproachGeometry,
    options: LayoutOptions
): ProjectedUnit[] {
    if (group.playerId !== options.readBy) {
        return group.units
    }
    const { right, down } = screenAxes(options.rotation)
    const intoTheLocale = {
        across: bar.inward.x * right.x + bar.inward.y * right.y,
        down: bar.inward.x * down.x + bar.inward.y * down.y
    }
    const upright = Math.abs(intoTheLocale.down) >= Math.abs(intoTheLocale.across)
    const barIsTheTop = upright && intoTheLocale.down > 0
    return barIsTheTop ? group.units : group.units.toReversed()
}

const roomInsideByApproach = new Map<number, number>()

function filesStayInside(bar: ApproachGeometry, outline: readonly Point[], inward: number) {
    const radians = (bar.angle * Math.PI) / 180
    const reach = reachOfFiles(bar)
    return [-reach, 0, reach].every((sideways) =>
        insidePolygon(
            {
                x: bar.centre.x + Math.cos(radians) * sideways + bar.inward.x * inward,
                y: bar.centre.y + Math.sin(radians) * sideways + bar.inward.y * inward
            },
            outline
        )
    )
}

// How deep the files fronting an approach can stand before a block of them would leave the locale.
function roomInsideLocale(approachId: number, locale: LocaleGeometry): number {
    const known = roomInsideByApproach.get(approachId)
    if (known !== undefined) {
        return known
    }
    const bar = APPROACH_GEOMETRY[approachId]
    let inward = NEAREST_TO_THE_BAR
    while (filesStayInside(bar, locale.outline, inward + INSIDE_STEP)) {
        inward += INSIDE_STEP
    }
    const room = inward - NEAREST_TO_THE_BAR - FAR_SIDE_CLEARANCE
    roomInsideByApproach.set(approachId, room)
    return room
}

// Deliberate: files stop at the locale's anchor, leaving its middle to whatever else stands there.
// With the locale to themselves they may take its whole depth before they close up, and are
// offered the depths between so they can stop short of a neighbouring stack.
function roomsToTry(approachId: number, locale: LocaleGeometry, aloneInLocale: boolean): number[] {
    const bar = APPROACH_GEOMETRY[approachId]
    const depth = Math.hypot(locale.anchor.x - bar.centre.x, locale.anchor.y - bar.centre.y)
    const toAnchor = Math.max(BLOCK_THICKNESS, depth - BAR_HALF_THICKNESS)
    const inside = aloneInLocale ? roomInsideLocale(approachId, locale) : toAnchor
    if (inside <= toAnchor) {
        return [toAnchor]
    }
    return Array.from(
        { length: ROOM_CHOICES },
        (_, choice) => inside - ((inside - toAnchor) * choice) / (ROOM_CHOICES - 1)
    )
}

function frontOfFiles(approachId: number, options: LayoutOptions): number {
    return options.offeredApproaches?.includes(approachId)
        ? TARGET_BAR_DEPTH + BAR_GAP
        : NEAREST_TO_THE_BAR
}

function layoutBlockers(
    groups: PlacedGroup[],
    approachId: number,
    options: LayoutOptions,
    firstFile: number,
    room: number
): GroupSprite[] {
    const bar = APPROACH_GEOMETRY[approachId]
    const along = {
        x: Math.cos((bar.angle * Math.PI) / 180),
        y: Math.sin((bar.angle * Math.PI) / 180)
    }
    const front = frontOfFiles(approachId, options)
    const files = filesAcross(bar)
    const filed = fileGroups(groups, files)
    const deepest = Math.max(
        ...filed.map(({ group, ranksAhead }) => ranksAhead + group.units.length)
    )
    const loose = isLoose(groups[0].position.locale, options)
    const gapsInAFile = Math.max(...filed.map(({ groupsAhead }) => groupsAhead))
    const spacing = fileSpacing(
        deepest,
        gapsInAFile,
        Math.max(BLOCK_THICKNESS, room - (front - NEAREST_TO_THE_BAR)),
        loose
    )
    // Deliberate: groups filed one behind another stand a clear gap apart even where their own
    // blocks lie over one another, so a detached unit behind a corps is not read as part of it.
    const betweenGroups = Math.max(0, BLOCK_THICKNESS - spacing) + FILE_GROUP_GAP
    const angle = angleFacingAcross(bar)
    const first = front + BLOCK_THICKNESS / 2
    const frontToRear = filed.map(({ group, file, ranksAhead, groupsAhead }) => {
        const sideways =
            files === 1 ? 0 : (((file + firstFile) % files) - 0.5) * (BLOCK_LENGTH + COLUMN_GAP)
        const fromTheBar = ranksFromTheBar(group, bar, options).map((unit, place) => {
            const inward = first + (ranksAhead + place) * spacing + groupsAhead * betweenGroups
            return {
                unit,
                angle,
                centre: {
                    x: bar.centre.x + along.x * sideways + bar.inward.x * inward,
                    y: bar.centre.y + along.y * sideways + bar.inward.y * inward
                }
            }
        })
        return sprite(group, fromTheBar.toReversed(), spacing, options.rotation)
    })
    return frontToRear.toReversed()
}

function choicesOfFile(approachId: number): number {
    return filesAcross(APPROACH_GEOMETRY[approachId])
}

function covering(blocks: readonly BlockFootprint[], placed: readonly BlockFootprint[]): number {
    return blocks.flatMap(blockSamples).filter(coveredBy(placed, NEIGHBOUR_CLEARANCE)).length
}

function clearestFiles(
    groups: PlacedGroup[],
    approachId: number,
    options: LayoutOptions,
    placed: readonly BlockFootprint[],
    aloneInLocale: boolean
): GroupSprite[] {
    const locale = LOCALE_GEOMETRY[groups[0].position.locale]
    const arrangements = roomsToTry(approachId, locale, aloneInLocale).flatMap((room) =>
        Array.from({ length: choicesOfFile(approachId) }, (_, firstFile) =>
            layoutBlockers(groups, approachId, options, firstFile, room)
        )
    )
    const overlap = (sprites: GroupSprite[]) =>
        covering(
            sprites.flatMap((sprite) => sprite.blocks),
            placed
        )
    return arrangements.reduce((clearest, arrangement) =>
        overlap(arrangement) < overlap(clearest) ? arrangement : clearest
    )
}

interface PlacedBlocks {
    group: PlacedGroup
    blocks: BlockSprite[]
    spacing: number
}

interface ReserveArrangement {
    reserve: PlacedBlocks[]
    columns: number
}

function isBelow(place: Point, locale: LocaleGeometry, down: Point): boolean {
    return (place.x - locale.anchor.x) * down.x + (place.y - locale.anchor.y) * down.y > 0
}

/** The board angle, in degrees, of the screen's left-to-right direction in the view turned by rotation. */
function screenRightAngle(rotation: number): number {
    const { right } = screenAxes(rotation)
    return (Math.atan2(right.y, right.x) * 180) / Math.PI
}

function arrangeReserve(
    groups: PlacedGroup[],
    options: LayoutOptions,
    columns: number,
    squeeze = 1
): ReserveArrangement {
    const locale = LOCALE_GEOMETRY[groups[0].position.locale]
    const { right, down } = screenAxes(options.rotation)
    const angle = uprightAngle(screenRightAngle(options.rotation), options.rotation)
    const loose = isLoose(groups[0].position.locale, options)
    const room = Math.max(BLOCK_THICKNESS * 2, locale.clearance * 2.2 * squeeze)
    const rows = Math.ceil(groups.length / columns)
    const tallest = Math.max(...groups.map((group) => group.units.length))
    const spacing = rankSpacing(tallest * rows, room, loose)
    const rowHeight = BLOCK_THICKNESS + (tallest - 1) * spacing + RESERVE_ROW_GAP * 2
    const reserve = groups.map((group, index) => {
        const column = index % columns
        const row = Math.floor(index / columns)
        const inRow = Math.min(columns, groups.length - row * columns)
        const across = (column - (inRow - 1) / 2) * (BLOCK_LENGTH + COLUMN_GAP)
        const top =
            -(rows * rowHeight) / 2 +
            row * rowHeight +
            RESERVE_ROW_GAP +
            BLOCK_THICKNESS / 2 +
            ((tallest - group.units.length) * spacing) / 2
        const singledOutAtTheBottom =
            group.singledOutTowards !== undefined && isBelow(group.singledOutTowards, locale, down)
        const fromTheTop = singledOutAtTheBottom ? group.units.toReversed() : group.units
        const topToBottom = fromTheTop.map((unit, rank) => {
            const along = top + rank * spacing
            return {
                unit,
                angle,
                centre: {
                    x: locale.anchor.x + right.x * across + down.x * along,
                    y: locale.anchor.y + right.y * across + down.y * along
                }
            }
        })
        return { group, blocks: topToBottom.toReversed(), spacing }
    })
    return { reserve, columns }
}

function moved(point: Point, shift: Point): Point {
    return { x: point.x + shift.x, y: point.y + shift.y }
}

interface ReserveStand {
    columns: number
    shift: Point
}

interface ReserveSpot extends ReserveArrangement, ReserveStand {
    strandedBlocks: number
}

interface CandidateSpot extends ReserveSpot {
    drift: number
    costUpTo: (limit: number) => number | undefined
}

interface ReserveSpots {
    stay: CandidateSpot
    stayIsClear: boolean
    spotAt: (shift: Point) => CandidateSpot
    all: () => CandidateSpot[]
}

// Deliberate: only a bar lying near level with a reserve's blocks makes it look like a corps
// fronting that approach; one standing across them never does.
const LEVEL_BAR_DEGREES = 20

// Impassable borders are printed with no approach bar, so they have no APPROACH_GEOMETRY.
function levelBarsOf(localeId: number, blockAngle: number): OrientedBox[] {
    return AUSTERLITZ.passableApproachesOf(localeId).flatMap((approach) => {
        const turn = Math.abs(APPROACH_GEOMETRY[approach.id].angle - blockAngle) % 180
        return Math.min(turn, 180 - turn) <= LEVEL_BAR_DEGREES
            ? [approachBarBox(approach.id, BAR_HALF_THICKNESS)]
            : []
    })
}

function nearAnyBar(bars: readonly OrientedBox[]): (point: Point) => boolean {
    const near = bars.map((bar) => nearBox(bar, RESERVE_BAR_CLEARANCE))
    return (point) => near.some((onBar) => onBar(point))
}

function crowdsABar(spot: ReserveSpot, bars: readonly OrientedBox[]): boolean {
    const onBar = nearAnyBar(bars)
    return spot.reserve.some(({ blocks }) =>
        blocks.some((block) =>
            blockSamples(block).some((sample) => onBar(moved(sample, spot.shift)))
        )
    )
}

function spotsFor(
    { reserve, columns }: ReserveArrangement,
    locale: LocaleGeometry,
    placed: readonly BlockFootprint[],
    standingShift: Point,
    bars: readonly OrientedBox[] = []
): ReserveSpots {
    const samples = reserve.flatMap(({ blocks }) => blocks.flatMap(blockSamples))
    const centres = reserve.flatMap(({ blocks }) => blocks.map((block) => block.centre))
    const reach = Math.max(
        ...[...locale.outline, ...samples].map((point) =>
            Math.hypot(point.x - locale.anchor.x, point.y - locale.anchor.y)
        )
    )
    const near = placed.filter(
        (block) =>
            Math.hypot(block.centre.x - locale.anchor.x, block.centre.y - locale.anchor.y) <
            reach * 2 + BLOCK_LENGTH
    )
    const onPiece = coveredBy(near, RESERVE_CLEARANCE)
    const onBar = nearAnyBar(bars)
    const spotAt = (shift: Point): CandidateSpot => {
        const drift = Math.hypot(shift.x - standingShift.x, shift.y - standingShift.y) * DRIFT_COST
        return {
            reserve,
            columns,
            shift,
            strandedBlocks: centres.filter(
                (centre) => !insidePolygon(moved(centre, shift), locale.outline)
            ).length,
            drift,
            // Deliberate: the counts only grow sample by sample, so costing stops as soon as the
            // spot is dearer than the limit.
            costUpTo: (limit) => {
                let covered = 0
                let crowding = 0
                let stray = 0
                let cost = drift
                for (const sample of samples) {
                    const point = moved(sample, shift)
                    const covering = onPiece(point)
                    covered += covering ? 1 : 0
                    crowding += !covering && onBar(point) ? 1 : 0
                    stray += insidePolygon(point, locale.outline) ? 0 : 1
                    cost =
                        covered * OVERLAP_COST +
                        crowding * BAR_CROWDING_COST +
                        stray * STRAY_COST +
                        drift
                    if (cost > limit) {
                        return undefined
                    }
                }
                return cost
            }
        }
    }
    const stay = spotAt(standingShift)
    let searched: CandidateSpot[] | undefined
    const all = () => {
        searched ??= [stay, ...[AT_THE_ANCHOR, ...shiftsInside(locale)].map(spotAt)]
        return searched
    }
    return {
        stay,
        stayIsClear: samples.every((sample) => {
            const point = moved(sample, standingShift)
            return !onPiece(point) && !onBar(point)
        }),
        spotAt,
        all
    }
}

function shiftsInside(locale: LocaleGeometry): Point[] {
    const xs = locale.outline.map((corner) => corner.x)
    const ys = locale.outline.map((corner) => corner.y)
    const shifts: Point[] = []
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += SETTLE_STEP) {
        for (let y = Math.min(...ys); y <= Math.max(...ys); y += SETTLE_STEP) {
            if (insidePolygon({ x, y }, locale.outline)) {
                shifts.push({ x: x - locale.anchor.x, y: y - locale.anchor.y })
            }
        }
    }
    return shifts
}

// Deliberate: spots are costed nearest first, so a cheap one is found early and most others are
// given up after a few samples. A tie goes to the spot listed first, as costing every spot in
// turn would choose. A spot already chosen wins ties against them all, so it is kept unless another is cheaper.
function cheapestSpot(spots: readonly CandidateSpot[], chosen?: CandidateSpot): CandidateSpot {
    const nearestFirst = spots
        .map((spot, listed) => ({ spot, listed }))
        .toSorted((a, b) => a.spot.drift - b.spot.drift || a.listed - b.listed)
    let best: { spot: CandidateSpot; listed: number; cost: number } | undefined = chosen && {
        spot: chosen,
        listed: -1,
        cost: chosen.costUpTo(Infinity) ?? Infinity
    }
    for (const { spot, listed } of nearestFirst) {
        const cost = spot.costUpTo(best?.cost ?? Infinity)
        if (
            cost !== undefined &&
            (best === undefined || cost < best.cost || listed < best.listed)
        ) {
            best = { spot, listed, cost }
        }
    }
    assertExists(best, 'A reserve always has the place it stands to choose from')
    return best.spot
}

function cheapestKeepingInside(spots: readonly CandidateSpot[]): ReserveSpot {
    const fewestStranded = Math.min(...spots.map((spot) => spot.strandedBlocks))
    return cheapestSpot(spots.filter((spot) => spot.strandedBlocks === fewestStranded))
}

function columnsToTry(groupCount: number, locale: LocaleGeometry): number[] {
    const fitted = Math.max(
        1,
        Math.min(groupCount, Math.floor((locale.clearance * 2.6) / (BLOCK_LENGTH + COLUMN_GAP)))
    )
    return Array.from({ length: groupCount - fitted + 1 }, (_, added) => fitted + added)
}

// A reserve that would crowd an approach bar lying level with it may close up this much further to keep clear.
const BAR_SQUEEZE = 0.8

function clearOfLevelBars(
    clearest: CandidateSpot,
    groups: PlacedGroup[],
    options: LayoutOptions,
    placed: readonly BlockFootprint[]
): ReserveSpot {
    const localeId = groups[0].position.locale
    const bars = levelBarsOf(localeId, screenRightAngle(options.rotation))
    if (!crowdsABar(clearest, bars)) {
        return clearest
    }
    const besideBars = (squeeze: number) =>
        spotsFor(
            arrangeReserve(groups, options, clearest.columns, squeeze),
            LOCALE_GEOMETRY[localeId],
            placed,
            AT_THE_ANCHOR,
            bars
        )
    const asLaidOut = besideBars(1)
    const closedUp = besideBars(BAR_SQUEEZE)
    const inside = [...asLaidOut.all(), ...closedUp.all()].filter(
        (spot) => spot.strandedBlocks === 0
    )
    return cheapestSpot(inside, asLaidOut.spotAt(clearest.shift))
}

// Deliberate: a block whose middle leaves its locale is read as standing in the next one, so a
// reserve whose clearest spot would put one there keeps every middle inside instead, overlapping
// other pieces if it must, and may stand in more columns than its locale's clearance gives it.
// A reserve spread out to be read moves as little as it can from where it stood closed up, and may
// lie over an approach bar it was clear of there.
function settleReserve(
    groups: PlacedGroup[],
    options: LayoutOptions,
    placed: readonly BlockFootprint[],
    closedUp?: ReserveStand
): ReserveSpot {
    const locale = LOCALE_GEOMETRY[groups[0].position.locale]
    const spotsIn = (columns: number) =>
        spotsFor(
            arrangeReserve(groups, options, columns),
            locale,
            placed,
            closedUp?.shift ?? AT_THE_ANCHOR
        )
    const columnChoices = columnsToTry(groups.length, locale)
    const firstColumns = closedUp?.columns ?? columnChoices[0]
    const otherColumns = columnChoices.filter((columns) => columns !== firstColumns)
    const first = spotsIn(firstColumns)
    const clearest = first.stayIsClear ? first.stay : cheapestSpot(first.all())
    if (clearest.strandedBlocks > 0) {
        return cheapestKeepingInside(
            [first, ...otherColumns.map(spotsIn)].flatMap((spots) => spots.all())
        )
    }
    return closedUp ? clearest : clearOfLevelBars(clearest, groups, options, placed)
}

// Block-sized stand-ins laid end to end along a target bar, so the pieces placed after them keep off it.
function targetBarStandIns(approachId: number): BlockFootprint[] {
    const box = targetBarBox(approachId)
    const angle = (Math.atan2(box.along.y, box.along.x) * 180) / Math.PI
    const count = Math.ceil((box.halfLength * 2) / BLOCK_LENGTH)
    const reach = Math.max(0, box.halfLength - BLOCK_LENGTH / 2)
    return Array.from({ length: count }, (_, index) => {
        const ahead = count === 1 ? 0 : -reach + (reach * 2 * index) / (count - 1)
        return {
            angle,
            centre: {
                x: box.centre.x + box.along.x * ahead,
                y: box.centre.y + box.along.y * ahead
            }
        }
    })
}

function sortGroups(groups: PlacedGroup[]): PlacedGroup[] {
    return groups.toSorted((a, b) => byCommander(a.commander?.id, b.commander?.id))
}

export function layoutPieces(
    state: BoardPieces,
    options: LayoutOptions = { rotation: 0 }
): GroupSprite[] {
    return layoutGroups(pieceGroups(state, options), options)
}

export function layoutGroups(groups: PlacedGroup[], options: LayoutOptions): GroupSprite[] {
    const closedUp = layOut(groups, { ...options, looseLocales: [] })
    return options.looseLocales?.length
        ? layOut(groups, options, closedUp.reserveStands).sprites
        : closedUp.sprites
}

interface LaidOut {
    sprites: GroupSprite[]
    reserveStands: ReadonlyMap<number, ReserveStand>
}

function layOut(
    groups: PlacedGroup[],
    options: LayoutOptions,
    closedUpStands?: ReadonlyMap<number, ReserveStand>
): LaidOut {
    const reserveStands = new Map<number, ReserveStand>()
    const byPosition: PlacedGroup[][] = []
    for (const group of groups) {
        const peers = byPosition.find((entry) => samePosition(entry[0].position, group.position))
        if (peers) {
            peers.push(group)
        } else {
            byPosition.push([group])
        }
    }
    const placed: BlockFootprint[] = (options.offeredApproaches ?? []).flatMap(targetBarStandIns)
    const blocking = byPosition
        .flatMap((groups) => {
            const { approach } = groups[0].position
            return approach === undefined ? [] : [{ groups: sortGroups(groups), approach }]
        })
        .toSorted((a, b) => choicesOfFile(a.approach) - choicesOfFile(b.approach))
        .flatMap(({ groups, approach }) => {
            const { locale } = groups[0].position
            const standingInLocale = byPosition.filter(
                (entry) => entry[0].position.locale === locale
            )
            const sprites = clearestFiles(
                groups,
                approach,
                options,
                placed,
                standingInLocale.length === 1
            )
            placed.push(...sprites.flatMap((sprite) => sprite.blocks))
            return sprites
        })
    const inReserve = byPosition
        .filter((groups) => groups[0].position.approach === undefined)
        .flatMap((groups) => {
            const { locale } = groups[0].position
            const { reserve, columns, shift } = settleReserve(
                sortGroups(groups),
                options,
                placed,
                isLoose(locale, options) ? closedUpStands?.get(locale) : undefined
            )
            reserveStands.set(locale, { columns, shift })
            const settled = reserve.map(({ group, blocks, spacing }) =>
                sprite(
                    group,
                    blocks.map((block) => ({ ...block, centre: moved(block.centre, shift) })),
                    spacing,
                    options.rotation
                )
            )
            placed.push(...settled.flatMap((sprite) => sprite.blocks))
            return settled
        })
    return { sprites: [...blocking, ...inReserve], reserveStands }
}
