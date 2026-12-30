import { Suit } from '@tabletop/card-territory'
import { TRACED_STICKERS } from './tracedStickers.js'

// The four suit powers' drawings, by the tarot suit each belongs to.
export type SuitIcon = 'cup' | 'rod' | 'disc' | 'sword'

const SUIT_ICON: Record<Suit, SuitIcon> = {
    [Suit.Cups]: 'cup',
    [Suit.Rods]: 'rod',
    [Suit.Discs]: 'disc',
    [Suit.Swords]: 'sword'
}

export function suitIcon(suit: Suit): SuitIcon {
    return SUIT_ICON[suit]
}

// The suit colours the sticker sheet suggests pencilling in.
export const POWER_TINTS: Record<SuitIcon, string> = {
    cup: '#2f6fd0',
    rod: '#2e9a4a',
    disc: '#d6a514',
    sword: '#cc3a2c'
}

// What a coin shows: a power, or a marked version of a suit power as the stickers draw them: a
// cup or rod among pyramids (no limit of three), a cup with a question (from the deck), and
// a sword or disc ringed by arrows (from the discards). Each title says which its cards show.
export type CoinFace =
    | SuitIcon
    | 'any'
    | 'orientMinion'
    | 'orientTarget'
    | 'replace'
    | 'relocate'
    | 'trade'
    | 'recall'
    | 'refresh'
    | 'reveal'
    | 'copy'
    | 'cupUnlimited'
    | 'rodUnlimited'
    | 'cupFortune'
    | 'swordFromDiscard'
    | 'discFromDiscard'
    | 'wasteland'
    | 'destroySpace'
    // Zarcana's majors, as its rulebook's stickers draw them, where no other coin does what they
    // do: the suits' own drawings within them where the stickers have them.
    | 'playTwice'
    | 'drawWild'
    | 'resurrect'
    | 'drawAgain'
    | 'drawFour'
    | 'swordDemand'
    | 'rodTwice'
    | 'cupTwice'
    | 'swordTwice'
    | 'discUnlimited'
    | 'hiddenTerritory'
    | 'reorientNeighbours'
    | 'destroyTerritory'
    | 'transport'
    | 'buildFromHand'
    | 'mimicDiscard'
    | 'cupLimitless'
    | 'rodLimitless'

function isSuitIcon(face: CoinFace): face is SuitIcon {
    return face === 'cup' || face === 'rod' || face === 'disc' || face === 'sword'
}

// The colour a coin's drawing is pencilled in: its suit's, for a suit power however marked.
export function faceTint(face: CoinFace): string | undefined {
    switch (face) {
        case 'cupUnlimited':
        case 'cupFortune':
        case 'cupTwice':
        case 'cupLimitless':
            return POWER_TINTS.cup
        case 'rodUnlimited':
        case 'rodTwice':
        case 'rodLimitless':
            return POWER_TINTS.rod
        case 'swordFromDiscard':
        case 'swordTwice':
        case 'swordDemand':
            return POWER_TINTS.sword
        case 'discFromDiscard':
        case 'discUnlimited':
            return POWER_TINTS.disc
        default:
            return isSuitIcon(face) ? POWER_TINTS[face] : undefined
    }
}

// A drawing in a 24-unit box centred on 12,12, reaching nearly to a coin's ring at radius 12, in
// the sticker sheet's black outline: each part filled and stroked with `tint` (the coin's
// colour), `ink`, `paper` or a colour of its own. A `transform` places a part, as a smaller
// drawing laid into a larger one.
export type Paint = 'tint' | 'ink' | 'paper' | 'none' | (string & {})
export type IconPart = {
    d: string
    fill?: Paint
    stroke?: Paint
    width?: number
    transform?: string
}
export type IconDrawing = IconPart[]

export const INK = '#2a1f14'
export const PAPER = '#fbf6e9'
// One weight of line throughout, as fine as the cards' in the hand and the Fool's.
export const LINE = 0.8
// Every line in a coin's drawing is drawn at three quarters of the weight given here, chosen
// against the rest at card size: fine enough that small parts keep their definition.
export const LINE_SCALE = 0.75

const round = (value: number) => Math.round(value * 100) / 100

// A point `radius` from `cx,cy` at `angle` degrees clockwise from straight up.
function at(cx: number, cy: number, radius: number, angle: number) {
    const radians = (angle * Math.PI) / 180
    return { x: round(cx + radius * Math.sin(radians)), y: round(cy - radius * Math.cos(radians)) }
}

function circle(cx: number, cy: number, radius: number): string {
    return `M${cx - radius} ${cy} A${radius} ${radius} 0 1 0 ${cx + radius} ${cy} A${radius} ${radius} 0 1 0 ${cx - radius} ${cy} Z`
}

function roundRect(x: number, y: number, width: number, height: number, corner: number) {
    return (
        `M${x + corner} ${y} H${x + width - corner} Q${x + width} ${y} ${x + width} ${y + corner} ` +
        `V${y + height - corner} Q${x + width} ${y + height} ${x + width - corner} ${y + height} ` +
        `H${x + corner} Q${x} ${y + height} ${x} ${y + height - corner} V${y + corner} ` +
        `Q${x} ${y} ${x + corner} ${y} Z`
    )
}

// A five-pointed star drawn in one line, its points `radius` from the centre: filled, it is
// the star; stroked, its lines cross as the pentacle's do.
function pentagram(cx: number, cy: number, radius: number): string {
    const points = [0, 144, 288, 72, 216].map((angle) => at(cx, cy, radius, angle))
    return `M${points.map(({ x, y }) => `${x} ${y}`).join(' L')} Z`
}

// An arrow along a circle, clockwise from `from` to `to` degrees, with its head at `to`.
function arcArrow(
    cx: number,
    cy: number,
    radius: number,
    from: number,
    to: number,
    head = 2.6,
    weight = 1.2
) {
    const end = at(cx, cy, radius, to - (head * 0.35 * 180) / (Math.PI * radius))
    const start = at(cx, cy, radius, from)
    const large = (to - from + 360) % 360 > 180 ? 1 : 0
    const tip = at(cx, cy, radius, to + (head * 0.55 * 180) / (Math.PI * radius))
    const radians = (to * Math.PI) / 180
    // Out from the centre at the head, for the barbs either side.
    const out = { x: Math.sin(radians), y: -Math.cos(radians) }
    const base = at(cx, cy, radius, to - (head * 0.45 * 180) / (Math.PI * radius))
    const barb = head * 0.62
    return [
        {
            d: `M${start.x} ${start.y} A${radius} ${radius} 0 ${large} 1 ${end.x} ${end.y}`,
            stroke: 'ink',
            width: weight
        },
        {
            d:
                `M${tip.x} ${tip.y} L${round(base.x + out.x * barb)} ${round(base.y + out.y * barb)} ` +
                `L${round(base.x - out.x * barb)} ${round(base.y - out.y * barb)} Z`,
            fill: 'ink',
            stroke: 'ink',
            width: 0.6
        }
    ] satisfies IconPart[]
}

// A drawing made smaller and set elsewhere in another: scaled about the centre, then moved, its
// lines scaled with it so it keeps its definition.
function placed(drawing: IconDrawing, scale: number, dx = 0, dy = 0, tint?: string): IconDrawing {
    const transform = `translate(${round(12 + dx)} ${round(12 + dy)}) scale(${scale}) translate(-12 -12)`
    return drawing.map((part) => ({
        ...part,
        fill: part.fill === 'tint' && tint ? tint : part.fill,
        stroke: part.stroke === 'tint' && tint ? tint : part.stroke,
        width: part.width ?? LINE,
        transform: part.transform ? `${transform} ${part.transform}` : transform
    }))
}

const outlined = (d: string, fill: Paint = 'tint', width = LINE): IconPart => ({
    d,
    fill,
    stroke: 'ink',
    width
})

// A sticker's drawing as traced from the rulebook (scripts/trace-stickers.py), filled in ink: the
// stickers drawn in perspective, the table's cards lying back and the pyramids standing on them.
// The stickers' lines are finer than the coins' own and fade out at the size of a coin on the
// board, so each traced shape is edged in ink besides, thickening every line by about a fifth of
// a coin unit (less for the Hanged Man's fine hatching, which would clog). The width is in the
// trace's own units, some 170 to the coin's one, which the coin's line scale thins by a quarter.
const TRACED_WEIGHT = 40

function traced(name: keyof typeof TRACED_STICKERS, weight = TRACED_WEIGHT): IconPart {
    const { d, transform } = TRACED_STICKERS[name]
    return weight > 0
        ? { d, fill: 'ink', stroke: 'ink', width: weight, transform }
        : { d, fill: 'ink', transform }
}

// A chalice: a deep bowl with a rim, a knotted stem and a foot flaring out to its edge.
const CUP_BOWL = 'M6 3.8 H18 V5.8 C18 10.8 15.4 13.6 12 13.6 C8.6 13.6 6 10.8 6 5.8 Z'
const CUP: IconDrawing = [
    outlined('M11 13.2 H13 V17.8 H11 Z'),
    outlined(
        'M11 16.6 C11.1 18.6 9.8 19.8 7.6 20.4 V21.2 H16.4 V20.4 C14.2 19.8 12.9 18.6 13 16.6 Z'
    ),
    outlined(circle(12, 15.5, 1.5)),
    outlined(CUP_BOWL),
    { d: 'M6 6 H18', stroke: 'ink', width: LINE },
    { d: 'M15.9 7.8 C15.7 9.6 15 10.8 13.8 11.7', stroke: 'paper', width: 0.9 }
]

// A pentacle: a star whose points reach nearly to the coin's ring, its lines crossing.
const DISC: IconDrawing = [
    { d: pentagram(12, 12.4, 9.9), fill: 'tint' },
    { d: pentagram(12, 12.4, 9.9), stroke: 'ink', width: LINE }
]

// A sword as the stickers draw it: a leaf-shaped blade, a crossguard, a short grip and a round
// pommel. Upright, as within a ring of arrows; slanting up to the right on its own.
const SWORD_UPRIGHT: IconDrawing = [
    outlined('M11 15.4 H13 V19 H11 Z', 'ink'),
    outlined(circle(12, 20.4, 1.7), 'tint'),
    outlined('M12 2.4 C14 4.2 14.8 6.2 14.8 8.4 V15 H9.2 V8.4 C9.2 6.2 10 4.2 12 2.4 Z'),
    { d: 'M12 5.6 V14', stroke: 'ink', width: 0.6 },
    outlined(roundRect(6.9, 14.4, 10.2, 2.4, 1.1))
]
const SWORD: IconDrawing = SWORD_UPRIGHT.map((part) => ({
    ...part,
    transform: 'rotate(42 12 12)'
}))

// A gnarled stick of wood leaning back, traced from the sticker sheet: its outline with the knot
// on its side, the cut end, the grain down the shaded side, and two leaves at the side, one
// veined. Its sprig (the leaves and vein) is drawn first, behind the stick.
const ROD_LEAF_BEHIND =
    'M14.85 6.69 C15.10 6.60 16.09 6.26 16.34 6.17 C16.33 6.35 16.38 6.82 16.30 7.25 ' +
    'C16.22 7.68 16.07 8.31 15.87 8.74 C15.68 9.17 15.39 9.51 15.12 9.82 ' +
    'C14.84 10.12 14.50 10.38 14.22 10.57 C13.94 10.76 13.68 10.89 13.44 10.96 ' +
    'C13.19 11.04 12.85 11.03 12.73 11.04 C12.82 10.98 13.09 10.84 13.28 10.65 ' +
    'C13.47 10.46 13.65 10.24 13.87 9.88 C14.10 9.53 14.45 9.05 14.61 8.52 ' +
    'C14.77 7.98 14.81 6.99 14.85 6.69 Z'
const ROD_LEAF =
    'M12.73 11.04 C12.70 10.96 12.64 10.70 12.57 10.53 ' +
    'C12.51 10.36 12.40 10.22 12.34 10.02 C12.27 9.82 12.20 9.59 12.18 9.32 ' +
    'C12.16 9.04 12.17 8.69 12.20 8.37 C12.23 8.06 12.25 7.74 12.34 7.43 ' +
    'C12.43 7.12 12.60 6.75 12.75 6.49 C12.90 6.23 13.02 6.12 13.26 5.86 ' +
    'C13.50 5.61 14.04 5.11 14.20 4.96 C14.31 5.25 14.78 6.09 14.85 6.69 ' +
    'C14.92 7.28 14.77 7.98 14.61 8.52 C14.45 9.05 14.10 9.53 13.87 9.88 ' +
    'C13.65 10.24 13.47 10.46 13.28 10.65 C13.09 10.84 12.82 10.98 12.73 11.04 Z'
const ROD_VEIN =
    'M13.85 6.48 C13.78 6.67 13.53 7.20 13.43 7.62 C13.32 8.03 13.27 8.63 13.21 8.96 ' +
    'C13.15 9.28 13.11 9.41 13.04 9.59 C12.98 9.77 12.89 9.92 12.81 10.06 ' +
    'C12.73 10.20 12.61 10.36 12.57 10.41'
const ROD_EDGE =
    'M5.97 6.15 C5.89 5.96 5.86 5.72 5.90 5.50 C5.93 5.27 6.06 4.99 6.19 4.80 ' +
    'C6.32 4.61 6.43 4.47 6.68 4.37 C6.94 4.27 7.38 4.13 7.70 4.21 ' +
    'C8.03 4.29 8.31 4.62 8.61 4.84 C8.90 5.06 9.26 5.30 9.47 5.52 ' +
    'C9.68 5.73 9.74 5.87 9.88 6.15 C10.02 6.43 10.16 6.91 10.32 7.18 ' +
    'C10.48 7.45 10.69 7.53 10.85 7.78 C11.00 8.02 11.16 8.38 11.27 8.64 ' +
    'C11.38 8.90 11.39 9.11 11.50 9.33 C11.61 9.56 11.80 9.78 11.94 9.98 ' +
    'C12.09 10.19 12.23 10.39 12.36 10.57 C12.49 10.75 12.58 10.90 12.72 11.05 ' +
    'C12.87 11.20 13.06 11.28 13.21 11.47 C13.36 11.66 13.47 11.97 13.62 12.20 ' +
    'C13.76 12.43 13.91 12.66 14.06 12.85 C14.21 13.04 14.37 13.24 14.50 13.34 ' +
    'C14.64 13.44 14.75 13.37 14.88 13.44 C15.01 13.50 15.21 13.62 15.31 13.73 ' +
    'C15.40 13.83 15.46 13.96 15.44 14.05 C15.42 14.14 15.23 14.13 15.19 14.26 ' +
    'C15.15 14.39 15.17 14.67 15.20 14.83 C15.24 14.99 15.30 15.08 15.40 15.20 ' +
    'C15.50 15.33 15.63 15.43 15.80 15.56 C15.98 15.69 16.28 15.81 16.46 15.99 ' +
    'C16.65 16.17 16.80 16.45 16.91 16.65 C17.02 16.86 17.02 17.08 17.12 17.25 ' +
    'C17.21 17.42 17.39 17.51 17.49 17.67 C17.59 17.83 17.64 18.04 17.71 18.22 ' +
    'C17.77 18.39 17.87 18.56 17.88 18.71 C17.88 18.86 17.83 18.99 17.73 19.14 ' +
    'C17.64 19.30 17.50 19.49 17.32 19.63 C17.13 19.77 16.84 19.93 16.61 20.01 ' +
    'C16.37 20.08 16.10 20.11 15.91 20.07 C15.71 20.02 15.57 19.89 15.42 19.74 ' +
    'C15.27 19.59 15.17 19.35 15.03 19.16 C14.89 18.97 14.74 18.77 14.56 18.59 ' +
    'C14.38 18.42 14.13 18.28 13.94 18.11 C13.75 17.93 13.55 17.75 13.41 17.56 ' +
    'C13.26 17.37 13.21 17.18 13.09 16.95 C12.98 16.72 12.86 16.44 12.70 16.20 ' +
    'C12.54 15.96 12.31 15.72 12.11 15.51 C11.92 15.29 11.68 15.12 11.51 14.92 ' +
    'C11.33 14.73 11.22 14.51 11.06 14.32 C10.90 14.13 10.72 13.99 10.57 13.78 ' +
    'C10.42 13.57 10.28 13.32 10.16 13.08 C10.05 12.84 9.96 12.57 9.86 12.34 ' +
    'C9.77 12.11 9.71 11.91 9.61 11.69 C9.52 11.46 9.42 11.22 9.31 10.99 ' +
    'C9.20 10.76 9.10 10.56 8.94 10.30 C8.79 10.03 8.54 9.69 8.37 9.39 ' +
    'C8.21 9.09 8.11 8.79 7.95 8.52 C7.80 8.26 7.59 8.04 7.42 7.82 ' +
    'C7.25 7.60 7.11 7.41 6.94 7.22 C6.77 7.03 6.57 6.85 6.41 6.68 ' +
    'C6.25 6.50 6.06 6.35 5.97 6.15 Z'
const ROD_GRAIN =
    'M7.86 6.19 C7.94 6.30 8.15 6.60 8.29 6.83 C8.43 7.06 8.55 7.32 8.69 7.59 ' +
    'C8.83 7.86 9.01 8.15 9.13 8.43 C9.24 8.72 9.31 8.99 9.36 9.29 ' +
    'C9.42 9.59 9.41 9.97 9.48 10.21 C9.54 10.45 9.63 10.60 9.74 10.75 ' +
    'C9.86 10.90 10.02 10.94 10.17 11.09 C10.32 11.25 10.49 11.45 10.66 11.68 ' +
    'C10.84 11.91 11.02 12.19 11.22 12.47 C11.42 12.75 11.68 13.07 11.87 13.36 ' +
    'C12.06 13.65 12.20 13.91 12.36 14.22 C12.52 14.52 12.64 14.92 12.84 15.20 ' +
    'C13.04 15.48 13.31 15.68 13.55 15.91 C13.79 16.13 14.08 16.31 14.29 16.54 ' +
    'C14.50 16.78 14.63 17.07 14.80 17.32 C14.96 17.57 15.11 17.87 15.28 18.06 ' +
    'C15.46 18.26 15.68 18.32 15.86 18.50 C16.04 18.69 16.25 18.96 16.36 19.14 ' +
    'C16.46 19.33 16.45 19.51 16.48 19.63 C16.52 19.76 16.57 19.85 16.58 19.89'
const ROD_CUT =
    'M6.01 5.75 C5.94 5.52 6.21 5.05 6.39 4.81 C6.57 4.58 6.84 4.44 7.11 4.36 ' +
    'C7.38 4.29 7.82 4.23 8.00 4.36 C8.18 4.50 8.24 4.90 8.19 5.15 ' +
    'C8.13 5.39 7.90 5.66 7.67 5.83 C7.45 6.00 7.12 6.18 6.84 6.17 ' +
    'C6.56 6.16 6.09 5.98 6.01 5.75 Z'
// Its leaves at a line's weight, as the sticker draws them, its vein and grain as fine as the
// sword's ridge.
const ROD: IconDrawing = [
    outlined(ROD_LEAF_BEHIND),
    outlined(ROD_LEAF),
    { d: ROD_VEIN, stroke: 'ink', width: 0.6 },
    outlined(ROD_EDGE),
    { d: ROD_GRAIN, stroke: 'ink', width: 0.6 },
    outlined(ROD_CUT)
]
// How many of the rod's parts, drawn first, are its sprig.
export const ROD_SPRIG_PARTS = 3
// The rod on its coin: drawn larger, so it comes as near the coin's edge as the sword, its lines
// kept as fine.
const ROD_GROWN = 1.083
const ROD_COIN: IconDrawing = ROD.map((part) => ({
    ...part,
    width: (part.width ?? LINE) / ROD_GROWN,
    transform: `translate(12 12) scale(${ROD_GROWN}) translate(-12 -12)`
}))

// A card standing for one dealt: paper, outlined, its corners rounded.
// A small card's or pyramid's outline is finer, in proportion to its size, so it keeps its
// definition.
const lineFor = (size: number) => round(Math.min(LINE, size * 0.12))

const card = (x: number, y: number, width: number, height: number, transform?: string) => ({
    d: roundRect(x, y, width, height, Math.min(0.9, width * 0.2)),
    fill: 'paper',
    stroke: 'ink',
    width: lineFor(width * 1.4),
    transform
})

// A hand of cards fanned as the stickers draw them, measured from the High Priestess's: the
// front card, its centre at `x,y`, tipped 3 degrees to the left; `behind` cards each turned `step`
// degrees further on the front card's foot's far corner (8.4 there, 42 degrees from first to
// last) and moved over and up `shift` of the card's width (0.07 and 0.023 there; the smaller
// hands of Justice and Judgement step further and turn less), so their tops climb up and over to
// the right; the whole hand turned `turn` degrees.
const TIP = 3
const SMALL_HAND = { over: 0.17, up: 0.1 }

const fan = (
    x: number,
    y: number,
    width: number,
    height: number,
    behind: number,
    step: number,
    turn = 0,
    shift = { over: 0.07, up: 0.023 }
): IconPart[] => {
    const left = round(x - width / 2)
    const top = round(y - height / 2)
    const pivot = `${round(x + width / 2)} ${round(y + height / 2)}`
    const hand = turn ? `rotate(${turn} ${x} ${y}) ` : ''
    return Array.from({ length: behind + 1 }, (_, index) => behind - index).map((back) =>
        card(
            left,
            top,
            width,
            height,
            `${hand}translate(${round(back * width * shift.over)} ${round(-back * width * shift.up)}) ` +
                `rotate(${round(back * step - TIP)} ${pivot})`
        )
    )
}

// A pyramid as the stickers draw one: standing, or knocked over pointing right; open or solid.
const standing = (x: number, base: number, height: number, solid = false): IconPart => ({
    d: `M${round(x - height * 0.36)} ${base} L${x} ${round(base - height)} L${round(x + height * 0.36)} ${base} Z`,
    fill: solid ? 'ink' : 'paper',
    stroke: 'ink',
    width: lineFor(height)
})
// The same pyramid knocked over onto a face: its tip on the ground to the right, its base
// standing up at the left, no smaller than it stood.
const lying = (x: number, base: number, height: number, solid = false): IconPart => {
    const length = height * 1.063
    return {
        d: `M${x} ${base} L${round(x + length)} ${base} L${round(x + height * 0.244)} ${round(base - height * 0.677)} Z`,
        fill: solid ? 'ink' : 'paper',
        stroke: 'ink',
        width: lineFor(height)
    }
}

// A pyramid standing and the same knocked over beside it, a tight arrow from the one's tip
// over to the other's: turned over.
const orient = (solid: boolean): IconDrawing => [
    standing(6.6, 17.6, 8, solid),
    lying(11.3, 17.6, 8, solid),
    ...arcArrow(12.6, 10.4, 5.4, -55, 100, 2.8)
]

// An arrow bulging out from the coin's centre at `angle`: an arc of a circle smaller than the
// coin, `out` from its centre, so the arrow's ends curl in, as the stickers draw their arrows.
function bulgingArrow(angle: number, out: number, radius: number, span: number, head = 3) {
    const centre = at(12, 12, out, angle)
    return arcArrow(centre.x, centre.y, radius, angle - span / 2, angle + span / 2, head, 1.4)
}

// Three arrows chasing round, at the top and either side below, like the recycling sign: back
// from the discards, as the stickers draw it.
// Measured from the stickers' Tower, Star and Judgement: arcs of radius about 5.2 set 4.3 out,
// each in a band from 7.5 to 10 out from the centre; the bodies stand at about -3, 106 and 238
// degrees, so that with their heads carried on round the three stand upright.
const DISCARD_RING: IconPart[] = [-3, 106, 238].flatMap((angle) =>
    bulgingArrow(angle, 4.3, 5.2, 120)
)

const QUESTION: IconPart[] = [
    {
        d: 'M9.5 9.2 C9.5 7 10.7 5.8 12.3 5.8 C14 5.8 15.1 7 15.1 8.5 C15.1 10.8 12.3 11 12.3 13.8',
        stroke: 'ink',
        width: 2.2
    },
    { d: circle(12.3, 17, 1.35), fill: 'ink' }
]

// The question in paper, outlined in ink, small, centred at `x,y`: drawn first wide in ink, then
// narrower over it.
function questionOver(x: number, y: number): IconPart[] {
    return [QUESTION, QUESTION].flatMap((question, layer) =>
        question.map((part) => ({
            d: part.stroke ? part.d : circle(12.3, 17, layer === 0 ? 1.95 : 1.35),
            stroke: part.stroke ? (layer === 0 ? 'ink' : 'paper') : undefined,
            fill: part.fill ? (layer === 0 ? 'ink' : 'paper') : undefined,
            width: part.stroke ? (layer === 0 ? 3.9 : 2.4) : undefined,
            transform: `translate(${x} ${y}) scale(0.5) translate(-12.3 -11.4)`
        }))
    )
}

// Four small pyramids round a suit power: two open, two solid, as the Empress's and Emperor's
// stickers have them.
const AMONG_PYRAMIDS: IconPart[] = [
    standing(5.8, 10, 4.8),
    standing(18.2, 10, 4.8, true),
    standing(6.4, 18.2, 4.8, true),
    standing(17.6, 18.2, 4.8)
]

// A pair of wings, the left one; the right is its mirror.
const WING =
    'M10.6 10.6 C8.8 7.6 5.6 6.2 2.4 6.8 C2 7.6 2.6 8.4 3.6 8.6 C2.6 9 2.4 10 3.2 10.6 ' +
    'C4 10.8 4.8 10.6 5.2 10.4 C4.4 11 4.4 12 5.2 12.4 C5.8 12.6 6.6 12.4 7 12.2 ' +
    'C6.6 12.8 6.8 13.6 7.6 13.8 C8.6 13.9 9.8 13.6 10.8 13.4 Z'

// The rod with its sprig on its other side, lower down, the leaves hanging: the first of the
// Chariot's two rods, as the sticker draws them. The stick itself is the same.
const ROD_LEAVES_DOWN: IconDrawing = [
    ...ROD.slice(0, ROD_SPRIG_PARTS).map((part) => ({
        ...part,
        // Turned to hang from the stick's other side, and out from behind it.
        transform: 'translate(-0.7 0.35) rotate(180 11.8 11.3)'
    })),
    ...ROD.slice(ROD_SPRIG_PARTS)
]

// One of Death's two swords, turned `angle` degrees about a point near its tip, so the two cross
// high on their blades and their hilts spread wide apart at the foot, as the sticker crosses them.
function crossedSword(angle: number): IconDrawing {
    return turned(placed(SWORD_UPRIGHT, 0.8, 0, 0.8), angle, 12, 8)
}

// A drawing turned `angle` degrees about `x,y`.
function turned(drawing: IconDrawing, angle: number, x: number, y: number): IconDrawing {
    return drawing.map((part) => ({
        ...part,
        transform: `rotate(${angle} ${x} ${y})${part.transform ? ` ${part.transform}` : ''}`
    }))
}

// A mirror's frame standing, with a figure's head and shoulders within it, facing `facing` (1
// right, -1 left): the Doppelganger's two likenesses.
function likeness(x: number, facing: 1 | -1): IconPart[] {
    const at = (dx: number) => round(x + dx * facing)
    const head =
        `M${x} 8 C${at(1.8)} 8 ${at(2.4)} 9.1 ${at(2.2)} 10.4 L${at(2.8)} 11.3 L${at(2.1)} 11.5 ` +
        `C${at(2)} 12.6 ${at(1.1)} 13.2 ${x} 13 C${at(-1.7)} 13 ${at(-2.2)} 11.5 ${at(-2.2)} 10.4 ` +
        `C${at(-2.2)} 9.1 ${at(-1.5)} 8 ${x} 8 Z`
    return [
        {
            d: roundRect(round(x - 3.6), 5.4, 7.2, 13.2, 3.4),
            fill: 'paper',
            stroke: 'ink',
            width: LINE
        },
        outlined(head, '#cfc4b0'),
        outlined(
            `M${round(x - 3.2)} 18.2 C${round(x - 3)} 15.4 ${round(x - 1.8)} 14 ${x} 14 ` +
                `C${round(x + 1.8)} 14 ${round(x + 3)} 15.4 ${round(x + 3.2)} 18.2 Z`,
            '#cfc4b0'
        )
    ]
}

// The suits' drawings as the minimal faces draw them.
export const SUIT_ICONS: Record<SuitIcon, IconDrawing> = {
    cup: CUP,
    rod: ROD,
    disc: DISC,
    sword: SWORD
}

export const ICONS: Record<CoinFace, IconDrawing> = {
    cup: CUP,
    rod: ROD_COIN,
    disc: DISC,
    sword: SWORD,
    // Any suit: the four in the quarters of a cross.
    any: [
        { d: 'M4.6 4.6 L19.4 19.4 M19.4 4.6 L4.6 19.4', stroke: 'ink', width: LINE },
        ...placed(CUP, 0.36, 0, -6.4, POWER_TINTS.cup),
        ...placed(ROD, 0.36, 6.4, 0, POWER_TINTS.rod),
        ...placed(DISC, 0.36, 0, 6.4, POWER_TINTS.disc),
        ...placed(SWORD, 0.36, -6.4, 0, POWER_TINTS.sword)
    ],
    orientMinion: orient(false),
    // The Devil turns other pieces: the pyramids solid.
    orientTarget: orient(true),
    // The Hierophant: a solid pyramid for an open one.
    replace: [
        standing(6.8, 16.8, 9.6, true),
        standing(17.2, 16.8, 9.6),
        { d: 'M10.2 10.4 H12.8', stroke: 'ink', width: 1.3 },
        { d: 'M12.4 8.4 L14.4 10.4 L12.4 12.4 Z', fill: 'ink', stroke: 'ink', width: 0.6 }
    ],
    // The Hermit: a pyramid flying off on feathered wings, sent anywhere, tipped forward as it
    // goes.
    relocate: placed(
        [
            { ...outlined(WING, 'paper'), transform: 'rotate(16 12 12)' },
            {
                ...outlined(WING, 'paper'),
                transform: 'rotate(16 12 12) translate(24 0) scale(-1 1)'
            },
            {
                ...outlined('M12.4 3.6 L16.6 18.2 L13.6 19.4 Z', '#cfc4b0'),
                transform: 'rotate(16 12 12)'
            },
            {
                ...outlined('M12.4 3.6 L13.6 19.4 L7.6 18.4 Z', 'paper'),
                transform: 'rotate(16 12 12)'
            },
            { d: 'M2.8 17.6 H6 M4.2 20.2 H7.4', stroke: 'ink', width: LINE }
        ],
        0.96
    ),
    // Justice and the Hanged Man: two hands of cards changing places.
    trade: [
        ...fan(6.2, 10.4, 4, 5.6, 2, 5, -6, SMALL_HAND),
        ...fan(16.4, 15.6, 4, 5.6, 2, 5, 8, SMALL_HAND),
        ...bulgingArrow(18, 4.3, 5.2, 120),
        ...bulgingArrow(198, 4.3, 5.2, 120)
    ],
    // Judgement: as many cards back from the discards as a minion has pips, the arrows round.
    recall: [
        ...fan(9.2, 13.6, 4.2, 5.8, 2, 5, 0, SMALL_HAND),
        standing(16.2, 15.2, 5.2),
        ...DISCARD_RING
    ],
    // The High Priestess: a hand fanned out, to discard and draw again.
    refresh: fan(8.4, 12.8, 7.9, 11.4, 5, 8.4),
    // The Fool: a card turned over, unknown.
    reveal: [
        card(7, 4, 10, 16),
        ...QUESTION.map((part) => ({
            ...part,
            transform: 'translate(12 12) scale(0.78) translate(-12.3 -11.4)'
        }))
    ],
    // The World's chameleon, taking on another's powers: a high arched back, a casqued head and
    // bulging eye, its tail curled under the branch it grips.
    copy: [
        { d: 'M2.8 16.4 H15.4', stroke: 'ink', width: 1 },
        {
            d:
                'M16.6 12.6 C19.2 12.8 21 14.6 20.6 17 C20.2 19.2 17.8 19.8 16.8 18.6 C16 17.6 16.6 16.2 ' +
                '17.8 16.4 C18.6 16.6 18.8 17.6 18.2 18',
            stroke: 'ink',
            width: 1.1
        },
        { d: 'M7.4 13.6 L6.8 16.4 M13.8 14.8 L14.4 16.4', stroke: 'ink', width: 1 },
        outlined(
            'M3 11.8 L5.2 7.8 C5.8 6.8 7.2 6.6 8 7.4 C10 5.4 13.6 5.2 15.8 7.4 C17.4 9 17.8 11.6 ' +
                '16.8 13.4 C15.6 15 13 15.4 10.6 15 C8.6 14.6 7 13.8 6 12.8 C5 12.8 3.8 12.6 3 11.8 Z',
            '#b9d58c'
        ),
        { d: 'M9.6 8.4 C11.4 7.6 13.4 7.8 14.8 9', stroke: 'ink', width: 0.6 },
        { d: circle(6.4, 10.2, 1.45), fill: 'paper', stroke: 'ink', width: LINE },
        { d: circle(6.5, 10.2, 0.55), fill: 'ink' },
        { d: 'M3.4 11.9 C4.2 12.4 5 12.4 5.8 12.1', stroke: 'ink', width: 0.6 }
    ],
    cupUnlimited: [...placed(CUP, 0.54), ...AMONG_PYRAMIDS],
    rodUnlimited: [...placed(ROD, 0.56), ...AMONG_PYRAMIDS],
    // The Wheel of Fortune: a cup with a question, the new territory from the top of the pile.
    cupFortune: [
        ...CUP.filter((part) => part.stroke !== 'paper' && part.d !== 'M6 6 H18'),
        ...questionOver(12, 8.6)
    ],
    // Zarcana's Lovers: a pyramid of any size set down by a card, in the wasteland, marked by a
    // burst.
    wasteland: [traced('lovers')],
    // Zarcana's Hanged Man: the space destroyed, a mushroom cloud.
    destroySpace: [traced('hanged', 25)],
    swordFromDiscard: [...placed(SWORD_UPRIGHT, 0.64), ...DISCARD_RING],
    // The Fool: two cards turned over, unknown, played one after the other.
    playTwice: [traced('fool')],
    // Zarcana's Magician: a card drawn off the pile, then any of the four suits, set along the
    // coin's foot close to its rim, with the same gap from each outline to the next.
    drawWild: [
        ...placed([traced('drawing')], 0.64, -0.55, -4.12),
        ...placed(ROD, 0.36, -7.84, 4.39, POWER_TINTS.rod),
        ...placed(CUP, 0.348, -3.38, 5.81, POWER_TINTS.cup),
        ...placed(DISC, 0.324, 2.02, 6.8, POWER_TINTS.disc),
        ...turned(placed(SWORD, 0.372, 7.1, 3.76, POWER_TINTS.sword), -27, 19.1, 15.76)
    ],
    // Zarcana's Judgement: up to three cards back from the top of the discard pile, the arrows
    // round.
    resurrect: [traced('judgement')],
    // The High Priestess: two cards drawn off the pile, and the turn again, round its foot.
    drawAgain: [traced('priestess')],
    // The Star: four cards drawn off the pile.
    drawFour: [traced('star')],
    // The Emperor: a sword's attack, and cards demanded, up to three: the hand taking the card,
    // the sword over it.
    swordDemand: [traced('emperor'), ...placed(SWORD, 0.82, 3.8, 2.4)],
    // The Chariot: a rod twice, side by side, their leaves turned away from each other.
    rodTwice: [
        ...turned(placed(ROD_LEAVES_DOWN, 0.74, -2.6, 0.5), 12, 9.4, 12.5),
        ...turned(placed(ROD, 0.74, 2.6, -0.5), 12, 14.6, 11.5)
    ],
    // Strength: a cup twice.
    cupTwice: [...placed(CUP, 0.58, -3.4, -2.8), ...placed(CUP, 0.58, 3.4, 2.8)],
    // Death: a sword twice, crossed high on their blades, their hilts spread at the foot.
    swordTwice: [...crossedSword(33), ...crossedSword(-33)],
    // Temperance: built where the limits would bar it: three pyramids on a card, the pentacle
    // beside them, and the card laid under another's.
    discUnlimited: [traced('temperance'), ...placed(DISC, 0.4, 5, -5.4)],
    // The Wheel of Fortune: a territory laid hidden, a question on it.
    hiddenTerritory: [traced('wheel')],
    // The Devil: the pyramids of a space and the four beside it, each turned any way.
    reorientNeighbours: [traced('devil')],
    // The Tower: a territory struck down by lightning, whoever stands on it.
    destroyTerritory: [traced('tower')],
    // The Moon: a territory, with its pyramids, carried off from among the others.
    transport: [traced('moon')],
    // The Sun: a card from the hand laid as a territory.
    buildFromHand: [traced('sun')],
    // Zarcana's Empress: pyramids crowding a card, past the limit of three, and the cup.
    cupLimitless: [traced('empress'), ...placed(CUP, 0.42, 4.8, -4.6)],
    // Zarcana's Hermit: a pyramid gone anywhere beside it, the rod lying over them.
    rodLimitless: [traced('hermit'), ...turned(placed(ROD, 0.6, 1.6, -6), -32, 13.6, 6)],
    // The Doppelganger: a likeness in a mirror, the last card discarded taken on.
    mimicDiscard: [...likeness(7.8, 1), ...likeness(16.2, -1)],
    discFromDiscard: [...placed(DISC, 0.6), ...DISCARD_RING]
}
