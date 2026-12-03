import { assert } from '@tabletop/common'
import { FORT_WAYNE, HexKind, type MapHex } from '@tabletop/wabash-cannonball'
import { figureWidth } from '$lib/fonts/figureMetrics.js'
import { centredBaseline } from './boardGeometry.js'
import { ValueMark, type ValueItem } from './mapLabels.js'

// Every offset is from the hex's centre, in board units. A hex reads top to bottom: its coins,
// its value row, its railroad cubes.

// A square from its top-left corner.
export type Box = { x: number; y: number; size: number }
// A railroad cube: its square and the width of its edge.
export type CubeBox = Box & { edge: number }
// The reach of something printed on a hex.
export type Band = { x: number; y: number; width: number; height: number }
// A line of text on its baseline, compressed to `maxWidth` when longer.
export type TextLine = { y: number; size: number; maxWidth: number }

export type HexLayout = {
    // Only start cities, industrial cities, Chicago and Fort Wayne print their names.
    name?: TextLine
    // Every other city prints its name in its empty cube slot, until a railroad cube arrives.
    slotName?: TextLine
    // The value row's baseline, and its middle: left of the hex's when Fort Wayne carries the
    // Wabash tag.
    valueY: number
    valueX: number
    cubes: CubeBox[]
}

export const COIN = { y: -17.4, radius: 2.5, step: 6.2, edge: 1 }

// The value row's cubes with their value (a white cube, the development mark or the development
// cube), timber's blank ones, and the development mark's dashed outline.
export const VALUE_CUBE = {
    height: 10.5,
    top: -8.2,
    digitSize: 9,
    rx: 2,
    edge: 1.2,
    dashes: '2 1.3'
}
const VALUE_CUBE_WIDTH = { one: 11, two: 15 }
const VALUE_PAIR_OFFSET = 11
const ARROW = { text: '→', dy: -0.8, size: 9 }
const BLANK_CUBE = { size: 9, top: -7.5 }
// Timber's payment follows its blank cube after a small gap, the two centred on the row.
const PAYMENT = { gap: 1, size: 9 }

const CUBE_GAP = 1.6
export const CUBE_RX = 1.6

// Every name and figure on the map is set in the figures face, at 9 where there is room.

// Start cities: the railroad's short name over the city's name.
export const START_LABELS = {
    short: { y: -4, size: 9, maxWidth: 40 },
    name: { y: 6, size: 9, maxWidth: 40 }
} satisfies Record<string, TextLine>

// A named hex's name between its coins and its value row, clear of a pick's tag; a crowded
// one's row sits higher and leaves room for 6.5.
const NAME: Record<'roomy' | 'crowded', TextLine> = {
    roomy: { y: -6.5, size: 9, maxWidth: 40 },
    crowded: { y: -9.1, size: 6.5, maxWidth: 40 }
}

// A plain city's name in its empty cube slot, centred on the slot's middle, inside the city's
// cream centre.
const SLOT_NAME = { size: 9, maxWidth: 38 }

// Where the value row and the middle of the cubes sit: a crowded hex (four or five railroads)
// moves them up to make room for a second row of cubes.
const ROWS = {
    named: { roomy: { value: 4.5, cubes: 15.5 }, crowded: { value: 0.5, cubes: 12.5 } },
    plain: { roomy: { value: -1.5, cubes: 11 }, crowded: { value: -3.5, cubes: 10 } }
}
const CROWDED = 4
const MOST_RAILROADS = 5

// The small Wabash tag Fort Wayne carries until the Wabash opens: in the hex's right corner,
// at the end of its value row (moved left to make room), where a pick's tag at the top never
// covers it.
export const WABASH_TAG: Band & { size: number; rowShift: number } = {
    x: 16.6,
    y: -3.4,
    width: 6,
    height: 6.8,
    size: 5.6,
    rowShift: -2
}

// A pick's tag: over the coins at the top of the hex.
export const PICK_TAG = { y: -19.5, height: 11, size: 9.5, padding: 8, glyph: 5.6 }

// Text reach: its width from the figures face, ascenders 0.75 of its size up and descenders 0.2
// down.
const ASCENT = 0.75
const DESCENT = 0.2

export function isNamedHex(hex: MapHex): boolean {
    return (
        hex.kind === HexKind.StartCity ||
        hex.kind === HexKind.IndustrialCity ||
        hex.kind === HexKind.Chicago ||
        hex.id === FORT_WAYNE
    )
}

// Railroad cubes by how many share a hex: up to three in a row; four as two and two, five as
// three and two, smaller. Each count takes the largest size, up to 30% over its base (10.5 up to
// three, 9.5 for four, 8.6 for five), at which every cube clears the hex edge, the coins, the
// value row, a name and every other cube by a unit in every kind of hex that holds railroads.
// One and two grow the full 30%; three and four have no room to grow in a named hex, and keep
// their base; five grows a little. A grown cube takes a heavier edge.
const CUBE_ROWS: Record<number, { size: number; edge: number; rows: number[] }> = {
    1: { size: 13.65, edge: 1.3, rows: [1] },
    2: { size: 13.65, edge: 1.3, rows: [2] },
    3: { size: 10.5, edge: 1.1, rows: [3] },
    4: { size: 9.5, edge: 1.1, rows: [2, 2] },
    5: { size: 8.85, edge: 1.3, rows: [3, 2] }
}

function cubeBoxes(count: number, middle: number): CubeBox[] {
    assert(count <= MOST_RAILROADS, `No hex holds ${count} railroads`)
    if (count === 0) return []
    const { size, edge, rows } = CUBE_ROWS[count]
    const step = size + CUBE_GAP
    const centre = middle + (rows.length > 1 ? 1 : 0)
    return rows.flatMap((inRow, row) => {
        const width = inRow * size + (inRow - 1) * CUBE_GAP
        const y = centre + row * step - ((rows.length - 1) * step) / 2 - size / 2
        return Array.from({ length: inRow }, (_, index) => ({
            x: -width / 2 + index * step,
            y,
            size,
            edge
        }))
    })
}

export function hexLayout(hex: MapHex, cubeCount: number, wabashTag = false): HexLayout {
    assert(!wabashTag || hex.id === FORT_WAYNE, 'Only Fort Wayne carries the Wabash tag')
    if (hex.kind === HexKind.StartCity) {
        assert(cubeCount === 0, 'No railroad enters another railroad’s start city')
        return { name: START_LABELS.name, valueY: 0, valueX: 0, cubes: [] }
    }
    const crowded = cubeCount >= CROWDED ? 'crowded' : 'roomy'
    const named = isNamedHex(hex)
    const rows = ROWS[named ? 'named' : 'plain'][crowded]
    const slotName =
        hex.kind === HexKind.City && !named && cubeCount === 0
            ? { ...SLOT_NAME, y: centredBaseline(rows.cubes, SLOT_NAME.size) }
            : undefined
    return {
        name: named ? NAME[crowded] : undefined,
        slotName,
        valueY: rows.value,
        valueX: wabashTag ? WABASH_TAG.rowShift : 0,
        cubes: cubeBoxes(cubeCount, rows.cubes)
    }
}

export function coinCentres(count: number): number[] {
    return Array.from({ length: count }, (_, index) => (index - (count - 1) / 2) * COIN.step)
}

export function coinBand(count: number): Band {
    const reach = COIN.radius + COIN.edge / 2
    const half = ((count - 1) * COIN.step) / 2 + reach
    return { x: -half, y: COIN.y - reach, width: half * 2, height: reach * 2 }
}

export function cubeBand(box: Box): Band {
    return { x: box.x, y: box.y, width: box.size, height: box.size }
}

function textWidth(text: string, line: TextLine): number {
    return Math.min(figureWidth(text, line.size), line.maxWidth)
}

// Whether a line must be compressed to stay inside its hex.
export function squeezed(text: string, line: TextLine): number | undefined {
    return figureWidth(text, line.size) > line.maxWidth ? line.maxWidth : undefined
}

function textBand(text: string, x: number, line: Omit<TextLine, 'maxWidth'>): Band {
    const width = figureWidth(text, line.size)
    return {
        x: x - width / 2,
        y: line.y - ASCENT * line.size,
        width,
        height: (ASCENT + DESCENT) * line.size
    }
}

export function nameBand(text: string, line: TextLine): Band {
    const width = textWidth(text, line)
    return { ...textBand(text, 0, line), x: -width / 2, width }
}

// The value row as drawn: its cubes (white with the value now, the development mark with what
// development gives, the development cube on a developed hex, each blank on a timber) and its
// arrow or timber's payment.
export type ValueCube = {
    mark: ValueMark.Current | ValueMark.Development | ValueMark.Developed
    value?: number
    x: number
    y: number
    width: number
    height: number
}
export type ValueText = { text: string; x: number; y: number; size: number; payment: boolean }
export type ValueRowLayout = { cubes: ValueCube[]; texts: ValueText[] }

function valueCube(item: ValueItem, centre: number, y: number): ValueCube {
    assert(item.mark !== ValueMark.Payment, 'A payment is printed, not a cube')
    if (item.value === undefined) {
        return {
            mark: item.mark,
            x: centre - BLANK_CUBE.size / 2,
            y: y + BLANK_CUBE.top,
            width: BLANK_CUBE.size,
            height: BLANK_CUBE.size
        }
    }
    const width = item.value < 10 ? VALUE_CUBE_WIDTH.one : VALUE_CUBE_WIDTH.two
    return {
        mark: item.mark,
        value: item.value,
        x: centre - width / 2,
        y: y + VALUE_CUBE.top,
        width,
        height: VALUE_CUBE.height
    }
}

export function valueRowLayout(items: readonly ValueItem[], y: number, x = 0): ValueRowLayout {
    const [first, second] = items
    if (!first) return { cubes: [], texts: [] }
    if (!second) return { cubes: [valueCube(first, x, y)], texts: [] }
    if (second.mark === ValueMark.Payment) {
        const text = `${ARROW.text} $${second.value}`
        const width = figureWidth(text, PAYMENT.size)
        const left = x - (BLANK_CUBE.size + PAYMENT.gap + width) / 2
        return {
            cubes: [valueCube(first, left + BLANK_CUBE.size / 2, y)],
            texts: [
                {
                    text,
                    x: left + BLANK_CUBE.size + PAYMENT.gap + width / 2,
                    y,
                    size: PAYMENT.size,
                    payment: true
                }
            ]
        }
    }
    return {
        cubes: [
            valueCube(first, x - VALUE_PAIR_OFFSET, y),
            valueCube(second, x + VALUE_PAIR_OFFSET, y)
        ],
        texts: [{ text: ARROW.text, x, y: y + ARROW.dy, size: ARROW.size, payment: false }]
    }
}

function union(bands: Band[]): Band {
    const left = Math.min(...bands.map((band) => band.x))
    const top = Math.min(...bands.map((band) => band.y))
    const right = Math.max(...bands.map((band) => band.x + band.width))
    const bottom = Math.max(...bands.map((band) => band.y + band.height))
    return { x: left, y: top, width: right - left, height: bottom - top }
}

export function valueRowBand(items: readonly ValueItem[], y: number, x = 0): Band {
    const { cubes, texts } = valueRowLayout(items, y, x)
    return union([
        ...cubes.map(({ x, y, width, height }) => ({ x, y, width, height })),
        ...texts.map((text) => textBand(text.text, text.x, text))
    ])
}

export function pickTagWidth(tag: string): number {
    return PICK_TAG.padding + PICK_TAG.glyph * tag.length
}

export function pickTagBand(tag: string): Band {
    const width = pickTagWidth(tag)
    return { x: -width / 2, y: PICK_TAG.y - PICK_TAG.height / 2, width, height: PICK_TAG.height }
}
