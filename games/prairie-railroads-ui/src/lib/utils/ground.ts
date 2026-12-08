import type { BoundingBox } from '@tabletop/common'
import type { PrairieMap } from '@tabletop/prairie-railroads'
import {
    GRID_BAND,
    WESTERN_LETTER_HEIGHT,
    boardLayout,
    cityRadius,
    type BoardLayout
} from './boardLayout.js'
import { mapLabels, nameBox, type MapLabels } from './mapLabels.js'

// The ground under the Kansas map, in board units: the land, its neighbours, the rivers and the
// Flint Hills. The printed board has none of it, and nothing is traced: the board is close to true
// scale (its places fit real coordinates to about half a square), but not close enough for a pure
// projection to keep each river on the right side of each town. So each river is a line through
// points set beside the places it passes, on the side it really passes them (RIVER_SIDES), and its
// ends and the state lines come from that fit.

export type Xy = readonly [number, number]

// The ground runs this far past the board into the frame's margin: wide at the sides, narrow above
// and below.
export const GROUND_MARGIN: Readonly<{ x: number; y: number }> = { x: 44, y: 28 }

// How far the drawn lines run past the board, so they leave by the frame's edge at any view.
const BEYOND = { x: 160, y: 140 }

// The land's edges: the 40th parallel on the north, 102° W on the west, 37° N on the south and
// the straight state line south of Kansas City on the east.
export const LAND_EDGES: Readonly<{ west: number; north: number; east: number; south: number }> = {
    west: 76,
    north: 30,
    east: 1606,
    south: 862
}
// 100° W, the east edge of the strip south of Kansas with no state.
const NO_MANS_LAND_EAST = 470

// A river's weight: the Missouri, the main rivers, and the rest.
export enum RiverWeight {
    Missouri = 0,
    Main = 1,
    Minor = 2
}

type River = { weight: RiverWeight; points: readonly Xy[] }

function riverTable(width: number, height: number): Record<string, River> {
    const x0 = -BEYOND.x
    const y0 = -BEYOND.y
    const x1 = width + BEYOND.x
    const y1 = height + BEYOND.y
    return {
        // East of Troy, Atchison and Leavenworth, west of the start chips, turning east at Kansas
        // City between Leavenworth's chips and Kansas City's.
        Missouri: {
            weight: RiverWeight.Missouri,
            points: [
                [1560, y0],
                [1574, -60],
                [1590, 0],
                [1598, 34],
                [1605, 80],
                [1599, 126],
                [1607, 168],
                [1610, 206],
                [1604, 232],
                [1618, 242],
                [1660, 236],
                [1720, 246],
                [x1, 238]
            ]
        },
        Kansas: {
            weight: RiverWeight.Main,
            points: [
                [1110, 346],
                [1160, 336],
                [1205, 322],
                [1252, 318],
                [1310, 304],
                [1377, 278],
                [1440, 266],
                [1492, 262],
                [1560, 250],
                [1606, 240]
            ]
        },
        'Smoky Hill': {
            weight: RiverWeight.Main,
            points: [
                [x0, 330],
                [0, 334],
                [77, 338],
                [148, 336],
                [230, 352],
                [320, 388],
                [410, 372],
                [480, 362],
                [540, 372],
                [600, 384],
                [700, 381],
                [795, 402],
                [860, 386],
                [930, 350],
                [980, 324],
                [1046, 321],
                [1110, 346]
            ]
        },
        Republican: {
            weight: RiverWeight.Main,
            points: [
                [x0, -36],
                [200, -40],
                [600, -30],
                [820, -18],
                [878, 14],
                [884, 60],
                [888, 104],
                [894, 144],
                [948, 174],
                [990, 208],
                [1050, 248],
                [1104, 280],
                [1126, 312],
                [1118, 338],
                [1110, 346]
            ]
        },
        Arkansas: {
            weight: RiverWeight.Main,
            points: [
                [x0, 598],
                [0, 600],
                [79, 600],
                [184, 606],
                [270, 626],
                [346, 632],
                [410, 650],
                [473, 661],
                [540, 622],
                [600, 575],
                [660, 556],
                [737, 489],
                [785, 535],
                [835, 606],
                [889, 662],
                [897, 712],
                [920, 800],
                [1000, 813],
                [1030, 862],
                [1046, 920],
                [1060, y1]
            ]
        },
        Neosho: {
            weight: RiverWeight.Main,
            points: [
                [1036, 376],
                [1075, 394],
                [1140, 410],
                [1212, 430],
                [1262, 482],
                [1296, 560],
                [1340, 586],
                [1378, 598],
                [1366, 640],
                [1385, 702],
                [1430, 770],
                [1450, 822],
                [1458, 862],
                [1470, 940],
                [1480, y1]
            ]
        },
        'Big Blue': {
            weight: RiverWeight.Minor,
            points: [
                [1104, y0],
                [1100, 30],
                [1088, 70],
                [1074, 104],
                [1094, 152],
                [1150, 180],
                [1160, 232],
                [1166, 292],
                [1172, 330]
            ]
        },
        Solomon: {
            weight: RiverWeight.Minor,
            points: [
                [300, 242],
                [420, 250],
                [524, 241],
                [640, 230],
                [749, 211],
                [775, 258],
                [817, 281],
                [860, 282],
                [905, 276],
                [955, 284],
                [992, 300],
                [1016, 321]
            ]
        },
        Saline: {
            weight: RiverWeight.Minor,
            points: [
                [340, 296],
                [476, 289],
                [596, 308],
                [700, 300],
                [800, 302],
                [850, 306],
                [895, 304],
                [945, 298],
                [968, 328]
            ]
        },
        Verdigris: {
            weight: RiverWeight.Minor,
            points: [
                [1195, 590],
                [1236, 640],
                [1283, 690],
                [1320, 760],
                [1362, 822],
                [1366, 862],
                [1360, 940],
                [1356, y1]
            ]
        },
        Cimarron: {
            weight: RiverWeight.Minor,
            points: [
                [x0, 816],
                [0, 814],
                [82, 804],
                [150, 772],
                [217, 738],
                [275, 752],
                [333, 774],
                [370, 798],
                [392, 810],
                [424, 830],
                [490, 837],
                [555, 862],
                [600, 930],
                [640, y1]
            ]
        },
        'South Fork': {
            weight: RiverWeight.Minor,
            points: [
                [x0, 112],
                [0, 106],
                [74, 100],
                [165, 89],
                [230, 62],
                [262, 30],
                [300, -20],
                [330, -38]
            ]
        }
    }
}

// Which side of a place a river passes: north or south where it crosses the place's column, east
// or west where it crosses the place's row, a corner for the river's nearest point, or between two
// places (it crosses the straight line joining them).
export type RiverSide =
    | { place: string; side: 'north' | 'south' | 'east' | 'west' }
    | { place: string; side: 'north-east' | 'north-west' | 'south-east' | 'south-west' }
    | { place: string; side: 'between'; other: string }

export const RIVER_SIDES: Readonly<Record<string, readonly RiverSide[]>> = {
    Missouri: [
        { place: 'troy', side: 'east' },
        { place: 'atchison', side: 'east' },
        { place: 'leavenworth', side: 'east' }
    ],
    Kansas: [
        { place: 'topeka', side: 'north' },
        { place: 'lawrence', side: 'north' },
        { place: 'kansas-city', side: 'north' }
    ],
    'Smoky Hill': [
        { place: 'sharon-springs', side: 'south' },
        { place: 'oakley', side: 'south' },
        { place: 'wakeeney', side: 'south' },
        { place: 'russell', side: 'south' },
        { place: 'ellsworth', side: 'south' },
        { place: 'abilene', side: 'south' }
    ],
    Republican: [
        { place: 'mankato', side: 'east' },
        { place: 'concordia', side: 'north' },
        { place: 'clay-center', side: 'west' },
        { place: 'junction-city', side: 'east' }
    ],
    Arkansas: [
        { place: 'syracuse', side: 'south' },
        { place: 'garden-city', side: 'south' },
        { place: 'dodge-city', side: 'south' },
        { place: 'larned', side: 'between', other: 'kinsley' },
        { place: 'great-bend', side: 'south' },
        { place: 'hutchinson', side: 'south' },
        { place: 'wichita', side: 'west' },
        { place: 'wellington', side: 'between', other: 'winfield' }
    ],
    Neosho: [
        { place: 'emporia', side: 'north-east' },
        { place: 'iola', side: 'west' },
        { place: 'erie', side: 'west' }
    ],
    'Big Blue': [
        { place: 'marysville', side: 'east' },
        { place: 'manhattan', side: 'east' }
    ],
    Solomon: [
        { place: 'osborne', side: 'south' },
        { place: 'beloit', side: 'south' }
    ],
    Saline: [{ place: 'lincoln', side: 'north' }],
    Verdigris: [
        { place: 'fredonia', side: 'east' },
        { place: 'coffeyville', side: 'west' }
    ],
    Cimarron: [
        { place: 'liberal', side: 'north-east' },
        { place: 'meade', side: 'south' },
        { place: 'ashland', side: 'south' }
    ],
    'South Fork': [{ place: 'st-francis', side: 'south' }]
}

// The Flint Hills: a band from Manhattan south past Fredonia into the Osage country, drawn as
// short strokes either side of this ridge line.
const FLINT_RIDGE: readonly Xy[] = [
    [1166, 160],
    [1132, 260],
    [1108, 380],
    [1112, 500],
    [1136, 620],
    [1160, 740],
    [1176, 862],
    [1186, 960]
]
const FLINT_HALF_WIDTH = 50
// One stroke every so far along the ridge and across it; thinner towards the band's edges.
const HACHURE_STEP_ALONG = 11
const HACHURE_STEP_ACROSS = 10
const HACHURE_LENGTH = 6
// Hill strokes keep this clear of a place's icon, a place's name and a segment.
const HACHURE_PLACE_ROOM = 9
const HACHURE_NAME_ROOM = 4
const HACHURE_LINK_ROOM = 6

// The river lines' widths by weight, each thinner than a link (2.2), so a river stays a background
// detail; and the lining strokes alongside, on the Missouri only: three, each further out and
// fainter.
export const RIVER_WIDTH: Readonly<Record<RiverWeight, number>> = {
    [RiverWeight.Missouri]: 2.1,
    [RiverWeight.Main]: 1.9,
    [RiverWeight.Minor]: 1.3
}
const LINING_COUNT: Readonly<Record<RiverWeight, number>> = {
    [RiverWeight.Missouri]: 3,
    [RiverWeight.Main]: 0,
    [RiverWeight.Minor]: 0
}
const LINING_GAP = 2.1
// A drawn river is sampled about this often along each stretch between its points.
const RIVER_SAMPLE_SPACING = 13

const round = (n: number) => Math.round(n * 10) / 10

/** A Catmull-Rom curve through the points, sampled `per` times between each pair. */
export function smooth(points: readonly Xy[], per: number | ((a: Xy, b: Xy) => number)): Xy[] {
    const padded = [points[0], ...points, points[points.length - 1]]
    const out: Xy[] = []
    for (let i = 1; i < padded.length - 2; i++) {
        const [p0, p1, p2, p3] = [padded[i - 1], padded[i], padded[i + 1], padded[i + 2]]
        const n = typeof per === 'number' ? per : per(p1, p2)
        for (let k = 0; k < n; k++) {
            const t = k / n
            const at = (j: 0 | 1) =>
                0.5 *
                (2 * p1[j] +
                    (-p0[j] + p2[j]) * t +
                    (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t +
                    (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t * t * t)
            out.push([at(0), at(1)])
        }
    }
    out.push(points[points.length - 1])
    return out
}

// The polyline moved sideways by d, positive to the right of travel.
function offset(line: readonly Xy[], d: number): Xy[] {
    return line.map((point, i) => {
        const a = line[Math.max(0, i - 1)]
        const b = line[Math.min(line.length - 1, i + 1)]
        const dx = b[0] - a[0]
        const dy = b[1] - a[1]
        const n = Math.hypot(dx, dy) || 1
        return [point[0] - (dy / n) * d, point[1] + (dx / n) * d]
    })
}

// Path data for a polyline: its first point, then each step relative to the last, to a tenth of a
// unit, measured from the rounded points so the steps never drift.
function pathOf(line: readonly Xy[]): string {
    const rounded = line.map(([x, y]): Xy => [round(x), round(y)])
    const steps = rounded
        .slice(1)
        .map(([x, y], i) => `${round(x - rounded[i][0])} ${round(y - rounded[i][1])}`)
    return `M${rounded[0][0]} ${rounded[0][1]}l${steps.join(' ')}`
}

export function distanceToSegment(p: Xy, a: Xy, b: Xy): number {
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const t = Math.max(
        0,
        Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))
    )
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}

export function distanceToLine(p: Xy, line: readonly Xy[]): number {
    let least = Infinity
    for (let i = 0; i < line.length - 1; i++) {
        least = Math.min(least, distanceToSegment(p, line[i], line[i + 1]))
    }
    return least
}

// ---------- names ----------

export enum NameKind {
    State = 'state',
    SmallState = 'small-state',
    River = 'river',
    SmallRiver = 'small-river',
    Feature = 'feature'
}

// Neighbours in spaced Libre Baskerville capitals; rivers in Libre Baskerville Italic; FLINT HILLS
// in spaced italic capitals.
export const NAME_STYLE: Readonly<
    Record<NameKind, { size: number; spacing: number; caps: boolean; italic: boolean }>
> = {
    [NameKind.State]: { size: 12.5, spacing: 4.2, caps: true, italic: false },
    [NameKind.SmallState]: { size: 10, spacing: 2.6, caps: true, italic: false },
    [NameKind.River]: { size: 11, spacing: 0.4, caps: false, italic: true },
    [NameKind.SmallRiver]: { size: 9.5, spacing: 0.3, caps: false, italic: true },
    [NameKind.Feature]: { size: 10, spacing: 2.6, caps: true, italic: true }
}

// A name along a line: its text, the line, where it would rather stand, and its kind.
const ALONG_NAMES: readonly (readonly [string, string, number, number, NameKind])[] = [
    ['Kansas R.', 'Kansas', 1430, 262, NameKind.River],
    ['Smoky Hill R.', 'Smoky Hill', 230, 352, NameKind.River],
    ['Arkansas R.', 'Arkansas', 250, 630, NameKind.River],
    ['Republican R.', 'Republican', 880, 110, NameKind.SmallRiver],
    ['Neosho R.', 'Neosho', 1280, 520, NameKind.River],
    ['Cimarron R.', 'Cimarron', 230, 846, NameKind.River],
    ['Verdigris R.', 'Verdigris', 1320, 770, NameKind.River],
    ['Solomon R.', 'Solomon', 600, 236, NameKind.SmallRiver],
    ['Saline R.', 'Saline', 540, 300, NameKind.SmallRiver],
    ['Flint Hills', 'flint', 1120, 440, NameKind.Feature]
]

// The names in the frame's margin: text, centre, rotation and kind.
const MARGIN_NAMES: readonly (readonly [string, number, number, number, NameKind])[] = [
    ['Nebraska', 560, -4, 0, NameKind.State],
    ['Colorado', -18, 450, -90, NameKind.State],
    ['Indian Territory', 1240, 914, 0, NameKind.State],
    ['No Man’s Land', 250, 913, 0, NameKind.SmallState],
    ['Missouri', 1706, 600, 90, NameKind.State],
    ['Missouri R.', 1700, 140, 90, NameKind.River]
]

// A name keeps clear of a place's icon by this much. A name in Kansas keeps a ring's width clear
// of every segment where its line has room, and this narrower room where it has not (FLINT HILLS,
// which lies across the band's segments, and the Verdigris among the south-east's).
const NAME_PLACE_ROOM = 7
export const NAME_LINK_ROOM = 8
export const NARROW_LINK_ROOM = 3

export type Obstacle = { kind: string; id: string; polygon: readonly Xy[] }

export type GeographyName = {
    // As drawn: capitals for the neighbours and the Flint Hills.
    text: string
    x: number
    y: number
    rotation: number
    kind: NameKind
    // Along a line inside the board, with a halo of the land under it.
    inside: boolean
    // How far it keeps clear of every segment.
    linkRoom: number
    // Its outline, from its glyphs' measured widths with a margin.
    polygon: readonly Xy[]
}

// Libre Baskerville's advance widths, in hundredths of an em, regular and italic, for the
// characters the names use (measured from the title's own font files).
const GLYPH_CHARACTERS = ' .\u2019ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const GLYPH_WIDTHS: Readonly<Record<'regular' | 'italic', readonly number[]>> = {
    regular: [
        29, 27, 25, 77, 77, 80, 88, 73, 67, 87, 93, 42, 39, 78, 73, 109, 90, 95, 69, 95, 79, 65, 80,
        86, 78, 118, 82, 73, 77, 55, 65, 54, 68, 57, 41, 60, 69, 34, 30, 62, 33, 107, 69, 65, 68,
        65, 48, 45, 38, 67, 61, 85, 61, 64, 56
    ],
    italic: [
        28, 26, 25, 76, 74, 73, 84, 74, 66, 81, 91, 42, 54, 83, 70, 102, 84, 82, 67, 83, 76, 60, 78,
        81, 75, 106, 78, 69, 67, 57, 53, 44, 60, 46, 33, 55, 57, 34, 30, 51, 31, 87, 63, 52, 56, 54,
        46, 38, 37, 59, 58, 85, 58, 52, 52
    ]
}
// The widest glyph, for a character not in the table, and a margin over the measured advances.
const WIDEST_GLYPH = 118
const WIDTH_MARGIN = 1.05

export function estimatedWidth(text: string, kind: NameKind): number {
    const style = NAME_STYLE[kind]
    const widths = GLYPH_WIDTHS[style.italic ? 'italic' : 'regular']
    const advance = [...text].reduce((sum, character) => {
        const index = GLYPH_CHARACTERS.indexOf(character)
        return sum + (index < 0 ? WIDEST_GLYPH : widths[index])
    }, 0)
    return ((advance / 100) * style.size + text.length * style.spacing) * WIDTH_MARGIN
}

// The outline of a name centred at (x, y) on its baseline, turned by its rotation, grown by pad.
export function namePolygon(
    name: Pick<GeographyName, 'text' | 'x' | 'y' | 'rotation' | 'kind'>,
    pad = 0
): Xy[] {
    const style = NAME_STYLE[name.kind]
    const w = estimatedWidth(name.text, name.kind) + 2 * pad
    const h = style.size * (style.caps ? 0.78 : 0.95) + pad
    const a = (name.rotation * Math.PI) / 180
    const c = Math.cos(a)
    const s = Math.sin(a)
    const corners: Xy[] = [
        [-w / 2, -h],
        [w / 2, -h],
        [w / 2, h * 0.25 + pad],
        [-w / 2, h * 0.25 + pad]
    ]
    return corners.map(([u, v]) => [name.x + u * c - v * s, name.y + u * s + v * c])
}

function geographyName(
    text: string,
    x: number,
    y: number,
    rotation: number,
    kind: NameKind,
    inside: boolean,
    linkRoom = 0
): GeographyName {
    const drawn = NAME_STYLE[kind].caps ? text.toUpperCase() : text
    const name = { text: drawn, x, y, rotation, kind }
    return { ...name, inside, linkRoom, polygon: namePolygon(name) }
}

// A line as chords of every other sample, as a name's clearance from another river reads it.
function chords(line: readonly Xy[]): (readonly Xy[])[] {
    const out: (readonly Xy[])[] = []
    for (let i = 0; i < line.length - 1; i += 2) {
        out.push([line[i], line[Math.min(line.length - 1, i + 2)]])
    }
    return out
}

/** True when two convex outlines (or an outline and a line segment) overlap: no axis of either
 * separates them. */
export function overlaps(a: readonly Xy[], b: readonly Xy[]): boolean {
    for (const shape of [a, b]) {
        for (let i = 0; i < shape.length; i++) {
            const [x1, y1] = shape[i]
            const [x2, y2] = shape[(i + 1) % shape.length]
            const nx = y2 - y1
            const ny = x1 - x2
            if (nx === 0 && ny === 0) continue
            const pa = a.map(([x, y]) => x * nx + y * ny)
            const pb = b.map(([x, y]) => x * nx + y * ny)
            if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) {
                return false
            }
        }
    }
    return true
}

export type LiningPath = { d: string; width: number; opacity: number }
export type RiverPaths = { weight: RiverWeight; centre: string; linings: LiningPath[] }

// The ground for one map, worked out once from its static data.
export class Ground {
    // The ground's full extent, to the frame's outer edge.
    readonly extent: { x: number; y: number; width: number; height: number }
    // Every river as the line it is drawn along.
    readonly rivers: Readonly<Record<string, { weight: RiverWeight; line: readonly Xy[] }>>
    readonly land: string
    // One path per weight for the river lines, and one per lining stroke.
    readonly riverPaths: readonly RiverPaths[]
    readonly stateLines: string
    readonly hachure: string
    readonly hachureStrokes: number
    // What a geography name may not cover, and the segments it keeps clear of.
    readonly obstacles: readonly Obstacle[]
    readonly linkLines: readonly (readonly Xy[])[]
    // The geography names: the rivers' and the Flint Hills' along their lines inside the board,
    // then the neighbours' in the margin.
    readonly names: readonly GeographyName[]

    constructor(
        private readonly map: PrairieMap,
        private readonly layout: BoardLayout,
        private readonly labels: MapLabels
    ) {
        this.extent = {
            x: -GROUND_MARGIN.x,
            y: -GROUND_MARGIN.y,
            width: layout.width + 2 * GROUND_MARGIN.x,
            height: layout.height + 2 * GROUND_MARGIN.y
        }
        const table = riverTable(layout.width, layout.height)
        this.rivers = Object.fromEntries(
            Object.entries(table).map(([name, river]) => [
                name,
                {
                    weight: river.weight,
                    line: smooth(river.points, (a, b) =>
                        Math.max(
                            2,
                            Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / RIVER_SAMPLE_SPACING)
                        )
                    )
                }
            ])
        )
        this.land = this.landPath(this.rivers.Missouri.line)
        this.riverPaths = [RiverWeight.Missouri, RiverWeight.Main, RiverWeight.Minor].map(
            (weight) => this.pathsFor(weight)
        )
        const { west, south, east } = LAND_EDGES
        const below = layout.height + BEYOND.y
        this.stateLines = [
            `M${west} ${-BEYOND.y}V${LAND_EDGES.north}`,
            `M${west} ${south}V${below}`,
            `M${east} ${south}V${below}`,
            `M${NO_MANS_LAND_EAST} ${south}V${below}`,
            `M${-BEYOND.x} ${south}H${west}`
        ].join('')
        const strokes = this.scatterHachure()
        this.hachure = strokes.join('')
        this.hachureStrokes = strokes.length
        this.obstacles = this.findObstacles()
        this.linkLines = Object.values(this.layout.links).map(({ from, to }): readonly Xy[] => [
            [from.x, from.y],
            [to.x, to.y]
        ])
        this.names = [
            ...this.placeAlongLines(table),
            ...MARGIN_NAMES.map(([text, x, y, rotation, kind]) =>
                geographyName(text, x, y, rotation, kind, false)
            )
        ]
    }

    // What no geography name may cover: every place, place name, Western Build box with its
    // letter, start chip, the symbol key and the grid numbers.
    private findObstacles(): Obstacle[] {
        const box = (kind: string, id: string, b: BoundingBox): Obstacle => ({
            kind,
            id,
            polygon: [
                [b.x, b.y],
                [b.x + b.width, b.y],
                [b.x + b.width, b.y + b.height],
                [b.x, b.y + b.height]
            ]
        })
        return [
            ...this.map.cities.flatMap((city) => {
                const at = this.layout.cities[city.id]
                const half = cityRadius(city) + NAME_PLACE_ROOM
                return [
                    box('place', city.id, {
                        x: at.x - half,
                        y: at.y - half,
                        width: 2 * half,
                        height: 2 * half
                    }),
                    box('name', city.id, nameBox(city.name, this.labels.cityLabels[city.id]))
                ]
            }),
            ...this.layout.westernBoxes.map((w) =>
                box('W box', w.id, {
                    x: w.x,
                    y: w.y - WESTERN_LETTER_HEIGHT - 2,
                    width: w.width,
                    height: w.height + WESTERN_LETTER_HEIGHT + 2
                })
            ),
            ...this.layout.startChips.map((chip) =>
                box('chip', `${chip.cityId} ${chip.railroadId}`, chip)
            ),
            box('key', 'key', this.layout.keyBox),
            ...this.layout.numberedColumns.map((column) =>
                box('grid number', String(column), {
                    x: this.layout.columnX(column) - 4,
                    y: GRID_BAND + 11,
                    width: 8,
                    height: 11
                })
            )
        ]
    }

    // Slides each name along its line to the spot nearest the one it prefers that is clear of
    // every obstacle, every other river and every name placed before it, and a ring's width clear
    // of every segment; failing that, the narrower room clear of every segment.
    // Names are placed against each river sampled finer than it is drawn, eight times between
    // each pair of its points, for more spots to try.
    private placeAlongLines(table: Record<string, River>): GeographyName[] {
        const fine = Object.fromEntries(
            Object.entries(table).map(([name, river]) => [name, smooth(river.points, 8)])
        )
        const lines: Record<string, readonly Xy[]> = { ...fine, flint: smooth(FLINT_RIDGE, 8) }
        const placed: GeographyName[] = []
        for (const [text, lineName, preferX, preferY, kind] of ALONG_NAMES) {
            const line = lines[lineName]
            const style = NAME_STYLE[kind]
            const height = style.size * (style.caps ? 0.78 : 0.95)
            const clear = kind === NameKind.Feature ? 0 : 3.5
            const otherRivers = Object.entries(fine)
                .filter(([name]) => name !== lineName)
                .flatMap(([, line]) => chords(line))
            const sides =
                kind === NameKind.Feature
                    ? [-36, -24, -12, 0, 12, 24, 36]
                    : [-(clear + 0.25 * height + 1.6), clear + height + 1.6]
            let best: { score: number; name: GeographyName } | null = null
            for (const room of [NAME_LINK_ROOM, NARROW_LINK_ROOM]) {
                if (best) break
                for (let i = 1; i < line.length - 1; i++) {
                    const [x, y] = line[i]
                    if (x < 90 || x > 1590 || y < 40 || y > 852) continue
                    let angle =
                        (Math.atan2(
                            line[i + 1][1] - line[i - 1][1],
                            line[i + 1][0] - line[i - 1][0]
                        ) *
                            180) /
                        Math.PI
                    if (angle > 90) angle -= 180
                    if (angle <= -90) angle += 180
                    const r = (angle * Math.PI) / 180
                    for (const side of sides) {
                        const candidate = geographyName(
                            text,
                            Math.round(x - Math.sin(r) * side),
                            Math.round(y + Math.cos(r) * side),
                            Math.round(angle),
                            kind,
                            true,
                            room
                        )
                        const score = Math.hypot(candidate.x - preferX, candidate.y - preferY)
                        if (best && score >= best.score) continue
                        if (!this.fits(candidate, otherRivers, placed)) continue
                        best = { score, name: candidate }
                    }
                }
            }
            if (best) placed.push(best.name)
        }
        return placed
    }

    private fits(
        name: GeographyName,
        otherRivers: readonly (readonly Xy[])[],
        placed: readonly GeographyName[]
    ): boolean {
        const { polygon } = name
        return (
            polygon.every(([u, v]) => u >= 80 && u <= 1600 && v >= 36 && v <= 858) &&
            !this.obstacles.some((obstacle) => overlaps(polygon, obstacle.polygon)) &&
            !this.linkLines.some((link) => overlaps(namePolygon(name, name.linkRoom), link)) &&
            !otherRivers.some((chord) => overlaps(polygon, chord)) &&
            !placed.some((other) => overlaps(polygon, other.polygon))
        )
    }

    // Kansas: its straight edges, with the Missouri as the north end of its east edge down to
    // Kansas City.
    private landPath(missouri: readonly Xy[]): string {
        const { west, north, east, south } = LAND_EDGES
        const river = missouri.filter(([x, y]) => y >= north && y <= 240 && x < east + 9)
        const along = river.map(([x, y]) => `L${round(x)} ${round(y)}`).join('')
        return `M${west} ${north}L${round(river[0][0])} ${north}${along}L${east} 240L${east} ${south}L${west} ${south}Z`
    }

    private pathsFor(weight: RiverWeight): RiverPaths {
        const lines = Object.values(this.rivers)
            .filter((river) => river.weight === weight)
            .map((river) => river.line)
        const width = RIVER_WIDTH[weight]
        const linings: LiningPath[] = []
        for (let k = LINING_COUNT[weight]; k >= 1; k--) {
            const gap = width / 2 + LINING_GAP * k
            linings.push({
                d: lines
                    .flatMap((line) => [offset(line, gap), offset(line, -gap)].map(pathOf))
                    .join(''),
                width: round(1.05 - 0.18 * (k - 1)),
                opacity: round(1 - 0.22 * (k - 1))
            })
        }
        return { weight, centre: lines.map(pathOf).join(''), linings }
    }

    // Short strokes across the Flint Hills band, falling away from the ridge on each side and
    // sparser towards its edges; never on a place, a place's name or a segment. The scatter comes
    // from a fixed seed, so the band is drawn the same every time.
    private scatterHachure(): string[] {
        const ridge = smooth(FLINT_RIDGE, 12)
        let seed = 7
        const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
        const places = this.map.cities.map((city) => ({
            at: this.layout.cities[city.id],
            room: cityRadius(city) + 4 + HACHURE_PLACE_ROOM
        }))
        const names = this.map.cities.map((city) =>
            nameBox(city.name, this.labels.cityLabels[city.id])
        )
        const links = Object.values(this.layout.links).map(({ from, to }): [Xy, Xy] => [
            [from.x, from.y],
            [to.x, to.y]
        ])
        const clear = (x: number, y: number) =>
            places.every((place) => Math.hypot(place.at.x - x, place.at.y - y) >= place.room) &&
            names.every(
                (box) =>
                    x <= box.x - HACHURE_NAME_ROOM ||
                    x >= box.x + box.width + HACHURE_NAME_ROOM ||
                    y <= box.y - HACHURE_NAME_ROOM ||
                    y >= box.y + box.height + HACHURE_NAME_ROOM
            ) &&
            links.every(([a, b]) => distanceToSegment([x, y], a, b) >= HACHURE_LINK_ROOM)
        const strokes: string[] = []
        for (let i = 0; i < ridge.length - 1; i++) {
            const [ax, ay] = ridge[i]
            const [bx, by] = ridge[i + 1]
            const length = Math.hypot(bx - ax, by - ay)
            const ux = (bx - ax) / length
            const uy = (by - ay) / length
            for (let s = 0; s < length; s += HACHURE_STEP_ALONG) {
                for (let k = -FLINT_HALF_WIDTH; k <= FLINT_HALF_WIDTH; k += HACHURE_STEP_ACROSS) {
                    const edge = Math.abs(k) / FLINT_HALF_WIDTH
                    if (random() < edge * 0.85) continue
                    const x = ax + ux * s - uy * k + (random() - 0.5) * 2.4
                    const y = ay + uy * s + ux * k + (random() - 0.5) * 2.4
                    if (y > LAND_EDGES.south + 60 || !clear(x, y)) continue
                    const l = HACHURE_LENGTH * (1 - edge * 0.45)
                    const side = k < 0 ? -1 : 1
                    strokes.push(
                        `M${round(x)} ${round(y)}l${round(-uy * l * side)} ${round(ux * l * side)}`
                    )
                }
            }
        }
        return strokes
    }
}

const cache = new Map<PrairieMap, Ground>()

export function ground(map: PrairieMap): Ground {
    let found = cache.get(map)
    if (!found) {
        found = new Ground(map, boardLayout(map), mapLabels(map))
        cache.set(map, found)
    }
    return found
}

// The land's colour at x, for the halo of a name standing there: a flat mix of the wash's two
// ends rather than the wash itself, since a gradient under text is slow to repaint.
export function landHalo(x: number): string {
    const share = (x - LAND_EDGES.west) / (LAND_EDGES.east - LAND_EDGES.west)
    const east = Math.round(Math.min(1, Math.max(0, share)) * 100)
    return `color-mix(in srgb, var(--pr-ground-east) ${east}%, var(--pr-ground-west))`
}
