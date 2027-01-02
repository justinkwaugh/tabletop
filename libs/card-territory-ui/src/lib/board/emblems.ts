import { isRoyalty, Major, majorOf, suitOf } from '@tabletop/card-territory'
import { type SuitIcon, suitIcon } from './icons.js'
import { drawnAsMajor } from './cardRules.js'
import { squareness } from './geometry.js'

// The minimal faces' emblems: bold flat silhouettes, as a print-and-play deck draws its cards,
// each in a 100-unit box centred on 50,50. A part is filled with the emblem's colour, or with the
// card's own where it is cut out of another (`cut`), or drawn as a line `stroke` wide. On a filled
// ring, as royalty has, the two change places.

export type EmblemPart = {
    d: string
    cut?: boolean
    stroke?: number
    transform?: string
    // A coin's drawing's own paints, kept to be drawn without its colours.
    parts?: { fill?: string; stroke?: string; width: number }
}
export type Emblem = EmblemPart[]

const r = (value: number) => Math.round(value * 100) / 100

function circle(cx: number, cy: number, radius: number): string {
    return `M${r(cx - radius)} ${r(cy)} A${r(radius)} ${r(radius)} 0 1 0 ${r(cx + radius)} ${r(cy)} A${r(radius)} ${r(radius)} 0 1 0 ${r(cx - radius)} ${r(cy)} Z`
}

function ellipse(cx: number, cy: number, rx: number, ry: number): string {
    return `M${r(cx - rx)} ${r(cy)} A${r(rx)} ${r(ry)} 0 1 0 ${r(cx + rx)} ${r(cy)} A${r(rx)} ${r(ry)} 0 1 0 ${r(cx - rx)} ${r(cy)} Z`
}

function rect(x: number, y: number, width: number, height: number, round = 0): string {
    if (!round) return `M${x} ${y} H${x + width} V${y + height} H${x} Z`
    const k = Math.min(round, width / 2, height / 2)
    return (
        `M${x + k} ${y} H${x + width - k} A${k} ${k} 0 0 1 ${x + width} ${y + k} ` +
        `V${y + height - k} A${k} ${k} 0 0 1 ${x + width - k} ${y + height} ` +
        `H${x + k} A${k} ${k} 0 0 1 ${x} ${y + height - k} V${y + k} A${k} ${k} 0 0 1 ${x + k} ${y} Z`
    )
}

function polygon(points: [number, number][]): string {
    return `M${points.map(([x, y]) => `${r(x)} ${r(y)}`).join(' L')} Z`
}

// A point `radius` from `cx,cy` at `angle` degrees clockwise from straight up.
function at(cx: number, cy: number, radius: number, angle: number): [number, number] {
    const radians = (angle * Math.PI) / 180
    return [cx + radius * Math.sin(radians), cy - radius * Math.cos(radians)]
}

// A star of `points` points, one straight up.
function star(cx: number, cy: number, outer: number, inner: number, points: number): string {
    return polygon(
        Array.from({ length: points * 2 }, (_, index) =>
            at(cx, cy, index % 2 ? inner : outer, (index * 180) / points)
        )
    )
}

// What is left of one circle with another taken out of it, where they cross.
function crescent(
    cx: number,
    cy: number,
    radius: number,
    bx: number,
    by: number,
    bite: number
): string {
    const dx = bx - cx
    const dy = by - cy
    const d = Math.hypot(dx, dy)
    const along = (d * d + radius * radius - bite * bite) / (2 * d)
    const off = Math.sqrt(radius * radius - along * along)
    const mx = cx + (dx * along) / d
    const my = cy + (dy * along) / d
    const p1 = [mx + (dy * off) / d, my - (dx * off) / d]
    const p2 = [mx - (dy * off) / d, my + (dx * off) / d]
    return (
        `M${r(p1[0])} ${r(p1[1])} A${radius} ${radius} 0 1 0 ${r(p2[0])} ${r(p2[1])} ` +
        `A${bite} ${bite} 0 0 1 ${r(p1[0])} ${r(p1[1])} Z`
    )
}

// A five-pointed star drawn as one line through every other point, as a pentacle's is.
// Turned half round, it stands on one point, as the Devil's does.
function pentagram(cx: number, cy: number, radius: number, turn = 0): string {
    return polygon([0, 144, 288, 72, 216].map((angle) => at(cx, cy, radius, angle + turn)))
}

// The lines of a globe seen from a little above its equator, tipped `tilt` radians towards the
// eye: the parallels at `latitudes` and meridians at `longitudes`, in degrees, each as much of it
// as faces the eye.
function globeLines(
    cx: number,
    cy: number,
    radius: number,
    tilt: number,
    latitudes: number[],
    longitudes: number[]
): string {
    const project = (lat: number, lon: number) => {
        const phi = (lat * Math.PI) / 180
        const lambda = (lon * Math.PI) / 180
        const x = radius * Math.cos(phi) * Math.sin(lambda)
        const y =
            -radius *
            (Math.sin(phi) * Math.cos(tilt) - Math.cos(phi) * Math.cos(lambda) * Math.sin(tilt))
        const z = Math.sin(phi) * Math.sin(tilt) + Math.cos(phi) * Math.cos(lambda) * Math.cos(tilt)
        return { x: cx + x, y: cy + y, seen: z >= -1e-9 }
    }
    const trace = (points: { x: number; y: number; seen: boolean }[]) => {
        const seen = points.filter((point) => point.seen)
        return seen.length < 2
            ? ''
            : `M${seen.map((point) => `${r(point.x)} ${r(point.y)}`).join(' L')}`
    }
    const steps = Array.from({ length: 73 }, (_, index) => index * 5)
    return [
        ...latitudes.map((lat) => trace(steps.map((step) => project(lat, step - 180)))),
        ...longitudes.map((lon) => trace(steps.slice(0, 37).map((step) => project(step - 90, lon))))
    ]
        .filter(Boolean)
        .join(' ')
}

const line = (d: string, width: number): EmblemPart => ({ d, stroke: width })
const cut = (d: string): EmblemPart => ({ d, cut: true })

// A goblet: a deep bowl on a knotted stem and a spreading foot, its rim at `top`.
function goblet(cx: number, top: number, width: number): Emblem {
    const w = width / 2
    const u = width / 40
    return [
        {
            d:
                `M${r(cx - w)} ${r(top)} H${r(cx + w)} C${r(cx + w)} ${r(top + 24 * u)} ${r(cx + 8 * u)} ${r(top + 32 * u)} ${r(cx)} ${r(top + 32 * u)} ` +
                `C${r(cx - 8 * u)} ${r(top + 32 * u)} ${r(cx - w)} ${r(top + 24 * u)} ${r(cx - w)} ${r(top)} Z`
        },
        { d: rect(r(cx - 3.5 * u), r(top + 30 * u), r(7 * u), r(16 * u)) },
        { d: ellipse(cx, top + 38 * u, 5.5 * u, 3.2 * u) },
        {
            d:
                `M${r(cx - 15 * u)} ${r(top + 52 * u)} C${r(cx - 11 * u)} ${r(top + 46 * u)} ${r(cx - 5 * u)} ${r(top + 45 * u)} ${r(cx)} ${r(top + 45 * u)} ` +
                `C${r(cx + 5 * u)} ${r(top + 45 * u)} ${r(cx + 11 * u)} ${r(top + 46 * u)} ${r(cx + 15 * u)} ${r(top + 52 * u)} Z`
        }
    ]
}

function turned(emblem: Emblem, transform: string): Emblem {
    return emblem.map((part) => ({ ...part, transform }))
}

// Mirrored left for right about the middle of its 100-unit box.
function mirrored(emblem: Emblem): Emblem {
    return emblem.map((part) => ({
        ...part,
        transform: `translate(100 0) scale(-1 1) ${part.transform ?? ''}`.trim()
    }))
}

// A crown of three points, each tipped with a ball, `width` across and `height` tall from its
// foot at `base`.
function crown(cx: number, base: number, width: number, height: number): Emblem {
    const w = width / 2
    const ball = width * 0.075
    return [
        {
            d: polygon([
                [cx - w, base],
                [cx - w, base - height * 0.62],
                [cx - w / 2, base - height * 0.32],
                [cx, base - height * 0.86],
                [cx + w / 2, base - height * 0.32],
                [cx + w, base - height * 0.62],
                [cx + w, base]
            ])
        },
        { d: circle(cx - w, base - height * 0.62 - ball * 0.6, ball) },
        { d: circle(cx, base - height * 0.86 - ball * 0.6, ball * 1.1) },
        { d: circle(cx + w, base - height * 0.62 - ball * 0.6, ball) }
    ]
}

// A crown seen round, as one sits on a head: its band curving round the brow below five points,
// the middle one tallest, each tipped with a ball, and a line along the band's top.
function roundCrown(cx: number, base: number, width: number, height: number): Emblem {
    const w = width / 2
    const ball = width * 0.06
    const tips: [number, number][] = [
        [-1, 0.6],
        [-0.5, 0.8],
        [0, 0.94],
        [0.5, 0.8],
        [1, 0.6]
    ]
    const outline: [number, number][] = [[cx - w, base - height * 0.14]]
    tips.forEach(([x, up], index) => {
        outline.push([cx + x * w, base - up * height])
        if (index < tips.length - 1) outline.push([cx + (x + 0.25) * w, base - height * 0.4])
    })
    outline.push([cx + w, base - height * 0.14])
    const points = outline.map(([x, y]) => `${r(x)} ${r(y)}`).join(' L')
    return [
        {
            d: `M${points} Q${r(cx)} ${r(base + height * 0.14)} ${r(cx - w)} ${r(base - height * 0.14)} Z`
        },
        ...tips.map(([x, up]) => ({
            d: circle(cx + x * w, base - up * height - ball * 0.5, x === 0 ? ball * 1.2 : ball)
        })),
        {
            d: `M${r(cx - w * 0.92)} ${r(base - height * 0.36)} Q${r(cx)} ${r(base - height * 0.08)} ${r(cx + w * 0.92)} ${r(base - height * 0.36)}`,
            cut: true,
            stroke: height * 0.07
        }
    ]
}

// The same, outlined in the card's colour so that it stands clear of what it lies on.
function standingClear(emblem: Emblem, gap: number): Emblem {
    return [...emblem.map((part) => ({ ...part, cut: true, stroke: gap })), ...emblem]
}

// Royalty's crown, resting on its ring, its foot carried down into the ring where the ring
// curves away under its corners.
export const RING_CROWN: Emblem = [{ d: rect(33, 3, 34, 5) }, ...crown(50, 4, 34, 22)]

// A goat's head, horned and bearded, a pentagram standing on its point on its brow: the horns
// rise out of the crown of its head and sweep up and out.
function goat(): Emblem {
    return [
        { d: 'M47 30 C44 16 33 6 16 2 C23 10 26.5 21 27 35 C33 30 40 28.5 47 30 Z' },
        { d: 'M53 30 C56 16 67 6 84 2 C77 10 73.5 21 73 35 C67 30 60 28.5 53 30 Z' },
        { d: 'M33 40 C24 35 14 35 5 40 C13 46 23 48 33 46 Z' },
        { d: 'M67 40 C76 35 86 35 95 40 C87 46 77 48 67 46 Z' },
        {
            d: 'M27 33 C34 27 66 27 73 33 C72 45 67 54 61 63 C59 69 59 75 57 80 L53 93 L50 98 L47 93 L43 80 C41 75 41 69 39 63 C33 54 28 45 27 33 Z'
        },
        cut('M34 46 C37 43 43 43 47 48 C43 50 37 49 34 46 Z'),
        cut('M66 46 C63 43 57 43 53 48 C57 50 63 49 66 46 Z'),
        cut(ellipse(46.6, 74, 1.4, 2.4)),
        cut(ellipse(53.4, 74, 1.4, 2.4)),
        { d: 'M43.5 81 Q50 84.5 56.5 81', cut: true, stroke: 1.8 },
        { d: circle(50, 39, 6.4), cut: true, stroke: 1.3 },
        { d: pentagram(50, 39, 6.4, 180), cut: true, stroke: 1.3 }
    ]
}

// Venus or Mars, a crown seated on the head, worn at a jaunty tilt to the right.
// Venus, its stem running as far below its ring as Mars's arrow reaches, round tip and all, the
// cross bar a little way down it; both set a little high, to centre them crown to foot.
function venus(): Emblem {
    const head = 48
    const foot = head + 19.25
    const stem = 22 + 4.25
    const bar = foot + stem * 0.4
    return [
        line(circle(50, head, 15), 8.5),
        { d: rect(45.75, head + 14, 8.5, foot + stem - head - 14) },
        { d: rect(34, bar - 4, 32, 8) },
        ...seated(head)
    ]
}

// Mars pointing down, the arrow a chevron.
function mars(): Emblem {
    const head = 48
    const tip = head + 19.25 + 22
    return [
        line(circle(50, head, 15), 8.5),
        { d: rect(45.75, head + 14, 8.5, tip - 1 - head - 14) },
        line(`M37 ${tip - 13} L50 ${tip} L63 ${tip - 13}`, 8.5),
        ...seated(head)
    ]
}

function seated(head: number): Emblem {
    const brow = head - 12
    return turned(standingClear(roundCrown(56, brow, 34, 25), 4), `rotate(18 56 ${brow - 8})`)
}

// The ring royalty's emblem sits in.
export const RING = { radius: 45, width: 6.5 }

export const MAJOR_EMBLEMS: Record<Major, Emblem> = {
    // A jester's cap of three horns, a bell at each tip.
    [Major.Fool]: [
        { d: 'M31 70 C27 54 22 45 14 38 C30 39 41 50 45 68 Z' },
        { d: 'M39 68 C39 49 43 34 50 21 C57 34 61 49 61 68 Z' },
        { d: 'M69 70 C73 54 78 45 86 38 C70 39 59 50 55 68 Z' },
        { d: 'M27 64 H73 V79 C58 75 42 75 27 79 Z' },
        { d: circle(14, 37, 6) },
        { d: circle(50, 19, 6) },
        { d: circle(86, 37, 6) }
    ],
    // The lemniscate over the Magician's head.
    [Major.Magician]: [
        line(
            'M50 50 C61 34 86 32 86 50 C86 68 61 66 50 50 C39 34 14 32 14 50 C14 68 39 66 50 50 Z',
            10
        )
    ],
    // The triple moon: waxing, full and waning, as the High Priestess wears it, the crescents'
    // backs merging with the full moon.
    [Major.HighPriestess]: [
        { d: crescent(15, 50, 20, 6.5, 50, 18.3) },
        { d: circle(50, 50, 18.5) },
        { d: crescent(85, 50, 20, 93.5, 50, 18.3) }
    ],
    // Venus, as on the Empress's shield, a crown worn at a jaunty tilt to the right.
    [Major.Empress]: venus(),
    // Mars pointing down, a crown worn at a jaunty tilt to the right.
    [Major.Emperor]: mars(),
    // The papal cross, of three bars.
    [Major.Hierophant]: [
        { d: rect(45.5, 10, 9, 81) },
        { d: rect(37, 21, 26, 7.5) },
        { d: rect(30, 35, 40, 7.5) },
        { d: rect(23, 49, 54, 7.5) }
    ],
    [Major.Lovers]: [
        {
            d: 'M50 85 C29 69 14 56 14 39 C14 27 23 18 34 18 C41 18 47 22 50 29 C53 22 59 18 66 18 C77 18 86 27 86 39 C86 56 71 69 50 85 Z'
        }
    ],
    // A chariot seen from the side: its car on a spoked wheel, the pole reaching forward.
    [Major.Chariot]: [
        { d: rect(14, 22, 50, 6, 3) },
        { d: 'M20 26 H56 C71 26 80 38 80 56 H20 Z' },
        line('M78 54 L95 46', 5),
        cut(circle(46, 64, 25)),
        line(circle(46, 64, 19), 7),
        { d: circle(46, 64, 5.5) },
        line('M46 46 V82 M28 64 H64 M33.3 51.3 L58.7 76.7 M58.7 51.3 L33.3 76.7', 3.5)
    ],
    // A lion's face cut out of a ring of mane in spikes, its features drawn in it.
    [Major.Strength]: [
        { d: star(50, 52, 45, 33, 16) },
        cut(
            polygon([
                [50, 22],
                [68, 30],
                [73, 50],
                [63, 73],
                [50, 81],
                [37, 73],
                [27, 50],
                [32, 30]
            ])
        ),
        {
            d: polygon([
                [34, 44],
                [46, 48],
                [44, 53],
                [36, 50]
            ])
        },
        {
            d: polygon([
                [66, 44],
                [54, 48],
                [56, 53],
                [64, 50]
            ])
        },
        {
            d: polygon([
                [42, 58],
                [58, 58],
                [50, 67]
            ])
        },
        line('M50 66 V72 L44 76.5 M50 72 L56 76.5', 2.4)
    ],
    // The Hermit's lantern, its star lit inside.
    [Major.Hermit]: [
        line(circle(50, 9, 5.5), 4),
        { d: 'M30 28 L50 14 L70 28 Z' },
        { d: rect(33, 27, 34, 52, 3.5) },
        cut(rect(39, 33, 22, 40, 2.5)),
        { d: star(50, 53, 13, 5.6, 6) },
        { d: 'M28 78 H72 L66 90 H34 Z' }
    ],
    // A wheel of eight spokes.
    [Major.WheelOfFortune]: [
        line(circle(50, 50, 35), 8),
        { d: circle(50, 50, 10) },
        line(
            Array.from({ length: 8 }, (_, index) => {
                const [x1, y1] = at(50, 50, 9, index * 45)
                const [x2, y2] = at(50, 50, 35, index * 45)
                return `M${r(x1)} ${r(y1)} L${r(x2)} ${r(y2)}`
            }).join(' '),
            5
        )
    ],
    // Scales.
    [Major.Justice]: [
        { d: rect(46.5, 22, 7, 60) },
        { d: 'M28 88 C32 80 40 77 50 77 C60 77 68 80 72 88 Z' },
        { d: rect(16, 23, 68, 6, 3) },
        { d: circle(50, 20, 5.5) },
        line('M21 28 L11 57 M21 28 L31 57 M79 28 L69 57 M79 28 L89 57', 2.2),
        { d: 'M7 56 H35 C33 64 28 68 21 68 C14 68 9 64 7 56 Z' },
        { d: 'M65 56 H93 C91 64 86 68 79 68 C72 68 67 64 65 56 Z' }
    ],
    // The noose.
    [Major.HangedMan]: [
        { d: rect(46.5, 4, 7, 40) },
        { d: rect(43, 40, 14, 20, 3) },
        cut(rect(43, 45, 14, 1.8)),
        cut(rect(43, 50, 14, 1.8)),
        cut(rect(43, 55, 14, 1.8)),
        line(ellipse(50, 74, 12, 16), 6.5)
    ],
    // A skull.
    [Major.Death]: [
        { d: circle(50, 42, 30) },
        { d: rect(34, 52, 32, 32, 5) },
        cut(circle(38, 45, 8.5)),
        cut(circle(62, 45, 8.5)),
        cut('M50 56 L45 65 H55 Z'),
        cut(rect(42.5, 73, 2.6, 11)),
        cut(rect(48.7, 73, 2.6, 11)),
        cut(rect(54.9, 73, 2.6, 11))
    ],
    // One cup pouring into another, poured from the right, clear of the coins in the top left.
    [Major.Temperance]: mirrored([
        ...turned(goblet(30, 12, 30), 'rotate(62 30 31)'),
        ...goblet(68, 50, 30),
        line('M54 33 C61 38 66 45 67.5 56', 4)
    ]),
    // A goat's head, horned and bearded, a pentagram standing on its point on its brow.
    [Major.Devil]: goat(),
    // A tower, struck.
    [Major.Tower]: [
        {
            d: 'M31 90 V30 H29 V16 H38 V23 H45 V16 H55 V23 H62 V16 H71 V30 H69 V90 Z'
        },
        cut('M43 90 V78 A7 7 0 0 1 57 78 V90 Z'),
        cut(rect(46, 38, 8, 13, 4)),
        { d: 'M86 4 L72 24 H80 L68 42 L90 18 H81 L92 4 Z' }
    ],
    // A star of eight points.
    [Major.Star]: [{ d: star(50, 50, 40, 17, 8) }],
    // A crescent, the circle of its back centred.
    [Major.Moon]: [{ d: crescent(50, 50, 37, 66, 38, 31) }],
    // The sun and its rays.
    [Major.Sun]: [
        { d: circle(50, 50, 21) },
        {
            d: Array.from({ length: 12 }, (_, index) => {
                const a = at(50, 50, 41, index * 30)
                const b = at(50, 50, 26, index * 30 - 8)
                const c = at(50, 50, 26, index * 30 + 8)
                return polygon([a, b, c])
            }).join(' ')
        }
    ],
    // A herald's trumpet, its banner hanging.
    [Major.Judgement]: turned(
        [
            { d: rect(12, 46.5, 52, 7) },
            { d: 'M60 46.5 C70 45 78 39 88 28 V72 C78 61 70 55 60 53.5 Z' },
            { d: rect(8, 44, 6, 12, 2) },
            { d: 'M26 53 H50 V73 L38 66 L26 73 Z' }
        ],
        'rotate(-22 50 50)'
    ),
    // A globe, seen from a little above, its parallels curving round it.
    [Major.World]: [
        line(circle(50, 50, 36), 4.5),
        line(globeLines(50, 50, 36, 0.3, [50, 15, -25], [-50, 0, 50]), 2.6)
    ]
}

// How the minimal faces are drawn, as the view menu sets them.
export type MinimalStyle = {
    // Whether the suit's colour washes the card's pale parts (the view menu's Suit colors).
    colour: 'mono' | 'wash'
    // How far the wash goes from the pale parts' colour to the suit's.
    wash: number
    // The card dark and its emblem, number and name pale, a negative of the print-and-play deck's
    // (the view menu's Minimal faces: Dark), with a fine pale line round its edge setting it off
    // the table; a wash then colours the pale parts.
    negative: boolean
    // How far a pyramid alone on a card may stand aside from its emblem (and royalty's crown),
    // as a share of its size: none when 0.
    dodge: number
}

export const MINIMAL_STYLE: MinimalStyle = {
    colour: 'mono',
    wash: 0.36,
    negative: false,
    dodge: 0.45
}

// Where a minimal face's emblem stands on the upright card, centred on 0,0, y down: its centre's
// height and the size of its 100-unit box. On a square tile it is centred, midway between the
// numeral and the name, as large as leaves the largest (the Devil, Strength) clear of them and
// the coins.
export function emblemPlace(width: number, height: number): { y: number; size: number } {
    // Between the two on a card changing shape as it flies.
    const square = squareness(width, height)
    return { y: 4 * (1 - square), size: width * (0.84 - 0.224 * square) }
}

export type FaceBox = { left: number; right: number; top: number; bottom: number; weight: number }

// What tells each emblem apart, which a lone pyramid keeps off most, as left, top, right and
// bottom in its 100-unit box as drawn (grown, as MAJOR_SCALE and SUIT_SCALE grow it): chosen by
// eye from the whole sheet of them. The World has none; the middle of its globe stands for it.
type KeyBox = readonly [left: number, top: number, right: number, bottom: number]
const MAJOR_KEYS: Partial<Record<Major, readonly KeyBox[]>> = {
    [Major.Fool]: [[12, 12, 88, 62]],
    [Major.Magician]: [[8, 30, 92, 72]],
    [Major.HighPriestess]: [[8, 30, 92, 72]],
    // The crowns and the cross and arrow below them.
    [Major.Empress]: [
        [45, 0, 90, 36],
        [30, 70, 75, 100]
    ],
    [Major.Emperor]: [
        [48, 0, 95, 40],
        [30, 62, 80, 100]
    ],
    [Major.Hierophant]: [[25, 0, 95, 60]],
    [Major.Lovers]: [[10, 5, 92, 50]],
    [Major.Chariot]: [[15, 35, 100, 92]],
    [Major.Strength]: [[34, 35, 66, 88]],
    [Major.Hermit]: [[25, 35, 80, 100]],
    [Major.WheelOfFortune]: [[5, 8, 95, 58]],
    [Major.Justice]: [[0, 10, 100, 70]],
    [Major.HangedMan]: [[25, 35, 75, 88]],
    [Major.Death]: [[23, 36, 77, 99]],
    [Major.Temperance]: [[2, 25, 53, 70]],
    [Major.Devil]: [[32, 17, 81, 60]],
    [Major.Tower]: [[25, 0, 100, 52]],
    [Major.Star]: [[10, 5, 90, 50]],
    [Major.Moon]: [[20, 50, 95, 95]],
    [Major.Sun]: [[10, 5, 100, 58]],
    [Major.Judgement]: [[45, 10, 100, 80]]
}
// A suit's: its cup's bowl, its pentagram's middle, its sword's hilt, its rod's cut end and leaves.
const SUIT_KEYS: Record<SuitIcon, readonly KeyBox[]> = {
    cup: [[31, 6, 81, 63]],
    coin: [[36, 34, 74, 79]],
    sword: [[10, 40, 75, 100]],
    rod: [[10, 2, 85, 60]]
}

function keysOf(cardId: number): readonly KeyBox[] | undefined {
    const major = majorOf(cardId)
    if (major !== undefined) return MAJOR_KEYS[major]
    const suit = suitOf(cardId)
    return suit === undefined ? undefined : SUIT_KEYS[suitIcon(suit)]
}

// What tells a card's emblem apart, as chosen by eye before the /dodge page's circles: its key
// boxes, or the middle of an emblem without any.
export function emblemKeyBoxes(width: number, height: number, cardId: number): FaceBox[] {
    const { y, size } = emblemPlace(width, height)
    const key = size * 0.22
    const keys = keysOf(cardId)
    if (!keys?.length) return [{ left: -key, right: key, top: y - key, bottom: y + key, weight: 3 }]
    return keys.map(([left, top, right, bottom]) => ({
        left: ((left - 50) / 100) * size,
        right: ((right - 50) / 100) * size,
        top: y + ((top - 50) / 100) * size,
        bottom: y + ((bottom - 50) / 100) * size,
        weight: 3
    }))
}

// The upright card's parts a lone pyramid keeps off where it can, y down, each weighed by how
// much it tells the card: what tells the emblem apart (KeyBox) and royalty's crown most, then the
// number (a major's over its emblem, a minor's in its corners), then the rest of the emblem's
// middle.
// The numbers' parts grow with them (`numberSize`).
// `keys` false leaves out what tells the emblem apart, for the circles placed on the /dodge page
// (board/dodge.ts) to stand in for.
export function emblemBoxes(
    width: number,
    height: number,
    cardId: number,
    keys = true,
    numberSize = 1
): FaceBox[] {
    const grown = (numberSize - 1) * 14
    const { y, size } = emblemPlace(width, height)
    const middle = size * 0.36
    const boxes: FaceBox[] = [
        { left: -middle, right: middle, top: y - middle, bottom: y + middle, weight: 1 },
        ...(keys ? emblemKeyBoxes(width, height, cardId) : [])
    ]
    if (!drawnAsMajor(cardId)) {
        boxes.push(
            {
                left: width / 2 - 34 - grown,
                right: width / 2,
                top: -height / 2,
                bottom: -height / 2 + 36 + grown,
                weight: 1.5
            },
            {
                left: -width / 2,
                right: -width / 2 + 34 + grown,
                top: height / 2 - 36 - grown,
                bottom: height / 2,
                weight: 1.5
            }
        )
    } else {
        boxes.push({
            left: -width * 0.15 * numberSize,
            right: width * 0.15 * numberSize,
            top: -height / 2,
            bottom: -height / 2 + 30 + grown,
            weight: 1.5
        })
    }
    if (isRoyalty(cardId)) {
        const ringTop = y - size * 0.485
        boxes.push({
            left: -size * 0.2,
            right: size * 0.2,
            top: ringTop - size * 0.22,
            bottom: ringTop + size * 0.05,
            weight: 4
        })
    }
    return boxes
}

// The colours a minimal face takes: the coins' own, deepened to read as ink on the pale card (the
// coins' gold most), and the majors' plum, apart from every suit's (a violet washed much as the
// cups' blue).
export const MINIMAL_TINTS: Record<SuitIcon | 'major', string> = {
    cup: '#2a5fb8',
    rod: '#23803c',
    coin: '#a37c0a',
    sword: '#b8321f',
    major: '#9c3f86'
}

// How much larger than drawn each major's emblem is shown, so the slighter silhouettes fill about
// as much of the card as the rest; the largest (the Devil, Strength) are shown as drawn, and none
// grows past them.
export const MAJOR_SCALE: Partial<Record<Major, number>> = {
    [Major.Magician]: 1.1,
    [Major.Empress]: 1.1,
    [Major.Emperor]: 1.1,
    [Major.Hierophant]: 1.1,
    [Major.Lovers]: 1.12,
    [Major.Chariot]: 1.05,
    [Major.Hermit]: 1.05,
    [Major.WheelOfFortune]: 1.2,
    [Major.HangedMan]: 1.05,
    [Major.Death]: 1.18,
    [Major.Temperance]: 1.04,
    [Major.Tower]: 1.05,
    [Major.Star]: 1.05,
    [Major.Sun]: 1.1,
    [Major.World]: 1.15
}

// How much larger than drawn each suit's drawing is shown: the sword's tip and the rod's leaf as
// near royalty's ring as the pentagram's points, and the cup's rim, which nears the ring along its
// breadth, less.
export const SUIT_SCALE: Record<SuitIcon, number> = {
    cup: 1.296,
    coin: 1.365,
    sword: 1.379,
    rod: 1.4489
}
