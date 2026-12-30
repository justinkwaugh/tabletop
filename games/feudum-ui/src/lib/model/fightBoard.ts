import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import { Spaces, sum, type HydratedFeudumGameState, type SpaceId } from '@tabletop/feudum'
import {
    ImmunitySealSize,
    MapArea,
    sealCentre,
    SpaceRingFrame,
    spaceGeometry,
    TableArea
} from '$lib/utils/boardGeometry.js'
import { isPickable } from './boardChrome.js'
import type { FrameExtra } from './pickFrame.js'
import {
    fightersOf,
    isPiece,
    NoBoardOffer,
    strongestChip,
    type BoardChip,
    type BoardOffer,
    type BoardTarget,
    type BoardTargetOffer
} from './boardOffer.js'
import { chipBox, crossBox, crossPressBox, declineAt, DeclinePress } from './chipPairs.js'
import { pressReach, type PressReach } from './chipPress.js'
import {
    ChipHeight,
    crossRoomOf,
    PlainSizes,
    PressPixels,
    sizeOf,
    sized,
    tabSizeOf,
    type ChipSize
} from './chipSize.js'
import { standingTabs } from './fightTabs.js'
import type { FightEntry, FightTally } from './fightTally.js'
import { HeldScale } from './heldMap.js'
import { meets, squareAround } from './boxes.js'
import { ownChipAt, ownChipBoxes, ownChipRing, spaceChipBoxes } from './ownChips.js'
import { unionOfBoxes, type PackedRoom } from './packedChips.js'
import { pilferRings } from './pilferChips.js'
import { chipLayout } from './chipLayout.js'
import { PieceFrame, shownOn } from './shownPieces.js'
import { packedOffer, standingBoxes, standingRings } from './spaceChips.js'
import { tabsRoundFight, tabsTowardsTally } from './tabsByTally.js'

/** R-4.8.2 */
export interface FightSend {
    readonly broken: boolean
    readonly label: string
    /** R-4.4-H1 Absent while a tile is still to pick. */
    readonly press?: () => void
}

/** R-4.8.2 */
export interface CommitChip {
    readonly chip: BoardChip
    readonly spent: boolean
    /** R-4.4-H1 */
    readonly taken?: boolean
    readonly press?: () => void
}

/** R-4.8.2 */
export interface CommitRow {
    readonly key: string
    readonly chips: readonly CommitChip[]
    readonly cross: { readonly label: string; readonly press: () => void }
}

/** With board units for one of the tally's own. */
export interface TallyCorner extends Point {
    readonly scale: number
}

/** R-4.8.2 */
export interface BoardFight {
    readonly tally: FightTally
    readonly send?: FightSend
    readonly rows: readonly CommitRow[]
    readonly offered?: readonly CommitRow[]
    readonly snugAt?: TallyCorner
    readonly size?: ChipSize
}

/** R-3.13.2 */
export interface BoardStarveSend {
    readonly target: BoardTarget
    readonly chip: BoardChip
    readonly press: () => void
}

/**
 * R-3.14.1, R-3.14.2, R-3.14-H1 The cross stands where it would with the chip, so nothing placed
 * tells whether the seat holds Defend.
 */
export interface BoardAnswer {
    readonly kind: 'attack' | 'starve'
    readonly target: BoardTarget
    readonly holds: boolean
    readonly chip: BoardChip
    readonly press?: () => void
    readonly cross: { readonly label: string; readonly press: () => void }
}

export interface AnswerPlace {
    readonly chip: Point
    readonly cross: Point
    readonly mirrored: boolean
}

/** In its own units. */
export const Tally = {
    pad: 8,
    column: 76,
    between: 36,
    row: 34,
    piece: 28,
    total: 46,
    foot: 6,
    corner: 14,
    rim: 3,
    disc: 36,
    shield: 40,
    /** The send, its middle a little under the panel's foot. */
    tab: { width: 62, height: 36, drop: 2 }
} as const

/**
 * In px for each of its units: 1.3 times what an upright phone's table at rest gives a board unit,
 * so its numbers are 14 px tall.
 */
const PhoneTallyPixels = 1.3 * HeldScale

const Clearance = 8
/** From its centre. */
const SpaceHalf = { left: 104, right: 104, up: 122, down: 92 } as const
const RingRoom = 2 * Clearance
/** In chip units. */
const ChipGapInRow = 10
/** In board units. */
const RowGap = 6
const EdgeRoom = 6
const Air = 4

export interface PlacedChip {
    readonly at: Point
    readonly chip: CommitChip
}

export interface PlacedRow {
    readonly row: CommitRow
    readonly chips: readonly PlacedChip[]
    readonly cross: Point
}

/** R-4.8.2 */
export interface PlacedSend {
    readonly at: Point
    readonly press: BoundingBox
}

export interface FightPlace {
    readonly card: BoundingBox
    /** Board units for one of the tally's own. */
    readonly scale: number
    readonly send?: PlacedSend
    readonly rows: readonly PlacedRow[]
    /** R-4.8.2 Added or not, so nothing added changes it. */
    readonly room?: Pick<FightPlace, 'card' | 'send' | 'rows'>
    /** R-3.14.1 */
    readonly answer?: AnswerPlace
    readonly snug?: { readonly window?: BoundingBox }
}

export const TallyWidth = Tally.pad * 2 + Tally.column * 2 + Tally.between

export function tallyRows({ attack, defence }: Pick<FightTally, 'attack' | 'defence'>): number {
    return Math.max(1, attack.length, defence.length)
}

/** In its own units. */
export function tallyHeight(rows: number): number {
    return Tally.pad * 2 + rows * Tally.row + Tally.total + Tally.foot
}

const isAdded = ({ art }: FightEntry) =>
    art.kind === 'saltpeter' || art.kind === 'weapon' || art.kind === 'defend'

function openingRows({ attack, defence }: FightTally): number {
    return tallyRows({
        attack: attack.filter((entry) => !isAdded(entry)),
        defence: defence.filter((entry) => !isAdded(entry))
    })
}

function fullRows({ tally, rows, offered = rows }: BoardFight): number {
    const pieces = tally.attack.filter((entry) => !isAdded(entry)).length
    return Math.max(tallyRows(tally), pieces + offered.length)
}

function tallyScaleOf({ across, press }: ChipSize): number {
    return across === undefined ? 1 : (PhoneTallyPixels * 2 * press) / PressPixels
}

function tallyBoxes(card: BoundingBox, scale: number): BoundingBox[] {
    const { width, height, drop } = Tally.tab
    return [
        card,
        {
            x: card.x + (card.width - width * scale) / 2,
            y: card.y + card.height + (drop - height / 2) * scale,
            width: width * scale,
            height: height * scale
        }
    ]
}

/** In the tally's units. */
const TabHang = Tally.tab.drop + Tally.tab.height / 2

function intoMap(box: BoundingBox): BoundingBox {
    const x = Math.max(
        MapArea.x + EdgeRoom,
        Math.min(box.x, MapArea.x + MapArea.width - EdgeRoom - box.width)
    )
    const y = Math.max(
        MapArea.y + EdgeRoom,
        Math.min(box.y, MapArea.y + MapArea.height - EdgeRoom - box.height)
    )
    return { ...box, x, y }
}

export function targetBox(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    target: BoardTarget
): BoundingBox | undefined {
    const [kind = '', id = ''] = target.split(':')
    const square = (at: Point, size: number) => ({
        x: at.x - size / 2,
        y: at.y - size / 2,
        width: size,
        height: size
    })
    const ring = ownChipRing(offer, target)
    if (ring) {
        return square(ring.at, ring.height)
    }
    if (kind === 'space' || kind === 'feudum') {
        const space = Spaces.find((row) => row.id === id)
        return space && square(spaceGeometry(space.id).centre, SpaceRingFrame)
    }
    if (kind === 'pilfer') {
        const space = Spaces.find((row) => row.id === id)
        return space && pilferRings(state, offer, space.id).get(target)
    }
    if (kind !== 'pawn' && kind !== 'monster') {
        return undefined
    }
    for (const { id: spaceId } of Spaces) {
        const { shown } = shownOn(state, offer, spaceId)
        const slot = shown.findIndex((piece) =>
            piece.kind === 'pawn'
                ? `pawn:${piece.playerId}:${piece.n}` === target
                : `monster:${piece.monster}` === target
        )
        if (slot >= 0) {
            return square(spaceGeometry(spaceId).pieceSlots[slot], PieceFrame)
        }
    }
    return undefined
}

export function litBoxes(state: HydratedFeudumGameState, offer: BoardOffer): BoundingBox[] {
    const targets = [...offer.targets]
        .filter(([, { role, grown }]) => isPickable(role) && !grown)
        .map(([target]) => target)
    const pieces = targets.flatMap((target) => {
        const box = targetBox(state, offer, target)
        return box ? [box] : []
    })
    const chips = spaceChipBoxes(state, offer)
    const own = targets.flatMap((target) => ownChipBoxes(offer, target))
    return [...pieces, ...chips, ...own]
}

function pieceBoxes(state: HydratedFeudumGameState, offer: BoardOffer): BoundingBox[] {
    return Spaces.flatMap(({ id }) => {
        const { pieceSlots } = spaceGeometry(id)
        return shownOn(state, offer, id).shown.map((_piece, slot) => {
            const at = pieceSlots[slot]
            return {
                x: at.x - PieceFrame / 2,
                y: at.y - PieceFrame / 2,
                width: PieceFrame,
                height: PieceFrame
            }
        })
    })
}

export function answerBoxes(answer: BoardAnswer, { chip, cross }: AnswerPlace): BoundingBox[] {
    return [chipBox(answer.chip, chip), crossBox(sizeOf(answer.chip), cross)]
}

function answerCrossEdge({ chip }: BoardAnswer, { cross, mirrored }: AnswerPlace): BoundingBox {
    const { x, width } = crossPressBox(sizeOf(chip), cross, mirrored ? -1 : 1)
    return { x: mirrored ? x : x + width, y: cross.y, width: 0, height: 0 }
}

/** R-4.8.2 */
function fightRings(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    { spaceId, target, attackerId }: FightTally
): BoundingBox[] {
    return [target, ...fightersOf(state, attackerId, spaceId)].flatMap(
        (one) => targetBox(state, offer, one) ?? []
    )
}

interface RowsBeside {
    readonly left: number
    readonly right: number
    readonly y: number
}

function besideRings(rings: readonly BoundingBox[], size: ChipSize): RowsBeside {
    const foot = Math.min(...rings.map(({ y, height }) => y + height))
    return {
        left: Math.min(...rings.map(({ x }) => x)) - RingRoom,
        right: Math.max(...rings.map(({ x, width }) => x + width)) + RingRoom,
        y: foot + Air + (ChipHeight * size.unit) / 2
    }
}

export function rowSize(row: CommitRow | undefined): ChipSize {
    const [first] = row?.chips ?? []
    return first ? sizeOf(first.chip) : PlainSizes.pressed
}

const chipWidth = ({ chip }: CommitRow['chips'][number]) => chipLayout(chip).width

function rowWidth(row: CommitRow): number {
    const size = rowSize(row)
    return (
        sum(row.chips.map(chipWidth)) +
        ChipGapInRow * size.unit * Math.max(0, row.chips.length - 1) +
        crossRoomOf(size)
    )
}

/** R-4.8.2 */
function placeRows(
    rows: readonly CommitRow[],
    from: RowsBeside,
    spaceId: SpaceId,
    phone: boolean,
    keepOff: readonly BoundingBox[],
    rings: readonly BoundingBox[],
    piecesFoot?: number
): PlacedRow[] {
    const centre = spaceGeometry(spaceId).centre
    const size = rowSize(rows[0])
    const widest = Math.max(0, ...rows.map(rowWidth))
    const chipHalf = (ChipHeight * size.unit) / 2
    const step = 2 * size.press + RowGap * size.unit
    const tall = (rows.length - 1) * step + 2 * chipHalf
    const intoAcross = (x: number, width: number) =>
        Math.max(MapArea.x + EdgeRoom, Math.min(x, MapArea.x + MapArea.width - EdgeRoom - width))
    const intoDown = (top: number) =>
        Math.min(top, MapArea.y + MapArea.height - EdgeRoom - size.press - (rows.length - 1) * step)
    const block = (x: number, top: number): BoundingBox => ({
        x: intoAcross(x, widest),
        y: intoDown(top) - chipHalf,
        width: widest,
        height: tall
    })
    const covered = [...keepOff, ...rings]
    const isClear = (box: BoundingBox) => !covered.some((other) => meets(box, other))
    const deskLeft = from.left - widest
    const deskRight = from.right
    const leftFits = deskLeft >= MapArea.x + EdgeRoom && isClear(block(deskLeft, from.y))
    const rightFits =
        deskRight + widest <= MapArea.x + MapArea.width - EdgeRoom &&
        isClear(block(deskRight, from.y))
    const below = phone || !(leftFits || rightFits)
    // Held sideways a tally at the left leaves the rows the room under the fight's own pieces.
    const tallyRight = Math.max(...keepOff.map(({ x, width }) => x + width))
    const underFight =
        size.low && piecesFoot !== undefined && tallyRight < centre.x
            ? {
                  x: tallyRight + Clearance,
                  top: piecesFoot + Air + chipHalf
              }
            : undefined
    // Under the fight the rows keep to its width and the tally's, so a view holds them all closer.
    const least = Math.min(centre.x - SpaceHalf.left, ...keepOff.map(({ x }) => x))
    const most = Math.max(centre.x + SpaceHalf.right, ...keepOff.map(({ x, width }) => x + width))
    const across =
        most - least > widest
            ? Math.max(least, Math.min(centre.x - widest / 2, most - widest))
            : (least + most - widest) / 2
    // Beside the tally the rows line up on the fight's side, so a short one may stand level with
    // it.
    const onLeft = keepOff.length > 0 && keepOff.every(({ x }) => x > centre.x)
    const onRight = keepOff.length > 0 && keepOff.every(({ x, width }) => x + width < centre.x)
    const spare = onLeft ? 0 : onRight ? 1 : 0.5
    const lined = (width: number) => across + (widest - width) * spare
    const under = centre.y + SpaceHalf.down + Clearance + chipHalf
    const past = Math.max(...keepOff.map(({ y, height }) => y + height)) + Clearance + chipHalf
    const tops = [
        under,
        ...rows.map((_, index) => past - (rows.length - 1 - index) * step).filter((y) => y > under),
        centre.y - SpaceHalf.up - Clearance + chipHalf - tall
    ]
    const [clearest = under] = tops
        .filter((each) => intoDown(each) - chipHalf >= MapArea.y + EdgeRoom)
        .map((each) => {
            const boxes = rows.map((row, index) => {
                const width = rowWidth(row)
                const y = intoDown(each) + index * step - chipHalf
                return { x: intoAcross(lined(width), width), y, width, height: 2 * chipHalf }
            })
            const covers = covered.filter((other) => boxes.some((box) => meets(box, other)))
            return { each, covers: covers.length }
        })
        .toSorted((a, b) => a.covers - b.covers)
        .map(({ each }) => each)
    const top = underFight ? underFight.top : below ? clearest : from.y
    return rows.map((row, index) => {
        const width = rowWidth(row)
        const wanted = underFight
            ? underFight.x
            : below
              ? lined(width)
              : leftFits && !(size.low && rightFits)
                ? deskLeft + (widest - width)
                : deskRight
        return rowFrom(row, { x: intoAcross(wanted, width), y: intoDown(top) + index * step })
    })
}

function rowFrom(row: CommitRow, { x: left, y }: Point): PlacedRow {
    const size = rowSize(row)
    let x = left
    const chips = row.chips.map((chip) => {
        const { width } = chipLayout(chip.chip)
        const at = { x: x + width / 2, y }
        x += width + ChipGapInRow * size.unit
        return { at, chip }
    })
    const last = chips.at(-1)
    const cross = last
        ? { x: last.at.x + declineAt(last.chip.chip), y }
        : { x: left + crossRoomOf(size) / 2, y }
    return { row, chips, cross }
}

interface AnswerRoom {
    readonly asked: BoundingBox
    readonly rings: readonly BoundingBox[]
    readonly piecesFoot: number
    readonly keepOff: readonly BoundingBox[]
}

/** R-3.14.1 */
function placeAnswer(
    row: CommitRow,
    { asked, rings, piecesFoot, keepOff }: AnswerRoom,
    spaceId: SpaceId,
    phone: boolean
): PlacedRow {
    const size = rowSize(row)
    const askedFoot = asked.y + asked.height
    if (phone || size.low) {
        const width = rowWidth(row)
        const height = ChipHeight * size.unit
        const y = Math.max(piecesFoot, askedFoot) + Clearance + size.press
        const underAsked = asked.x + (asked.width - sum(row.chips.map(chipWidth))) / 2
        const onMap = y + size.press <= MapArea.y + MapArea.height - EdgeRoom
        const [nearest] = [
            underAsked,
            ...keepOff.flatMap((box) => [box.x + box.width + RingRoom, box.x - RingRoom - width])
        ]
            .map((x) => intoMap({ x, y: y - height / 2, width, height }))
            .filter((place) => onMap && !keepOff.some((other) => meets(place, other)))
            .toSorted((a, b) => Math.abs(a.x - underAsked) - Math.abs(b.x - underAsked))
        if (nearest) {
            return rowFrom(row, { x: nearest.x, y })
        }
    }
    const around = rings.length > 0 ? rings : [asked]
    const beside = { ...besideRings(around, size), y: askedFoot + Clearance + size.press }
    const [placed] = placeRows([row], beside, spaceId, phone, keepOff, around)
    return placed
}

export function rowBoxes(rows: readonly PlacedRow[]): BoundingBox[] {
    return rows.flatMap(({ row, chips, cross }) => [
        ...chips.map(({ at, chip }) => chipBox(chip.chip, at)),
        crossBox(rowSize(row), cross)
    ])
}

export interface RowPresses {
    readonly chips: readonly PressReach[]
    readonly cross: PressReach & { readonly right: number }
}

export function rowPresses(
    { rows, card, scale }: Pick<FightPlace, 'rows' | 'card' | 'scale'>,
    others: readonly BoundingBox[]
): readonly RowPresses[] {
    const placed = rows.map(({ row, chips, cross }) => {
        const size = rowSize(row)
        const { before, after } = DeclinePress
        const finger = Math.max(after * size.unit, 2 * size.press - before * size.unit)
        const isLevel = card.y < cross.y + size.press && cross.y - size.press < card.y + card.height
        const toCard = card.x - (Tally.rim / 2) * scale - cross.x
        const right = isLevel && toCard > 0 ? Math.min(finger, toCard) : finger
        const face = crossBox(size, cross)
        const x = cross.x - before * size.unit
        return {
            size,
            right,
            chips: chips.map(({ at, chip }) => chipBox(chip.chip, at)),
            cross: { ...face, x, width: cross.x + right - x }
        }
    })
    const all = [...others, ...placed.flatMap(({ chips, cross }) => [...chips, cross])]
    return placed.map(({ size, right, chips, cross }) => ({
        chips: chips.map((box) => pressReach(box, size.press, all)),
        cross: { ...pressReach(cross, size.press, all), right }
    }))
}

type Side = 'right' | 'left' | 'above' | 'below'

const DeskSides: readonly Side[] = ['right', 'left', 'above', 'below']
const LowSides: readonly Side[] = ['left', 'right', 'above', 'below']
const PhoneSides: readonly Side[] = ['above', 'below', 'right', 'left']
/** No other target's tab is as wide as the view there, so the tally may stand beside a lone one. */
const PhoneLoneSides: readonly Side[] = ['above', 'right', 'left', 'below']
const PhoneFeudumSides: readonly Side[] = ['below', 'above', 'right', 'left']

function sideBox(side: Side, centre: Point, size: RectangleDimensions): BoundingBox {
    const { width, height } = size
    switch (side) {
        case 'right': {
            return {
                x: centre.x + SpaceHalf.right + Clearance,
                y: centre.y - height / 2,
                width,
                height
            }
        }
        case 'left': {
            return {
                x: centre.x - SpaceHalf.left - Clearance - width,
                y: centre.y - height / 2,
                width,
                height
            }
        }
        case 'above': {
            return {
                x: centre.x - width / 2,
                y: centre.y - SpaceHalf.up - Clearance - height,
                width,
                height
            }
        }
        case 'below': {
            return {
                x: centre.x - width / 2,
                y: centre.y + SpaceHalf.down + Clearance,
                width,
                height
            }
        }
    }
}

function chipsLow({ targets }: BoardOffer): boolean {
    return [...targets.values()].some(({ chip }) => chip !== undefined && sizeOf(chip).low === true)
}

function pastChips(
    sides: readonly BoundingBox[],
    centre: Point,
    chips: readonly BoundingBox[]
): BoundingBox[] {
    return sides.flatMap((box) => {
        const under = chips.filter((chip) => meets(box, chip))
        if (under.length === 0 || (box.x < centre.x && box.x + box.width > centre.x)) {
            return []
        }
        const x =
            box.x > centre.x
                ? Math.max(...under.map((chip) => chip.x + chip.width)) + Clearance
                : Math.min(...under.map((chip) => chip.x)) - Clearance - box.width
        return [{ ...box, x }]
    })
}

/**
 * R-3.13.1 Read from the State, so the tally keeps clear of the same rings and tabs before the send
 * and after it, when nothing is offered any more.
 */
function standingOffer(state: HydratedFeudumGameState, { tally, size }: BoardFight): BoardOffer {
    const tabSize = tabSizeOf(size ?? PlainSizes.pressed)
    const targets = standingTabs(state, tally.attackerId).map(
        ({ target, note, dashed }): [BoardTarget, BoardTargetOffer] => {
            if (target === tally.target) {
                return [target, { role: 'picked' }]
            }
            const chip = strongestChip([note])
            return [
                target,
                {
                    role: 'lit',
                    ...(chip ? { chip: sized(chip, tabSize) } : {}),
                    ...(dashed ? { dashed } : {})
                }
            ]
        }
    )
    return packedOffer(state, { ...NoBoardOffer, targets: new Map(targets) }, true)
}

function distinct(boxes: readonly BoundingBox[]): BoundingBox[] {
    return [
        ...new Map(
            boxes.map((box) => [[box.x, box.y, box.width, box.height].map(Math.round).join(), box])
        ).values()
    ]
}

function crowds({ x, y, width, height }: BoundingBox, other: BoundingBox): boolean {
    return meets(
        { x: x - Air, y: y - Air, width: width + 2 * Air, height: height + 2 * Air },
        other
    )
}

function slidBeside(box: BoundingBox, centre: Point, avoid: readonly BoundingBox[]): BoundingBox[] {
    return avoid
        .filter((other) => crowds(box, other))
        .flatMap(({ y, height }) => [y - Clearance - box.height, y + height + Clearance])
        .filter((y) => y <= centre.y && y + box.height >= centre.y)
        .map((y) => ({ ...box, y }))
}

/**
 * R-4.8.2 Worked out from what stands on the map as the tally opens, so it is the same from the
 * pick to the result.
 */
function placePanel(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    fight: BoardFight,
    phone: boolean,
    narrow: boolean
): { card: BoundingBox; full: BoundingBox; scale: number } {
    const { tally } = fight
    const centre = spaceGeometry(tally.spaceId).centre
    const scale = tallyScaleOf(fight.size ?? PlainSizes.pressed)
    const standing = standingOffer(state, fight)
    const avoid = distinct([
        {
            x: centre.x - SpaceHalf.left,
            y: centre.y - SpaceHalf.up,
            width: SpaceHalf.left + SpaceHalf.right,
            height: SpaceHalf.up + SpaceHalf.down
        },
        ...pieceBoxes(state, standing),
        ...litBoxes(state, standing),
        ...litBoxes(state, offer)
    ])
    const heightOf = (rows: number) => tallyHeight(rows) * scale
    const opening = heightOf(openingRows(tally))
    const hang = TabHang * scale
    const whole = { width: TallyWidth * scale, height: opening + hang }
    const feudum = tally.target.startsWith('feudum:')
    const order = phone
        ? feudum
            ? PhoneFeudumSides
            : [...standing.targets.values()].some(({ chip }) => chip)
              ? PhoneSides
              : PhoneLoneSides
        : fight.size?.low && !narrow && !feudum
          ? LowSides
          : DeskSides
    const chips = spaceChipBoxes(state, standing, tally.spaceId)
    const places = order
        .flatMap((side, index) => {
            const beside = side === 'left' || side === 'right'
            const level = sideBox(side, centre, whole)
            // A narrow view is as low as the tally and a tab, so beside the tabs it starts with
            // them.
            const head = beside && narrow ? Math.min(...chips.map(({ y }) => y)) : Infinity
            const box = intoMap({ ...level, y: Math.min(level.y, head) })
            const past = beside && chipsLow(standing) ? pastChips([box], centre, chips) : []
            return [
                box,
                ...past.map(intoMap),
                ...(beside ? slidBeside(box, centre, avoid).map(intoMap) : [])
            ].map((place) => ({
                side,
                index,
                box: place,
                slid: Math.hypot(place.x - box.x, place.y - box.y)
            }))
        })
        .map((place) => ({
            ...place,
            covers: avoid.filter((other) =>
                tallyBoxes({ ...place.box, height: opening }, scale).some((own) =>
                    crowds(own, other)
                )
            ).length
        }))
        .toSorted((a, b) => a.covers - b.covers || a.index - b.index || a.slid - b.slid)
    const [{ side, box }] = places
    const grown = (rows: number): BoundingBox => {
        const height = heightOf(rows)
        const y = side === 'above' ? box.y + opening - height : box.y
        const onMap = intoMap({ ...box, y, height: height + hang })
        return { ...onMap, height }
    }
    return { card: grown(tallyRows(tally)), full: grown(fullRows(fight)), scale }
}

/** R-4.8.2 */
function placeSend(
    card: BoundingBox,
    scale: number,
    { press, low }: ChipSize,
    others: readonly BoundingBox[]
): PlacedSend {
    const [, tab] = tallyBoxes(card, scale)
    const at = { x: tab.x + tab.width / 2, y: tab.y + tab.height / 2 }
    const width = Math.max(tab.width, 2 * press)
    const height = Math.max(tab.height, 2 * press)
    const x = at.x - width / 2
    const down = low ? tab.height / 2 : pressReach(tab, press, others, { x, width }).down
    return { at, press: { x, y: at.y + down - height, width, height } }
}

function drawnWith(
    fight: BoardFight,
    card: BoundingBox,
    scale: number,
    rows: readonly PlacedRow[],
    lit: readonly BoundingBox[] = []
): Pick<FightPlace, 'card' | 'rows' | 'send'> {
    const { send, size = PlainSizes.pressed } = fight
    return {
        card,
        rows,
        ...(send ? { send: placeSend(card, scale, size, [...lit, ...rowBoxes(rows)]) } : {})
    }
}

/** R-4.8.2 */
export function placeFight(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    fight: BoardFight,
    phone: boolean,
    answer?: BoardAnswer,
    narrow = false
): FightPlace {
    const { tally, snugAt } = fight
    if (snugAt && fight.size?.low) {
        const card = panelFrom(snugAt, tallyRows(tally))
        return { card, scale: snugAt.scale, rows: [], snug: {} }
    }
    const { card, full, scale } = placePanel(state, offer, fight, phone, narrow)
    const keepOff = [...tallyBoxes(full, scale), ...tallyBoxes(card, scale)]
    const { centre, pieceSlots: slots } = spaceGeometry(tally.spaceId)
    const { shown } = shownOn(state, offer, tally.spaceId)
    const piecesFoot = Math.max(...shown.map((_piece, slot) => slots[slot].y)) + PieceFrame / 2
    const rings = fightRings(state, offer, tally)
    const { offered = fight.rows } = fight
    const everyRow = placeRows(
        offered,
        besideRings(rings, rowSize(offered[0])),
        tally.spaceId,
        phone,
        keepOff,
        rings,
        piecesFoot
    )
    const rows = everyRow.filter(({ row }) => fight.rows.some(({ key }) => key === row.key))
    // A feudum asked is its space; so is a piece the space has no slot to show.
    const answered =
        answer &&
        placeAnswer(
            {
                key: 'answer',
                chips: [{ chip: answer.chip, spent: false }],
                cross: answer.cross
            },
            {
                asked: targetBox(state, offer, answer.target) ?? {
                    x: centre.x - SpaceRingFrame / 2,
                    y: centre.y - SpaceRingFrame / 2,
                    width: SpaceRingFrame,
                    height: SpaceRingFrame
                },
                rings,
                piecesFoot,
                keepOff
            },
            tally.spaceId,
            phone
        )
    const answerAt: AnswerPlace | undefined = answered?.chips[0] && {
        chip: answered.chips[0].at,
        cross: answered.cross,
        mirrored: false
    }
    const lit = litBoxes(state, offer)
    const place = {
        scale,
        ...drawnWith(fight, card, scale, rows, lit),
        ...(everyRow.length > 0 ? { room: drawnWith(fight, full, scale, everyRow, lit) } : {}),
        ...(answerAt ? { answer: answerAt } : {})
    }
    const { low, room } = fight.size ?? PlainSizes.pressed
    return low && fight.offered && room && !room.part
        ? packedPlace(state, offer, fight, place, room)
        : place
}

/** In board units. */
const SnugRowGap = 8
/** In px. */
const SnugStep = 2
/** In px. */
const SnugAir = { most: 5, least: 0.5 } as const
/** In px. */
const SnugPress = 36

const panelFrom = ({ x, y, scale }: TallyCorner, rows: number): BoundingBox => ({
    x,
    y,
    width: TallyWidth * scale,
    height: tallyHeight(rows) * scale
})

/** R-4.8.2 Nothing added changes it. */
function packedPlace(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    fight: BoardFight,
    asItStands: FightPlace,
    viewRoom: PackedRoom
): FightPlace {
    const { tally, offered = [], size = PlainSizes.pressed } = fight
    const pieces = unionOfBoxes([
        ...[...standingRings(state, offer, tally.spaceId)].flatMap(([target, ring]) =>
            isPiece(target) ? [ring] : []
        ),
        ...standingBoxes(state, offer, tally.spaceId)
    ])
    const whole = { ...asItStands, ...asItStands.room }
    const panel = whole.send ? tallyBoxes(whole.card, whole.scale) : [whole.card]
    const isApart = !rowBoxes(whole.rows).some((box) =>
        [pieces, ...panel].some((other) => meets(box, other))
    )
    const stands =
        isApart &&
        (snugWindow(pieces, whole, viewRoom, SnugAir.most, size.pixel) ??
            snugWindow(pieces, whole, viewRoom, SnugAir.least, size.pixel))
    if (stands) {
        return { ...asItStands, snug: { window: stands } }
    }
    const lowest = TableArea.y + TableArea.height - Tally.rim

    function placesAt(chips: ChipSize, scale: number): FightPlace[] {
        const rowsAt = sizedRows(offered, chips)
        const chipHeight = ChipHeight * chips.unit
        const widths = rowsAt.map(rowWidth)
        const widest = Math.max(pieces.width, ...widths)
        const fitsBeside = pieces.width + RingRoom + (widths[0] ?? 0) <= widest
        const tall = (tallyHeight(fullRows(fight)) + TabHang) * scale
        const head = pieces.y + chipHeight / 2
        const foot = pieces.y + pieces.height + Air + chipHeight / 2
        const toPanel = RingRoom + (Tally.rim / 2) * scale

        const placeAt = (left: number, step: number, beside: 0 | 1, air: number): FightPlace => {
            const under = beside === 1 ? Math.max(foot, head + step) : foot
            const besideX = left < pieces.x ? left : pieces.x + pieces.width + RingRoom
            const everyRow = rowsAt.map((row, index) =>
                index < beside
                    ? rowFrom(row, {
                          x: besideX,
                          y: under - step
                      })
                    : rowFrom(row, { x: left, y: under + (index - beside) * step })
            )
            const corner = {
                x: left + widest + toPanel,
                y: Math.max(MapArea.y + EdgeRoom, Math.min(pieces.y, lowest - tall)),
                scale
            }
            const drawn = (rowsInTally: number, rows: readonly PlacedRow[]) =>
                drawnWith(fight, panelFrom(corner, rowsInTally), scale, rows)
            const room = drawn(fullRows(fight), everyRow)
            const window = snugWindow(pieces, { ...room, scale }, viewRoom, air, size.pixel)
            return {
                scale,
                ...drawn(
                    tallyRows(tally),
                    everyRow.filter(({ row }) => fight.rows.some(({ key }) => key === row.key))
                ),
                room,
                snug: { ...(window ? { window } : {}) }
            }
        }

        const wide = widest + toPanel + TallyWidth * scale
        const lefts = [pieces.x, pieces.x + pieces.width - widest]
        const inside = [MapArea, TableArea].flatMap((area) =>
            lefts.filter((left) => left >= area.x && left + wide <= area.x + area.width)
        )
        const least = Math.max(chipHeight + SnugRowGap, SnugPress * chips.pixel)
        const most = Math.max(least, 2 * chips.press + RowGap * chips.unit)
        const closer = SnugStep * chips.pixel
        const steps = [
            ...Array.from(
                { length: Math.ceil((most - least) / closer) },
                (_step, index) => most - index * closer
            ),
            least
        ]
        const ways = fitsBeside ? ([0, 1] as const) : ([0] as const)
        return [SnugAir.most, SnugAir.least].flatMap((air) =>
            steps.flatMap((step) =>
                ways.flatMap((beside) => inside.map((left) => placeAt(left, step, beside, air)))
            )
        )
    }

    const places = [...placesAt(size, tallyScaleOf(size)), ...placesAt(tabSizeOf(size), 1)]
    // Where nothing fits, the closest: a hand pans to the rest.
    return places.find(({ snug }) => snug?.window) ?? places[places.length - 1]
}

function snugWindow(
    pieces: BoundingBox,
    place: FightPlace,
    room: PackedRoom,
    /** In px. */
    airOver: number,
    /** Board units for a px. */
    pixel: number
): BoundingBox | undefined {
    const drawn = [pieces, ...fightBoxes(place)]
    const whole = unionOfBoxes(drawn)
    const frame = FrameAir * pixel
    const view = { width: room.width + 2 * frame, height: room.height + 2 * frame }
    const spare = {
        x: (view.width - whole.width) / 2,
        y: (view.height - whole.height) / 2
    }
    const air = { x: SnugAir.most * pixel, y: airOver * pixel }
    if (spare.x < air.x || spare.y < air.y) {
        return undefined
    }
    const { corner = { width: 0, height: 0 } } = room
    const presses = pressesIn(place)
    const y = whole.y - air.y
    const x = [whole.x - spare.x, whole.x - air.x, whole.x + whole.width + air.x - view.width].find(
        (left) => {
            const controls = { ...corner, x: left, y: y + view.height - corner.height }
            return ![...presses, ...drawn].some((box) => meets(box, controls))
        }
    )
    return x === undefined
        ? undefined
        : { x: x + frame, y: y + frame, width: room.width, height: room.height }
}

function pressesIn({ rows }: FightPlace): BoundingBox[] {
    return rows.flatMap(({ row, chips, cross }) => {
        const size = rowSize(row)
        return [
            ...chips.map(({ at, chip }) => {
                const { x, width } = chipBox(chip.chip, at)
                return { x, y: at.y - size.press, width, height: 2 * size.press }
            }),
            crossPressBox(size, cross, 1)
        ]
    })
}

export function fightBoxes(place: FightPlace, answer?: BoardAnswer): BoundingBox[] {
    const { card, send, scale } = place
    return [
        ...(send ? [...tallyBoxes(card, scale), send.press] : [card]),
        ...rowBoxes(place.rows),
        ...(answer && place.answer ? answerBoxes(answer, place.answer) : [])
    ]
}

/** R-3.14.2 */
export function starveAnswerAt(offer: BoardOffer, answer: BoardAnswer): AnswerPlace | undefined {
    const ring = ownChipRing(offer, answer.target)
    if (!ring) {
        return undefined
    }
    const at = ownChipAt(ring, chipLayout(answer.chip))
    const chip = { x: ring.at.x + at.x, y: ring.at.y + at.y }
    const mirrored = ring.beside === -1
    const away = declineAt(answer.chip)
    return { chip, cross: { x: chip.x + (mirrored ? -away : away), y: chip.y }, mirrored }
}

/** R-3.13.2 */
export function starveSendAt(offer: BoardOffer, send: BoardStarveSend): Point | undefined {
    const ring = ownChipRing(offer, send.target)
    if (!ring) {
        return undefined
    }
    const at = ownChipAt(ring, chipLayout(send.chip))
    return { x: ring.at.x + at.x, y: ring.at.y + at.y }
}

export function starveSendBox(offer: BoardOffer, send: BoardStarveSend): BoundingBox[] {
    const at = starveSendAt(offer, send)
    if (!at) {
        return []
    }
    return [chipBox(send.chip, at)]
}

export interface BoardAsk {
    readonly fight?: BoardFight
    readonly starve?: BoardStarveSend
    readonly answer?: BoardAnswer
}

function sizedRows(rows: readonly CommitRow[], size: ChipSize): readonly CommitRow[] {
    return rows.map((row) => ({
        ...row,
        chips: row.chips.map((each) => ({ ...each, chip: sized(each.chip, size) }))
    }))
}

export function sizedAsk({ fight, starve, answer }: BoardAsk, size: ChipSize): BoardAsk {
    return {
        ...(fight
            ? {
                  fight: {
                      ...fight,
                      size,
                      rows: sizedRows(fight.rows, size),
                      ...(fight.offered ? { offered: sizedRows(fight.offered, size) } : {})
                  }
              }
            : {}),
        ...(starve ? { starve: { ...starve, chip: sized(starve.chip, size) } } : {}),
        ...(answer ? { answer: { ...answer, chip: sized(answer.chip, size) } } : {})
    }
}

export interface DrawnPick {
    readonly offer: BoardOffer
    readonly ask: BoardAsk
    readonly fightPlace?: FightPlace
    readonly answerPlace?: AnswerPlace
    /** R-4.8.2 */
    readonly extra?: FrameExtra
    readonly pressBoxes: readonly BoundingBox[]
}

export function drawnPick(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    ask: BoardAsk,
    upright: boolean,
    narrow = false
): DrawnPick {
    const { fight, answer } = ask
    const attacked = answer?.kind === 'attack' ? answer : undefined
    const fightPlace = fight && placeFight(state, offer, fight, upright, attacked, narrow)
    const answerPlace = answer && (attacked ? fightPlace?.answer : starveAnswerAt(offer, answer))
    const extra = extraOf(offer, ask, fightPlace, answerPlace, narrow)
    const taken = fightPlace && { boxes: fightBoxes(fightPlace), framed: extra?.boxes ?? [] }
    const drawn = narrow
        ? tabsRoundFight(state, offer, taken)
        : upright && taken
          ? tabsTowardsTally(state, offer, taken)
          : offer
    const window = fightPlace?.snug?.window
    return {
        offer: window ? { ...drawn, packed: { window, alone: true, places: new Map() } } : drawn,
        ask,
        ...(fightPlace ? { fightPlace } : {}),
        ...(answerPlace ? { answerPlace } : {}),
        ...(extra ? { extra } : {}),
        pressBoxes: [
            ...litBoxes(state, drawn),
            ...(extra && fightPlace ? fightBoxes(fightPlace, attacked) : (extra?.boxes ?? []))
        ]
    }
}

function lowCrossEdges({ rows }: FightPlace): BoundingBox[] {
    return rows.flatMap(({ row, cross }) => {
        const { low, unit } = rowSize(row)
        return low ? [{ ...cross, width: DeclinePress.after * unit, height: 0 }] : []
    })
}

/** More rows than this make a tally as tall as a low view. */
const LowRows = 5
/** In px. */
const FrameAir = 12

function framedBoxes(
    fight: BoardFight,
    place: FightPlace,
    narrow: boolean,
    answer?: BoardAnswer
): BoundingBox[] {
    const { low, press, room } = fight.size ?? PlainSizes.pressed
    const tight = fullRows(fight) > LowRows || (narrow && room !== undefined)
    if (!low || !tight) {
        return fightBoxes(place, answer)
    }
    const { card, scale } = place
    const air = (FrameAir * 2 * press) / PressPixels
    const height = card.height + (fight.send ? TabHang * scale : 0) - 2 * air
    return [
        { ...card, y: card.y + air, height },
        ...rowBoxes(place.rows),
        ...(answer && place.answer ? answerBoxes(answer, place.answer) : [])
    ]
}

function extraOf(
    offer: BoardOffer,
    { fight, starve, answer }: BoardAsk,
    place: FightPlace | undefined,
    answerAt: AnswerPlace | undefined,
    narrow: boolean
): FrameExtra | undefined {
    if (fight && place && (fight.send || place.answer)) {
        const whole = { ...place, ...place.room }
        return {
            key: `fight:${fight.tally.target}`,
            boxes: [
                ...framedBoxes(fight, whole, narrow, answer),
                ...lowCrossEdges(whole),
                ...(answer && whole.answer ? [answerCrossEdge(answer, whole.answer)] : [])
            ]
        }
    }
    if (answer && answerAt && answer.kind === 'starve') {
        const marker = ownChipRing(offer, answer.target)
        return {
            key: `answer:${answer.target}`,
            boxes: [...answerBoxes(answer, answerAt), answerCrossEdge(answer, answerAt)],
            ...(marker ? { leaves: squareAround(sealCentre(marker.at), ImmunitySealSize) } : {})
        }
    }
    return starve
        ? { key: `starve:${starve.target}`, boxes: starveSendBox(offer, starve) }
        : undefined
}
