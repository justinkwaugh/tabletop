import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import type { HydratedFeudumGameState, Landscape } from '@tabletop/feudum'
import { boardMarks, type BoardMarks } from '$lib/model/boardMarks.js'
import { boxAround, grownBy, holds, meets, middleOf, squareAround } from '$lib/model/boxes.js'
import {
    fillsOf,
    ScoreColumns,
    scoresIn,
    signedPoints,
    type DawnRecord,
    type Fill,
    type Score,
    type ScoreColumn,
    type ScorePlace
} from '$lib/model/dawnScores.js'
import { unionOfBoxes } from '$lib/model/packedChips.js'
import { placeInView, staysInView, type MapShown } from '$lib/model/stageView.js'
import {
    guildPoint,
    GuildScale,
    LandscapeSize,
    MapArea,
    RegionLabels,
    ServiceSpaces,
    spaceGeometry,
    TableArea,
    TrackDiscSize,
    trackPlace,
    westGuild
} from '$lib/utils/boardGeometry.js'
import { rankMarkerBox } from '$lib/utils/rankMarkers.js'

export type ScoreStepKind = ScoreColumn | 'fill'

export interface TabShape {
    readonly font: number
    readonly height: number
    readonly left: number
    readonly gap: number
    readonly right: number
    readonly picture: number
    /** R-6.2 Each disc of a set of three. */
    readonly three?: number
}

const TabShapes = {
    rank: {
        desk: { font: 16, height: 21, left: 4, picture: 13, gap: 3, right: 6 },
        phone: { font: 13, height: 16, left: 2, picture: 10, gap: 2, right: 4 }
    },
    place: {
        desk: { font: 18, height: 27, left: 5, picture: 13, gap: 4, right: 8 },
        phone: { font: 14, height: 19, left: 3, picture: 10, gap: 2, right: 5 }
    },
    fill: {
        desk: { font: 18, height: 27, left: 5, picture: 18, gap: 4, right: 8 },
        phone: { font: 14, height: 21, left: 3, picture: 15, gap: 2, right: 5 }
    },
    set: {
        desk: { font: 18, height: 33, left: 5, picture: 13, three: 25, gap: 4, right: 8 },
        phone: { font: 14, height: 25, left: 3, picture: 10, three: 19, gap: 2, right: 5 }
    },
    barrel: {
        desk: { font: 24, height: 42, left: 4, picture: 34, gap: 4, right: 9 },
        phone: { font: 18, height: 30, left: 3, picture: 24, gap: 3, right: 6 }
    }
} as const satisfies Record<string, Record<'desk' | 'phone', TabShape>>

export const stageTabShape = (phone: boolean, of: 'place' | 'set' | 'barrel' = 'place'): TabShape =>
    TabShapes[of][phone ? 'phone' : 'desk']

export const ThreeGap = 1
export const threeWidth = ({ three, gap }: TabShape): number =>
    three === undefined ? 0 : 3 * three + 2 * ThreeGap + gap

/** Of its type's size, how wide a digit or a sign is at most. */
const CharWidth = 0.64

export function tabWidth(shape: TabShape, text: string): number {
    const { font, left, picture, gap, right } = shape
    return left + picture + gap + threeWidth(shape) + text.length * CharWidth * font + right
}

export interface ScoreTab {
    readonly step: ScoreStepKind
    readonly of: { readonly playerId: string } | { readonly resource: Landscape['resource'] }
    readonly vp: number
    readonly text: string
    readonly shape: TabShape
    /** Board units for a px on screen. */
    readonly unit: number
    readonly box: BoundingBox
}

export interface TabGroup {
    readonly tabs: readonly ScoreTab[]
    readonly box: BoundingBox
    readonly scores: readonly Score[]
    readonly by?: BoundingBox
    readonly seen: BoundingBox
    readonly west: boolean
}

export interface ScoreStep {
    readonly step: ScoreStepKind
    readonly groups: readonly TabGroup[]
    /** R-4.12.1 Scored at no place the record names: in the table alone. */
    readonly unplaced: readonly Score[]
}

export interface TabTable {
    /** Px for each board unit. */
    readonly scale: number
    readonly phone: boolean
    readonly covered?: BoundingBox
    readonly shown?: MapShown
}

const Clear = 3
const Between = 3
/** In board units. */
const Near = 90
const Far = 260
/** In board units: past the zoom row, on the smallest table a desk draws. */
const FarBeside = 700
const Step = 5
const Turns = 24

const placeKey = (place: ScorePlace): string => {
    switch (place.at) {
        case 'rank': {
            return place.space.id
        }
        case 'landscape': {
            return place.spaceId
        }
        case 'region': {
            return place.region
        }
        case 'service': {
            return place.space
        }
    }
}

interface Spot {
    readonly out: number
    readonly down: number
    readonly far: number
}

interface Spots {
    readonly near: readonly Spot[]
    readonly all: readonly Spot[]
}

const nearestFirst = (spots: readonly Spot[]): Spots => {
    const all = spots.toSorted((a, b) => a.far - b.far)
    return { near: all.filter(({ far }) => far <= Near), all }
}

const RoundIt = nearestFirst([
    { out: 0, down: 0, far: 0 },
    ...Array.from({ length: Math.floor(Far / Step) }, (_, ring) =>
        Array.from({ length: Turns }, (_, turn) => {
            const side = (turn % 2 === 0 ? 1 : -1) * Math.ceil(turn / 2)
            const angle = (side * 2 * Math.PI) / Turns - Math.PI / 2
            const far = (ring + 1) * Step
            return { out: -far * Math.cos(angle), down: far * Math.sin(angle), far }
        })
    ).flat()
])

const BesideIt = nearestFirst(
    Array.from({ length: Math.floor(FarBeside / Step) }, (_, along) =>
        Array.from({ length: 7 }, (_, off) => {
            const down = (off % 2 === 0 ? 1 : -1) * Math.ceil(off / 2) * Step
            return { out: along * Step, down, far: along * Step + 4 * Math.abs(down) }
        })
    ).flat()
)

interface Standing {
    readonly by?: BoundingBox
    readonly within: BoundingBox
    readonly west: boolean
    readonly wish: Point
    readonly spots: Spots
}

function clearSpot(
    size: RectangleDimensions,
    { by, within, west, wish, spots }: Standing,
    { kept, spared }: BoardMarks,
    gap: number,
    { shown, first }: { readonly shown?: MapShown; readonly first?: Point } = {}
): Point {
    const placeAt = (at: Point) => ({ at, box: boxAround(at, size) })
    type Place = ReturnType<typeof placeAt>
    const isFree = ({ box }: Place) => {
        const clear = grownBy(box, gap)
        return holds(within, box) && !kept.some((mark) => meets(clear, mark))
    }
    const isBare = ({ box }: Place) => !spared.some((piece) => meets(box, piece))
    const findIn = (some: readonly Spot[], passes: (place: Place) => boolean) => {
        for (const { out, down } of some) {
            const place = placeAt({ x: west ? wish.x + out : wish.x - out, y: wish.y + down })
            if (passes(place)) {
                return place
            }
        }
        return undefined
    }
    const bareOf = (passes: (place: Place) => boolean) =>
        findIn(spots.near, (place) => passes(place) && isBare(place) && isFree(place))
    const near = (passes: (place: Place) => boolean) =>
        bareOf(passes) ?? findIn(spots.near, (place) => passes(place) && isFree(place))
    const any = (passes: (place: Place) => boolean) =>
        bareOf(passes) ?? findIn(spots.all, (place) => passes(place) && isFree(place))
    const stands = first ? placeAt(first) : (any(() => true) ?? placeAt(wish))
    return placeInView(stands, shown, by, near, any).at
}

interface Wanted {
    readonly step: ScoreStepKind
    readonly place: ScorePlace
    readonly tabs: readonly Pick<ScoreTab, 'of' | 'vp'>[]
    readonly scores: readonly Score[]
}

function wantedOf(step: ScoreColumn, scores: readonly Score[]): readonly Wanted[] {
    const wanted = new Map<string, Wanted>()
    for (const score of scores) {
        const { place, playerId, vp } = score
        if (!place) {
            continue
        }
        const key = placeKey(place)
        const before = wanted.get(key)
        wanted.set(key, {
            step,
            place,
            tabs: [...(before?.tabs ?? []), { of: { playerId }, vp }],
            scores: [...(before?.scores ?? []), score]
        })
    }
    return [...wanted.values()]
}

const filled = ({ spaceId, resource, added }: Fill): Wanted => ({
    step: 'fill',
    place: { at: 'landscape', spaceId },
    tabs: [{ of: { resource }, vp: added }],
    scores: []
})

function standing(place: ScorePlace, size: RectangleDimensions, gap: number): Standing {
    const over = (by: BoundingBox, within: BoundingBox) => {
        const { x } = middleOf(by)
        const wish = { x, y: by.y - gap - size.height / 2 }
        return { by, within, west: false, wish, spots: RoundIt }
    }
    switch (place.at) {
        case 'rank': {
            const { id, guild } = place.space
            const { x, y, width, height } = rankMarkerBox(id)
            const by = {
                ...guildPoint(guild, { x, y }),
                width: width * GuildScale,
                height: height * GuildScale
            }
            const west = westGuild(guild)
            const middle = middleOf(by)
            const out = by.width / 2 + gap + size.width / 2
            const wish = { x: west ? middle.x + out : middle.x - out, y: middle.y }
            return { by, within: TableArea, west, wish, spots: BesideIt }
        }
        case 'landscape': {
            const { landscape } = spaceGeometry(place.spaceId)
            return over(squareAround(landscape, LandscapeSize), MapArea)
        }
        case 'region': {
            return {
                within: MapArea,
                west: false,
                wish: RegionLabels[place.region],
                spots: RoundIt
            }
        }
        case 'service': {
            const at = trackPlace(ServiceSpaces, place.space)
            return over(squareAround(at, TrackDiscSize), MapArea)
        }
    }
}

const inARow = (count: number) => (count > 3 ? Math.ceil(count / 2) : count)

function groupOf(
    { step, place, tabs, scores }: Wanted,
    marks: BoardMarks,
    { scale, phone, shown }: TabTable,
    plain?: TabGroup
): TabGroup {
    const unit = 1 / scale
    const shape =
        TabShapes[step === 'ranks' ? 'rank' : step === 'fill' ? 'fill' : 'place'][
            phone ? 'phone' : 'desk'
        ]
    const texts = tabs.map(({ vp }) => signedPoints(vp))
    const width = Math.max(...texts.map((text) => tabWidth(shape, text))) * unit
    const height = shape.height * unit
    const gap = Between * unit
    const across = inARow(tabs.length)
    const rows = Math.ceil(tabs.length / across)
    const size = {
        width: across * (width + gap) - gap,
        height: rows * (height + gap) - gap
    }
    const stands = standing(place, size, Clear * unit)
    const { by, west } = stands
    const at = clearSpot(size, stands, marks, Clear * unit, {
        shown,
        first: plain && middleOf(plain.box)
    })
    const placed = tabs.map((tab, index): ScoreTab => {
        const row = Math.floor(index / across)
        const inRow = Math.min(across, tabs.length - row * across)
        const start = at.x - (inRow * (width + gap) - gap) / 2
        return {
            ...tab,
            step,
            text: texts[index],
            shape,
            unit,
            box: {
                x: start + (index % across) * (width + gap),
                y: at.y - size.height / 2 + row * (height + gap),
                width,
                height
            }
        }
    })
    const seen = unionOfBoxes([...placed.map(({ box }) => box), ...(by ? [by] : [])])
    return { tabs: placed, box: boxAround(at, size), scores, ...(by ? { by } : {}), seen, west }
}

/** A group moved to where the view shows it could otherwise take a later one's last room. */
function groupsOf(
    wanted: readonly Wanted[],
    marks: BoardMarks,
    { shown, ...noView }: TabTable,
    plain: readonly TabGroup[] = shown ? groupsOf(wanted, marks, noView) : []
): readonly TabGroup[] {
    const boxesOf = (some: readonly TabGroup[]) =>
        some.flatMap(({ tabs }) => tabs.map(({ box }) => box))
    const groups: TabGroup[] = []
    for (const [index, one] of wanted.entries()) {
        const first = plain.at(index)
        if (first && shown && staysInView(first.box, first.by, shown)) {
            groups.push(first)
            continue
        }
        const taken = [...boxesOf(groups), ...boxesOf(plain.slice(index + 1))]
        const kept = [...marks.kept, ...taken]
        groups.push(groupOf(one, { ...marks, kept }, { ...noView, shown }, first))
    }
    return groups
}

/** R-4.12.1 to R-4.12.3 */
export function scoreSteps(
    state: HydratedFeudumGameState,
    record: DawnRecord,
    table: TabTable
): readonly ScoreStep[] {
    const { kept, spared } = boardMarks(state)
    const marks = { kept: table.covered ? [...kept, table.covered] : kept, spared }
    const scored = ScoreColumns.map((step): ScoreStep => {
        const scores = scoresIn(record, step)
        return {
            step,
            groups: groupsOf(wantedOf(step, scores), marks, table),
            unplaced: scores.filter(({ place }) => !place)
        }
    })
    const fills = groupsOf(fillsOf(record).map(filled), marks, table)
    return [...scored, { step: 'fill' as const, groups: fills, unplaced: [] }].filter(
        ({ groups, unplaced }) => groups.length > 0 || unplaced.length > 0
    )
}

const withNoView = new WeakMap<
    DawnRecord,
    Pick<TabTable, 'scale' | 'phone'> & {
        readonly state: HydratedFeudumGameState
        readonly wanted: readonly Wanted[]
        readonly marks: BoardMarks
        readonly groups: readonly TabGroup[]
    }
>()

export function dawnTabsTogether(
    state: HydratedFeudumGameState,
    record: DawnRecord,
    { scale, phone, shown }: Pick<TabTable, 'scale' | 'phone' | 'shown'>
): readonly TabGroup[] {
    const kept = withNoView.get(record)
    if (kept?.state === state && kept.scale === scale && kept.phone === phone) {
        const { wanted, marks, groups } = kept
        return shown ? groupsOf(wanted, marks, { scale, phone, shown }, groups) : groups
    }
    const wanted = ScoreColumns.flatMap((step) => wantedOf(step, scoresIn(record, step)))
    const marks = boardMarks(state)
    const groups = groupsOf(wanted, marks, { scale, phone })
    withNoView.set(record, { state, scale, phone, wanted, marks, groups })
    return shown ? groupsOf(wanted, marks, { scale, phone, shown }, groups) : groups
}
