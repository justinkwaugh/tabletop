import type { BoundingBox, RectangleDimensions } from '@tabletop/common'
import { GuildBox } from '$lib/utils/boardGeometry.js'
import { priceCount } from './costTab.js'
import type { PhoneHold } from './phoneLayout.svelte.js'
import { grownBy, holds, meets } from './boxes.js'

/** R-4.6.2 */
export type TabSide = 'foot' | 'right' | 'left' | 'below' | 'above'

const PriceSides: readonly TabSide[] = ['right', 'left', 'below', 'above']

/** R-4.6.2 In px. */
export interface PriceTabSize {
    readonly font: number
    readonly coin: number
    readonly height: number
}

/** R-4.6.2 However small the board stands, its coin and its number are never under these. */
const DeskTab = { font: 16, coin: 20, margin: 10 } as const
/** R-4.6.2 At board scale the least on a larger board. */
const PhoneTab = { font: 10, coin: 10, margin: 4 } as const
/** R-4.6.2 In board units. */
const UnitTab = { font: 12, coin: 13, height: 16 } as const
/** About how wide one digit of the tab's number is, for its font size. */
const DigitWidth = 0.62
const TabSpare = 10
const PhoneSteps = 12

function tabSizeAt(unit: number, { font, coin, margin }: typeof DeskTab | typeof PhoneTab) {
    const number = Math.max(UnitTab.font * unit, font)
    return {
        font: number,
        coin: Math.max(UnitTab.coin * unit, coin),
        height: Math.max(UnitTab.height * unit, number + margin)
    }
}

/** R-4.6.2 Held sideways the least alone, so each stands beside its piece. */
export function priceTabSizes(
    unit: number,
    hold?: PhoneHold
): readonly [PriceTabSize, ...PriceTabSize[]] {
    const most = tabSizeAt(unit, DeskTab)
    if (!hold) {
        return [most]
    }
    const least = tabSizeAt(unit, PhoneTab)
    if (hold === 'sideways') {
        return [least]
    }
    const smaller = Array.from({ length: PhoneSteps }, (_, index) => {
        const share = (index + 1) / PhoneSteps
        const between = (from: number, to: number) => from + (to - from) * share
        return {
            font: between(most.font, least.font),
            coin: between(most.coin, least.coin),
            height: between(most.height, least.height)
        }
    })
    return [most, ...smaller]
}

/** R-4.6.2 In px. */
export function priceTabBox(price: number, size: PriceTabSize): RectangleDimensions {
    return {
        width: size.coin + priceCount(price).length * DigitWidth * size.font + TabSpare,
        height: size.height
    }
}

/**
 * Two tabs meet when they share more than this each way: the error of a place in floating point.
 */
const Hair = 0.01

/** R-1.2.3 The print lies on its side, turned `turn` degrees about its centre. */
export function uprightBox(box: BoundingBox, turn: number): BoundingBox {
    const dx = box.x + box.width / 2 - GuildBox.width / 2
    const dy = box.y + box.height / 2 - GuildBox.height / 2
    const [x, y] = turn > 0 ? [-dy, dx] : [dy, -dx]
    return {
        x: GuildBox.height / 2 + x - box.height / 2,
        y: GuildBox.width / 2 + y - box.width / 2,
        width: box.height,
        height: box.width
    }
}

export function tabBox(piece: BoundingBox, tab: RectangleDimensions, side: TabSide, gap: number) {
    const centreX = piece.x + piece.width / 2 - tab.width / 2
    const centreY = piece.y + piece.height / 2 - tab.height / 2
    switch (side) {
        case 'foot':
            return { x: centreX, y: piece.y + piece.height - tab.height, ...tab }
        case 'right':
            return { x: piece.x + piece.width + gap, y: centreY, ...tab }
        case 'left':
            return { x: piece.x - gap - tab.width, y: centreY, ...tab }
        case 'below':
            return { x: centreX, y: piece.y + piece.height + gap, ...tab }
        case 'above':
            return { x: centreX, y: piece.y - gap - tab.height, ...tab }
    }
}

/** R-3.16.3 In px. */
export interface FeastTabSize extends RectangleDimensions {
    readonly marker: number
    readonly barrel: number
}

/** In px. */
export const FeastTabRoom = { gap: 5, side: 11 } as const

function feastTabOf(height: number): FeastTabSize {
    const marker = height - 12
    const barrel = height - 10
    const { gap, side } = FeastTabRoom
    return { width: marker + gap + barrel + 2 * side, height, marker, barrel }
}

export const FeastTabs = { desk: feastTabOf(38), phone: feastTabOf(30) } as const

/** In px. */
const FeastTabOff = 1
/** In px. */
const FeastTabsApart = 4

/** From the corner of its board, in px as the player reads it. */
export interface FeastStripBox {
    readonly id: string
    readonly box: BoundingBox
}

/** R-3.16.3 From the board's corner, in px. */
export function feastTabPlaces(
    strips: readonly FeastStripBox[],
    board: RectangleDimensions,
    phone: boolean
): ReadonlyMap<string, BoundingBox> {
    const { width, height } = phone ? FeastTabs.phone : FeastTabs.desk
    const middle = ({ box }: FeastStripBox) => box.x + box.width / 2
    if (!phone) {
        return new Map(
            strips.map((strip) => [
                strip.id,
                {
                    x:
                        middle(strip) > board.width / 2
                            ? board.width + FeastTabOff
                            : -FeastTabOff - width,
                    y: strip.box.y + strip.box.height / 2 - height / 2,
                    width,
                    height
                }
            ])
        )
    }
    const places = new Map<string, BoundingBox>()
    const order = strips.toSorted((a, b) => middle(a) - middle(b))
    let from = 0
    order.forEach((strip, index) => {
        const after = (order.length - 1 - index) * (width + FeastTabsApart)
        const last = board.width - width - after
        const x = Math.max(from, Math.min(middle(strip) - width / 2, last))
        places.set(strip.id, { x, y: -height, width, height })
        from = x + width + FeastTabsApart
    })
    return places
}

export interface TabbedPiece {
    readonly id: string
    readonly box: BoundingBox
    readonly tab: RectangleDimensions
    readonly off?: number
}

export interface TabRoom {
    readonly clear: readonly BoundingBox[]
    readonly gap: number
    readonly within?: readonly BoundingBox[]
}

type PlacedTabs = ReadonlyMap<string, { readonly side: TabSide; readonly box: BoundingBox }>

function freeSides(
    piece: TabbedPiece,
    pieces: readonly TabbedPiece[],
    placed: PlacedTabs,
    { clear, gap }: TabRoom,
    frame?: BoundingBox
) {
    const others = [
        ...pieces.filter(({ id }) => id !== piece.id).map(({ box }) => box),
        ...clear,
        ...[...placed.values()].map(({ box }) => box)
    ]
    return PriceSides.map((side) => ({
        side,
        box: tabBox(piece.box, piece.tab, side, piece.off ?? gap)
    })).filter(
        ({ box }) =>
            (!frame || holds(frame, box)) &&
            others.every((other) => !meets(grownBy(box, gap), other, Hair))
    )
}

function allFree(
    pieces: readonly TabbedPiece[],
    room: TabRoom,
    frame?: BoundingBox,
    placed: PlacedTabs = new Map()
): PlacedTabs | undefined {
    const piece = pieces.find(({ id }) => !placed.has(id))
    if (!piece) {
        return placed
    }
    for (const spot of freeSides(piece, pieces, placed, room, frame)) {
        const all = allFree(pieces, room, frame, new Map([...placed, [piece.id, spot]]))
        if (all) {
            return all
        }
    }
    return undefined
}

const sidesIn = (placed: PlacedTabs): ReadonlyMap<string, TabSide> =>
    new Map([...placed].map(([id, { side }]) => [id, side]))

/** R-4.6.2 Undefined where the tabs can't all stand free. */
export function freeTabSides(
    pieces: readonly TabbedPiece[],
    room: TabRoom
): ReadonlyMap<string, TabSide> | undefined {
    for (const frame of room.within ?? [undefined]) {
        const placed = allFree(pieces, room, frame)
        if (placed) {
            return sidesIn(placed)
        }
    }
    return undefined
}

/** R-4.6.2 */
function crowdedSide(
    piece: TabbedPiece,
    pieces: readonly TabbedPiece[],
    placed: PlacedTabs,
    gap: number,
    frame?: BoundingBox
) {
    const middles = pieces
        .filter(({ id }) => id !== piece.id)
        .map(({ box }) => ({
            x: box.x + box.width / 2,
            y: box.y + box.height / 2,
            width: 0,
            height: 0
        }))
    const hidesNone = ({ box }: { readonly box: BoundingBox }) =>
        middles.every((middle) => !holds(box, middle))
    const foot = { side: 'foot' as const, box: tabBox(piece.box, piece.tab, 'foot', gap) }
    if (hidesNone(foot)) {
        return foot
    }
    const spots = PriceSides.map((side) => ({
        side,
        box: tabBox(piece.box, piece.tab, side, piece.off ?? gap)
    })).filter(hidesNone)
    const inFrame = spots.filter(({ box }) => !frame || holds(frame, box))
    const apart = inFrame.find(({ box }) =>
        [...placed.values()].every((other) => !meets(box, other.box, Hair))
    )
    return apart ?? inFrame[0] ?? spots[0] ?? foot
}

/** R-4.6.2 */
export function tabSidesOf(
    pieces: readonly TabbedPiece[],
    room: TabRoom
): ReadonlyMap<string, TabSide> {
    const free = freeTabSides(pieces, room)
    if (free) {
        return free
    }
    const placed = new Map<string, { readonly side: TabSide; readonly box: BoundingBox }>()
    const frame = room.within?.at(-1)
    for (const piece of pieces) {
        const [spot] = freeSides(piece, pieces, placed, room, frame)
        placed.set(piece.id, spot ?? crowdedSide(piece, pieces, placed, room.gap, frame))
    }
    return sidesIn(placed)
}

/** R-4.6.2 */
export function largestTabs<Size>(
    sizes: readonly [Size, ...Size[]],
    piecesAt: (size: Size) => readonly TabbedPiece[],
    room: TabRoom
): { readonly size: Size; readonly sides: ReadonlyMap<string, TabSide> } {
    for (const size of sizes) {
        const sides = freeTabSides(piecesAt(size), room)
        if (sides) {
            return { size, sides }
        }
    }
    const size = sizes[sizes.length - 1]
    return { size, sides: tabSidesOf(piecesAt(size), room) }
}
