import { JACK, KING, QUEEN, ZarkSuit } from '@tabletop/zark-city'
import { PIP_PATHS, type SuitInks } from './suits.js'

// The court cards, after the tarot's: no figures, but the suit's emblem (a falling star, a sword,
// a cup, a wand or a coin) under the headgear of its rank, the Jack's in laurels, the Queen's in a
// new moon and the King's on the sun. Drawn in a box COURT_BOX wide and tall, about CENTRE across.

export const COURT_BOX = { width: 200, height: 300, middle: { x: 100, y: 154 } }

type Ink = keyof SuitInks | 'card'
export type CourtShape = {
    d: string
    fill?: Ink
    stroke?: Ink
    strokeWidth?: number
    transform?: string
}

const CENTRE = 100
// Every rank's emblem is drawn alike, reaching 56 either way of the middle of its disc.

function filled(d: string, fill: Ink): CourtShape {
    return { d, fill }
}

function line(d: string, stroke: Ink, strokeWidth: number): CourtShape {
    return { d, stroke, strokeWidth }
}

function at(shape: CourtShape, x: number, y: number, scale = 1): CourtShape {
    return { ...shape, transform: `translate(${x} ${y}) scale(${scale})` }
}

function pip(suit: ZarkSuit, x: number, y: number, size: number, ink: Ink): CourtShape {
    return at(filled(PIP_PATHS[suit], ink), x, y, size)
}

function circle(x: number, y: number, radius: number): string {
    return `M${x - radius},${y}a${radius},${radius},0,1,1,${2 * radius},0a${radius},${radius},0,1,1,${-2 * radius},0Z`
}

function polar(y: number, radius: number, degrees: number): string {
    const angle = ((degrees - 90) * Math.PI) / 180
    return `${(CENTRE + radius * Math.cos(angle)).toFixed(1)},${(y + radius * Math.sin(angle)).toFixed(1)}`
}

type EmblemInks = { ink: Ink; ground: Ink }

function sword(y: number, { ink }: EmblemInks): CourtShape[] {
    return [
        pip(ZarkSuit.Spades, 0, y - 39, 34, ink),
        line(`M0,${y - 24}V${y - 1}`, ink, 5.8),
        line(`M-22,${y + 1}Q0,${y - 5} 22,${y + 1}`, ink, 6.4),
        filled(`M-7.4,${y + 6.5}H7.4V${y + 37}L0,${y + 56}L-7.4,${y + 37}Z`, ink)
    ]
}

function cup(y: number, { ink }: EmblemInks): CourtShape[] {
    return [
        pip(ZarkSuit.Hearts, 0, y - 33, 32, ink),
        filled(
            `M-26,${y - 10}H26C26,${y + 16} 13,${y + 25} 3.5,${y + 27}V${y + 40}` +
                `C5,${y + 45} 16,${y + 44} 17,${y + 50}H-17C-16,${y + 44} -5,${y + 45} -3.5,${y + 40}` +
                `V${y + 27}C-13,${y + 25} -26,${y + 16} -26,${y - 10}Z`,
            ink
        )
    ]
}

function wand(y: number, { ink }: EmblemInks): CourtShape[] {
    return [
        pip(ZarkSuit.Clubs, 0, y - 36, 40, ink),
        line(`M0,${y - 20}V${y + 56}`, ink, 5.8),
        filled(
            `M0,${y + 7.5}C4,${y - 6} 15,${y - 10.5} 23,${y - 9.5}C22,${y + 2} 14,${y + 9.5} 0,${y + 7.5}Z`,
            ink
        )
    ]
}

function coin(y: number, { ink, ground }: EmblemInks): CourtShape[] {
    return [
        filled(circle(0, y, 38), ink),
        line(circle(0, y, 30.5), ground, 2.8),
        pip(ZarkSuit.Diamonds, 0, y, 40, ground)
    ]
}

function fallingStar(y: number, { ink }: EmblemInks): CourtShape[] {
    const trail = (x: number, top: number, foot: number, half: number) =>
        filled(`M${x - half},${top}H${x + half}L${x},${foot}Z`, ink)
    return [
        pip(ZarkSuit.Stars, 0, y - 31, 49, ink),
        trail(0, y - 5, y + 56, 3.6),
        trail(-12.7, y - 6, y + 31, 3),
        trail(12.7, y - 6, y + 31, 3)
    ]
}

const EMBLEMS: Record<ZarkSuit, (y: number, inks: EmblemInks) => CourtShape[]> = {
    [ZarkSuit.Stars]: fallingStar,
    [ZarkSuit.Spades]: sword,
    [ZarkSuit.Hearts]: cup,
    [ZarkSuit.Clubs]: wand,
    [ZarkSuit.Diamonds]: coin
}

// An emblem's shapes, drawn about 0 across, stood in the middle of the card.
function emblem(suit: ZarkSuit, y: number, inks: EmblemInks): CourtShape[] {
    return EMBLEMS[suit](y, inks).map((shape) => ({
        ...shape,
        transform: `translate(${CENTRE} 0) ${shape.transform ?? ''}`.trim()
    }))
}

const CAP = 'M69,82C50,62 74,36 106,40C134,42 146,58 131,82Z'
const CAP_SHADE = 'M104,40C134,42 146,58 131,82H104C112,66 112,54 104,40Z'
const FEATHER = 'M120,50C117,28 134,6 160,2C166,26 150,48 126,56Z'
const QUILL = 'M126,51C131,35 141,20 154,10'

function cap(): CourtShape[] {
    const shapes: CourtShape[] = [
        filled(FEATHER, 'main'),
        line(QUILL, 'card', 2.4),
        { d: CAP, fill: 'main', stroke: 'card', strokeWidth: 3.4 },
        filled(CAP_SHADE, 'deep'),
        line('M68,82H133', 'card', 11),
        line('M69,85H132', 'main', 8)
    ]
    return shapes.map((shape) => at(shape, -6, 4))
}

function laurels(y: number): CourtShape[] {
    const RADIUS = 84
    const LEAF = 'M0,-16C9,-6 9,7 0,16C-9,7 -9,-6 0,-16Z'
    const stem = `M${CENTRE},${y + RADIUS}A${RADIUS},${RADIUS} 0 0 0 ${polar(y, RADIUS, 52)}`
    const leaves = Array.from({ length: 6 }, (_, index) => 66 + index * 19).flatMap(
        (degrees, index) =>
            [1, -1]
                .filter((side) => side > 0 || index < 5)
                .map((side) => ({
                    ...filled(LEAF, 'main'),
                    transform: `translate(${polar(y, RADIUS + 9 * side, degrees).replace(',', ' ')}) rotate(${degrees - 28 * side}) scale(0.74)`
                }))
    )
    const branch: CourtShape[] = [line(stem, 'main', 3), ...leaves]
    const mirrored = branch.map((shape) => ({
        ...shape,
        transform: `translate(${2 * CENTRE} 0) scale(-1 1) ${shape.transform ?? ''}`.trim()
    }))
    return [...branch, ...mirrored]
}

function jack(suit: ZarkSuit): CourtShape[] {
    const y = 184
    return [
        filled(circle(CENTRE, y, 66), 'tint'),
        ...laurels(y),
        ...cap(),
        ...emblem(suit, y, { ink: 'main', ground: 'tint' })
    ]
}

const CORONET =
    'M70,66C68,52 66,44 62,33C75,43 81,45 85,49C89,39 95,31 100,20C105,31 111,39 115,49C119,45 125,43 138,33C134,44 132,52 130,66Q100,57 70,66Z'
const CORONET_SHADE =
    'M100,20C105,31 111,39 115,49C119,45 125,43 138,33C134,44 132,52 130,66Q115,61 100,61Z'
const MOON = newMoon(186, 102, 87, 25)

// A disc of radius `outer` about y, less one of radius `inner` standing `above` it.
function newMoon(y: number, outer: number, inner: number, above: number): string {
    const rise = (above ** 2 + outer ** 2 - inner ** 2) / (2 * above)
    const half = Math.sqrt(outer ** 2 - rise ** 2)
    const [left, right, tip] = [CENTRE - half, CENTRE + half, y - rise].map((at) => at.toFixed(1))
    return `M${left},${tip}A${outer},${outer} 0 1 0 ${right},${tip}A${inner},${inner} 0 1 1 ${left},${tip}Z`
}

function queen(suit: ZarkSuit): CourtShape[] {
    const y = 169
    return [
        filled(circle(CENTRE, y, 66), 'tint'),
        filled(MOON, 'main'),
        filled(CORONET, 'main'),
        filled(CORONET_SHADE, 'deep'),
        filled(circle(62, 28, 6), 'main'),
        filled(circle(CENTRE, 14, 6), 'main'),
        filled(circle(138, 28, 6), 'deep'),
        line('M68,78Q100,69 132,78', 'main', 7),
        pip(suit, CENTRE, 47, 15, 'card'),
        ...emblem(suit, y, { ink: 'main', ground: 'tint' })
    ]
}

const CROWN = 'M70,68L62,26L85,46L100,12L115,46L138,26L130,68Q100,60 70,68Z'
const CROWN_SHADE = 'M100,12L115,46L138,26L130,68Q115,64 100,64Z'

// The sun's rays about y, long and short by turns, but for the one under the crown.
function rays(y: number): string {
    const COUNT = 24
    return Array.from({ length: COUNT - 1 }, (_, index) => index + 1)
        .map((index) => {
            const degrees = (index * 360) / COUNT
            const reach = index % 2 === 0 ? 104 : 90
            return `M${polar(y, 74, degrees - 3.6)}L${polar(y, reach, degrees)}L${polar(y, 74, degrees + 3.6)}Z`
        })
        .join('')
}

function king(suit: ZarkSuit): CourtShape[] {
    const y = 188
    return [
        filled(rays(y), 'main'),
        filled(circle(CENTRE, y, 70), 'main'),
        line(circle(CENTRE, y, 63), 'card', 1.8),
        filled(CROWN, 'main'),
        filled(CROWN_SHADE, 'deep'),
        line('M68,80Q100,71 132,80', 'main', 8),
        pip(suit, CENTRE, 51, 18, 'card'),
        ...emblem(suit, y, { ink: 'card', ground: 'main' })
    ]
}

const COURTS: Record<number, (suit: ZarkSuit) => CourtShape[]> = {
    [JACK]: jack,
    [QUEEN]: queen,
    [KING]: king
}

export function courtShapes(suit: ZarkSuit, rank: number): CourtShape[] {
    return COURTS[rank]?.(suit) ?? []
}
