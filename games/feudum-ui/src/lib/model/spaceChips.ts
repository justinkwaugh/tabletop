import type { BoundingBox, Point } from '@tabletop/common'
import { Spaces, sum, type HydratedFeudumGameState, type SpaceId } from '@tabletop/feudum'
import { MapArea, SpaceRingFrame, spaceGeometry } from '$lib/utils/boardGeometry.js'
import { isFightTab, isPickable } from './boardChrome.js'
import {
    chipOf,
    declinesOf,
    feudumTarget,
    roleOf,
    spaceTarget,
    type BoardChip,
    type BoardOffer,
    type BoardTarget
} from './boardOffer.js'
import { grownBy, holds, overlapOf, squareAround } from './boxes.js'
import { chipLayout, ColumnGap } from './chipLayout.js'
import { chipBox, crossBox, declineAt } from './chipPairs.js'
import { ChipHeight, crossRoomOf, sizeOf, type ChipSize } from './chipSize.js'
import { CostTabHeight } from './costTab.js'
import { owedPlace } from './owedTab.js'
import { ChipMargin, packedChips, readsAsItsOwn, TargetRoom, unionOfBoxes } from './packedChips.js'
import { asksPilfer, pilferRings } from './pilferChips.js'
import { StacksAndDie, pilferPlaces } from './pilferPlaces.js'
import { PickedRise } from './pickLook.js'
import { pressReaches, type PressReach } from './pressRoom.js'
import { PieceFrame, shownOn, targetOf } from './shownPieces.js'

export { ChipPieceSize, chipLayout, fansGoods, HaulFan } from './chipLayout.js'
export { PieceFrame, shownOn } from './shownPieces.js'

export interface Span {
    readonly x: number
    readonly width: number
}

const RowGap = 6
const CountHalf = 10
/** In board units. */
export const ChipRise = 7
const ColumnRise = 72
const ColumnDrop = 96
const AsideRoom = 100

export function chipRow(wanted: readonly Span[], gap = RowGap): number[] {
    const order = wanted.map((_, index) => index).sort((a, b) => wanted[a].x - wanted[b].x)
    const packed: number[] = []
    order.forEach((index, place) => {
        if (place === 0) {
            packed.push(wanted[index].x)
            return
        }
        const before = order[place - 1]
        const least = (wanted[before].width + wanted[index].width) / 2 + gap
        packed.push(Math.max(wanted[index].x, packed[place - 1] + least))
    })
    const shift =
        sum(order.map((index, place) => wanted[index].x - packed[place])) /
        Math.max(1, order.length)
    const centres = new Array<number>(wanted.length)
    order.forEach((index, place) => {
        centres[index] = packed[place] + shift
    })
    return centres
}

/** R-4.10.1 In board units. */
export function askAgainPresses(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    { press, across }: ChipSize
): ReadonlyMap<BoardTarget, PressReach> {
    const asksAgain = (target: BoardTarget) => offer.targets.get(target)?.asksAgain === true
    if (across === undefined || ![...offer.targets.keys()].some(asksAgain)) {
        return new Map()
    }
    const pieces = Spaces.flatMap(({ id }) =>
        shownOn(state, offer, id).shown.flatMap((piece, slot) => {
            const target = targetOf(piece)
            const at = spaceGeometry(id).pieceSlots[slot]
            return offer.targets.has(target) ? [{ target, box: squareAround(at, PieceFrame) }] : []
        })
    )
    const reaches = pressReaches(
        pieces.map(({ box }) => box),
        { size: 2 * press }
    )
    return new Map(
        pieces.flatMap(({ target }, index) =>
            asksAgain(target) ? [[target, reaches[index]] as const] : []
        )
    )
}

export interface PlacedChip {
    readonly target: BoardTarget
    readonly chip: BoardChip
    readonly at: Point
}

interface Wanted {
    readonly target: BoardTarget
    readonly chip: BoardChip
    readonly x: number
    readonly width: number
    readonly height: number
    readonly cross: number
}

export function spaceChips(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    spaceId: SpaceId
): readonly PlacedChip[] {
    const geometry = spaceGeometry(spaceId)
    const { shown, more } = shownOn(state, offer, spaceId)
    const placed = shown.map((piece, slot) => {
        const target = targetOf(piece)
        return { target, chip: chipOf(offer, target), slot: geometry.pieceSlots[slot] }
    })
    const kept = placed.filter(({ target, chip }) => chip || isPickable(roleOf(offer, target)))
    const centre = geometry.centre
    const wanted = (target: BoardTarget, chip: BoardChip | undefined, x: number): Wanted[] => {
        if (!chip) {
            return []
        }
        const { width, height } = chipLayout(chip)
        const cross = declinesOf(offer, target) ? crossRoomOf(sizeOf(chip)) : 0
        return [{ target, chip, x, width, height, cross }]
    }
    const pilfers = [...pilferRings(state, offer, spaceId).keys()].flatMap((target) =>
        wanted(target, chipOf(offer, target), centre.x)
    )
    const others = [
        ...placed.flatMap(({ target, chip, slot }) => wanted(target, chip, slot.x)),
        ...[spaceTarget(spaceId), feudumTarget(spaceId)].flatMap((target) =>
            wanted(target, chipOf(offer, target), centre.x)
        )
    ]
    const crossed = others.filter(({ cross }) => cross > 0)
    const stacked = pilfers.length + crossed.length > 1
    const wide = tooWide(others)
    const row = wide ? [] : stacked ? others.filter(({ cross }) => cross === 0) : others
    const column = [...pilfers, ...(wide ? others : stacked ? crossed : [])]
    const overPieces = Math.min(...kept.map(({ slot }) => slot.y - PieceFrame / 2 - ChipRise))
    const overTheRest =
        kept.length === 0
            ? centre.y - SpaceRingFrame / 2 - ChipRise
            : more > 0
              ? Math.min(overPieces, geometry.countChip.y - CountHalf - RowGap)
              : overPieces
    const tabsFoot = phoneTabsFoot(state, offer, spaceId, others)
    const foot = Math.min(overTheRest, tabsFoot)
    const placedRow = rowOver(row, foot)
    const rowTop = Math.min(foot, ...placedRow.map(({ at }, index) => at.y - row[index].height / 2))
    const columnFoot = Math.min(
        centre.y - ColumnRise,
        overPieces,
        tabsFoot,
        row.length > 0 ? rowTop - ColumnGap : Infinity
    )
    return [...placedRow, ...columnAt(column, centre, columnFoot)]
}

function phoneTabsFoot(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    spaceId: SpaceId,
    chips: readonly Wanted[]
): number {
    const tabs = chips.some(({ chip }) => isFightTab(chip) && sizeOf(chip).across !== undefined)
    const boxes = tabs ? standingBoxes(state, offer, spaceId) : []
    return Math.min(...boxes.map(({ y }) => y)) - ChipRise
}

export function standingBoxes(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    spaceId: SpaceId
): readonly BoundingBox[] {
    const count = squareAround(spaceGeometry(spaceId).countChip, 2 * CountHalf)
    const rings = [...standingRings(state, offer, spaceId)].filter(
        ([target]) => isPickable(roleOf(offer, target)) || roleOf(offer, target) === 'picked'
    )
    return [
        ...rings.map(([, ring]) => ring),
        ...(shownOn(state, offer, spaceId).more > 0 ? [count] : [])
    ]
}

function tooWide(row: readonly Wanted[]): boolean {
    const across = Math.min(...row.map(({ chip }) => sizeOf(chip).across ?? Infinity))
    return row.length > 1 && sum(row.map(({ width, cross }) => width + cross + RowGap)) > across
}

function rowOver(row: readonly Wanted[], foot: number): PlacedChip[] {
    const spans = row.map(({ x, width, cross }) => ({ x: x + cross / 2, width: width + cross }))
    const gap = RowGap * Math.max(1, ...row.map(({ chip }) => sizeOf(chip).unit))
    const xs = onTheMap(chipRow(spans, gap), spans)
    const tallest = Math.max(0, ...row.map(({ height }) => height))
    const clear = Math.max(foot, MapArea.y + tallest)
    return row.map(({ target, chip, height, cross }, index) => ({
        target,
        chip,
        at: { x: xs[index] - cross / 2, y: clear - height / 2 }
    }))
}

function columnAt(column: readonly Wanted[], centre: Point, foot: number): PlacedChip[] {
    const width = Math.max(0, ...column.map((chip) => chip.width + chip.cross))
    const [x] = onTheMap([centre.x], [{ x: centre.x, width }])
    const gaps = column.map(({ chip }) => ColumnGap * sizeOf(chip).unit)
    const tall = sum(column.map(({ height }, index) => height + (index > 0 ? gaps[index] : 0)))
    const over = foot - tall
    const under = centre.y + ColumnDrop
    const lowest = MapArea.y + MapArea.height - tall
    const top = over >= MapArea.y || under > lowest ? Math.max(MapArea.y, over) : under
    return column.map(({ target, chip, ...box }, index) => {
        const above = sum(
            column.slice(0, index).map(({ height }, before) => height + gaps[before + 1])
        )
        return {
            target,
            chip,
            at: {
                x: x + width / 2 - box.cross - box.width / 2,
                y: top + above + box.height / 2
            }
        }
    })
}

function onTheMap(xs: readonly number[], spans: readonly Span[]): number[] {
    if (xs.length === 0) {
        return []
    }
    const left = Math.min(...xs.map((x, index) => x - spans[index].width / 2))
    const right = Math.max(...xs.map((x, index) => x + spans[index].width / 2))
    const into = Math.max(0, MapArea.x + RowGap - left)
    const back = Math.min(0, MapArea.x + MapArea.width - RowGap - right)
    return xs.map((x) => x + into + back)
}

export function placedBoxes(offer: BoardOffer, placed: readonly PlacedChip[]): BoundingBox[] {
    return placed.flatMap(({ target, chip, at }) => [
        chipBox(chip, at),
        ...(declinesOf(offer, target)
            ? [crossBox(sizeOf(chip), { x: at.x + declineAt(chip), y: at.y })]
            : [])
    ])
}

/** R-4.3-H3 */
export function mapChips(
    state: HydratedFeudumGameState,
    offer: BoardOffer
): ReadonlyMap<SpaceId, readonly PlacedChip[]> {
    const chips = standingChips(state, offer)
    const owing = Spaces.flatMap(({ id }) => {
        const target = spaceTarget(id)
        const chip = offer.targets.get(target)?.owed
        return chip ? [{ id, target, chip }] : []
    })
    if (owing.length === 0) {
        return chips
    }
    const pieces = Spaces.flatMap(({ id }) =>
        shownOn(state, offer, id).shown.map((_, slot) =>
            squareAround(spaceGeometry(id).pieceSlots[slot], PieceFrame)
        )
    )
    const taken = [
        ...Spaces.flatMap(({ id }) => litRings(state, offer, id)),
        ...[...chips.values()].flatMap((placed) => placedBoxes(offer, placed)),
        ...pieces
    ]
    return new Map([
        ...chips,
        ...owing.map(({ id, target, chip }): [SpaceId, readonly PlacedChip[]] => [
            id,
            [
                ...(chips.get(id) ?? []),
                { target, chip, at: owedPlace(spaceGeometry(id).centre, chip, taken) }
            ]
        ])
    ])
}

function standingChips(
    state: HydratedFeudumGameState,
    offer: BoardOffer
): ReadonlyMap<SpaceId, readonly PlacedChip[]> {
    const groups = Spaces.map(({ id }) => ({ id, placed: spaceChips(state, offer, id) })).filter(
        ({ placed }) => placed.length > 0
    )
    const places = (offer.packed ?? pilferPlaces(state, offer))?.places
    if (places) {
        const standing = (chip: PlacedChip) => places.get(chip.target) ?? chip.at
        return new Map(
            groups.map(({ id, placed }) => [
                id,
                placed.map((chip) => ({ ...chip, at: standing(chip) }))
            ])
        )
    }
    const taken = [
        ...Spaces.flatMap(({ id }) => litRings(state, offer, id)),
        ...(offer.marks ?? [])
    ]
    const keptClear = asksPilfer(offer) ? StacksAndDie : []
    const held = heldAcross(groups)
    const chips = new Map<SpaceId, readonly PlacedChip[]>()
    for (const { id, placed } of groups) {
        const boxes = placedBoxes(offer, placed)
        let best = { dx: 0, dy: 0, overThem: Infinity, covered: Infinity }
        for (const { dx, dy } of movesOf(boxes, spaceGeometry(id).centre, held)) {
            const at = moved(boxes, dx, dy)
            const overThem = covering(at, keptClear)
            const covered = covering(at, taken)
            if (
                overThem < best.overThem ||
                (overThem === best.overThem && covered < best.covered)
            ) {
                best = { dx, dy, overThem, covered }
            }
            if (overThem + covered === 0) {
                break
            }
        }
        const { dx, dy } = best
        chips.set(
            id,
            placed.map((chip) => ({ ...chip, at: { x: chip.at.x + dx, y: chip.at.y + dy } }))
        )
        taken.push(...moved(boxes, dx, dy))
    }
    return chips
}

/** A disc's two targets share one ring. */
export function standingRings(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    spaceId: SpaceId
): ReadonlyMap<BoardTarget, BoundingBox> {
    const { centre, pieceSlots } = spaceGeometry(spaceId)
    const disc = squareAround(centre, SpaceRingFrame)
    return new Map<BoardTarget, BoundingBox>([
        [spaceTarget(spaceId), disc],
        [feudumTarget(spaceId), disc],
        ...shownOn(state, offer, spaceId).shown.map((piece, slot): [BoardTarget, BoundingBox] => {
            const target = targetOf(piece)
            const { x, y, width, height } = squareAround(pieceSlots[slot], PieceFrame)
            const rise = roleOf(offer, target) === 'picked' ? PickedRise : 0
            return [target, { x, y: y - rise, width, height: height + rise }]
        }),
        ...pilferRings(state, offer, spaceId)
    ])
}

/** In a view that slides for none, what it doesn't show keeps its own places. */
export function packedOffer(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    overTheMap = false
): BoardOffer {
    const chips = Spaces.flatMap(({ id }) =>
        spaceChips(state, offer, id).map((placed) => ({ id, placed }))
    )
    const room = chips.map(({ placed }) => sizeOf(placed.chip).room).find((one) => one)
    if (!room) {
        return offer
    }
    if (asksPilfer(offer)) {
        const pilfers = pilferPlaces(state, offer, room)
        return pilfers
            ? { ...offer, packed: { places: pilfers.places, window: pilfers.held, alone: true } }
            : offer
    }
    const standing = new Map(Spaces.flatMap(({ id }) => [...standingRings(state, offer, id)]))
    const { width: across, height: down } = room
    const stands = room.at && grownBy({ ...room.at, width: across, height: down }, -ChipMargin)
    const isShown = (ring: BoundingBox) => !stands || holds(stands, ring)
    const items = chips.flatMap(({ placed }) => {
        const own = standing.get(placed.target)
        return own && isShown(own)
            ? [
                  {
                      placed,
                      own,
                      boxes: placedBoxes(offer, [placed]).map((box) => grownBy(box, room.step / 2))
                  }
              ]
            : []
    })
    const lit = [...standing].filter(([target]) => isPickable(roleOf(offer, target)))
    const rings = [...new Set(lit.map(([, ring]) => ring))].filter(isShown)
    const asked = [...rings, ...items.map(({ own }) => own)]
    if (asked.length === 0) {
        return offer
    }
    const held = unionOfBoxes(
        stands
            ? asked
            : asked.map(({ x, y, width, height }) =>
                  squareAround({ x: x + width / 2, y: y + height / 2 }, 2 * TargetRoom)
              )
    )
    const inView = {
        ...room,
        width: room.width - 2 * ChipMargin,
        height: room.height - 2 * ChipMargin
    }
    const { width, height } = unionOfBoxes([MapArea, held])
    const map = { width, height, step: room.step }
    const packed =
        packedChips(items, rings, held, inView, undefined, stands) ??
        (overTheMap && !stands ? packedChips(items, rings, held, map) : undefined)
    if (!packed || (!stands && items.length < chips.length)) {
        return offer
    }
    const places = items.map(({ placed: { target, at } }, index): [BoardTarget, Point] => {
        const { x, y } = packed.shifts[index]
        return [target, { x: at.x + x, y: at.y + y }]
    })
    return { ...offer, packed: { window: packed.window, places: new Map(places) } }
}

/** Spaces further apart than a phone's view can't share one, so their chips stay by them. */
function heldAcross(
    groups: readonly { readonly id: SpaceId; readonly placed: readonly PlacedChip[] }[]
): Span {
    const chips = groups.flatMap(({ placed }) => placed)
    const across = Math.min(
        MapArea.width,
        ...chips.map(({ chip }) => sizeOf(chip).across ?? Infinity)
    )
    const xs = groups.map(({ id }) => spaceGeometry(id).centre.x)
    if (Math.max(...xs) - Math.min(...xs) + SpaceRingFrame > across) {
        return { x: MapArea.x, width: MapArea.width }
    }
    const middle = (Math.min(...xs) + Math.max(...xs)) / 2
    const x = Math.min(Math.max(MapArea.x, middle - across / 2), MapArea.x + MapArea.width - across)
    return { x, width: across }
}

function litRings(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    spaceId: SpaceId
): BoundingBox[] {
    const { centre, pieceSlots } = spaceGeometry(spaceId)
    const lit = [spaceTarget(spaceId), feudumTarget(spaceId)].some((target) =>
        isPickable(roleOf(offer, target))
    )
    return [
        ...(lit ? [squareAround(centre, SpaceRingFrame)] : []),
        ...shownOn(state, offer, spaceId).shown.flatMap((piece, slot) =>
            isPickable(roleOf(offer, targetOf(piece)))
                ? [squareAround(pieceSlots[slot], PieceFrame)]
                : []
        ),
        ...[...pilferRings(state, offer, spaceId)].flatMap(([target, ring]) =>
            isPickable(roleOf(offer, target)) ? [ring] : []
        )
    ]
}

function moved(boxes: readonly BoundingBox[], dx: number, dy: number): BoundingBox[] {
    return boxes.map((box) => ({ ...box, x: box.x + dx, y: box.y + dy }))
}

function movesOf(
    boxes: readonly BoundingBox[],
    centre: Point,
    held: Span
): { dx: number; dy: number }[] {
    const left = Math.min(...boxes.map(({ x }) => x))
    const right = Math.max(...boxes.map(({ x, width }) => x + width))
    const top = Math.min(...boxes.map(({ y }) => y))
    const bottom = Math.max(...boxes.map(({ y, height }) => y + height))
    const first = held.x - left
    const last = held.x + held.width - right
    const within = (dx: number) => Math.max(first, Math.min(dx, last))
    const home = { dx: within(0), dy: 0 }
    const across = [
        home.dx,
        within(centre.x + AsideRoom - left),
        within(centre.x - AsideRoom - right),
        first,
        Math.max(first, last)
    ]
    const step = (bottom - top + ColumnGap) / 2
    const ups = Math.max(0, Math.floor((top - MapArea.y) / step))
    const downs = Math.max(0, Math.floor((MapArea.y + MapArea.height - bottom) / step))
    const down = [
        centre.y + ColumnDrop - top,
        centre.y - (top + bottom) / 2,
        ...Array.from({ length: ups + downs + 1 }, (_, index) => (index - ups) * step)
    ].filter((dy) => top + dy >= MapArea.y && bottom + dy <= MapArea.y + MapArea.height)
    const away = ({ dx, dy }: { dx: number; dy: number }) =>
        Math.hypot((left + right) / 2 + dx - centre.x, (top + bottom) / 2 + dy - centre.y)
    const others = down.flatMap((dy) => across.map((dx) => ({ dx, dy })))
    return [home, ...others.toSorted((a, b) => away(a) - away(b))]
}

/** In px. */
export const TabNearer = 4

/** A tab is low enough for its usual place at zooms where that is nearer another lit ring. */
function tabsReadAsTheirOwn(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    placed: readonly PlacedChip[]
): boolean {
    const tabs = placed.filter(({ chip }) => chip.tone === 'cost-tab' && sizeOf(chip).low)
    if (tabs.length === 0) {
        return true
    }
    const standing = new Map(Spaces.flatMap(({ id }) => [...standingRings(state, offer, id)]))
    const lit = [...standing].filter(([target]) => isPickable(roleOf(offer, target)))
    const rings = new Set(lit.map(([, ring]) => ring))
    return tabs.every(({ target, chip, at }) => {
        const own = standing.get(target)
        const pixel = (sizeOf(chip).unit * ChipHeight) / CostTabHeight
        return !own || readsAsItsOwn(chipBox(chip, at), own, rings, TabNearer * pixel)
    })
}

export function chipsClear(state: HydratedFeudumGameState, offer: BoardOffer): boolean {
    const rings = Spaces.flatMap(({ id }) => litRings(state, offer, id))
    const placed = [...mapChips(state, offer).values()]
    const groups = placed.map((chips) => placedBoxes(offer, chips))
    return (
        groups.every(
            (boxes, index) => covering(boxes, [...rings, ...groups.slice(index + 1).flat()]) === 0
        ) && tabsReadAsTheirOwn(state, offer, placed.flat())
    )
}

function covering(boxes: readonly BoundingBox[], taken: readonly BoundingBox[]): number {
    return sum(boxes.flatMap((box) => taken.map((other) => overlapOf(box, other))))
}
