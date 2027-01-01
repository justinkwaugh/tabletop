import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import { boxAround, grownBy, holds, meets, middleOf } from './boxes.js'
import type { ViewAlong } from './dawnView.js'
import { unionOfBoxes } from './packedChips.js'

export interface SeenTab {
    readonly playerId: string
    /** In board units. */
    readonly box: BoundingBox
    readonly seen: BoundingBox
    /** None for a region's, whose name is all the ground there is. */
    readonly by?: BoundingBox
}

/** In board units. */
export interface MapShown {
    readonly view: BoundingBox
    readonly zoomRow: BoundingBox
    /** Px for each board unit. */
    readonly scale: number
}

export interface TableShown {
    readonly scale: number
    readonly shown?: MapShown
}

export interface StageView {
    readonly corner?: Point
    readonly table: TableShown
}

/** In board units. */
export interface OverTheFoot {
    readonly zoomRow: RectangleDimensions
    readonly strip: number
}

type Stands = 'whole' | 'past' | 'cut'

/** In px. */
const Edge = 2
/** In px. */
const Roomy = 12
const MostTried = 8

function standsIn(box: BoundingBox, { view, zoomRow, scale }: MapShown, edge = Edge): Stands {
    const clear = grownBy(box, edge / scale)
    if (holds(view, clear) && !meets(clear, zoomRow)) {
        return 'whole'
    }
    return meets(grownBy(box, 1 / scale), view) ? 'cut' : 'past'
}

const tells = (by: BoundingBox | undefined, { view }: MapShown): boolean =>
    by === undefined || holds(view, boxAround(middleOf(by), { width: 0, height: 0 }))

export function staysInView(
    box: BoundingBox,
    by: BoundingBox | undefined,
    shown: MapShown
): boolean {
    return tells(by, shown)
        ? standsIn(box, shown, Roomy) === 'whole'
        : standsIn(box, shown) !== 'cut'
}

export function placeInView<Place extends { readonly box: BoundingBox }>(
    first: Place,
    shown: MapShown | undefined,
    by: BoundingBox | undefined,
    near: (passes: (place: Place) => boolean) => Place | undefined,
    any = near
): Place {
    if (!shown || staysInView(first.box, by, shown)) {
        return first
    }
    const stands =
        (as: Stands, edge = Edge) =>
        (place: Place) =>
            standsIn(place.box, shown, edge) === as
    const isTold = tells(by, shown)
    const isWhole = stands('whole')(first)
    const roomy = isTold ? near(stands('whole', Roomy)) : undefined
    return (
        roomy ??
        (isWhole ? first : undefined) ??
        (isTold ? near(stands('whole')) : undefined) ??
        any(stands('past')) ??
        any(stands('whole')) ??
        first
    )
}

interface Whole {
    readonly which: string
    readonly counts: readonly number[]
}

interface Tried {
    readonly shown: MapShown
    readonly slide: number
    readonly whole: Whole
}

const bestFirst = (a: Tried, b: Tried): number =>
    b.whole.counts
        .map((count, index) => count - a.whole.counts[index])
        .find((more) => more !== 0) ?? a.slide - b.slide

function wholeIn(
    tabs: readonly SeenTab[],
    atBest: readonly SeenTab[],
    viewer: string | undefined,
    shown: MapShown
): Whole {
    const whole = tabs.filter(({ box }) => standsIn(box, shown) === 'whole')
    const told = whole.filter(({ by }) => tells(by, shown))
    const unmoved = whole.filter((one) => {
        const { box } = atBest[tabs.indexOf(one)]
        return box.x === one.box.x && box.y === one.box.y
    })
    const withIts = whole.filter(({ seen }) => standsIn(seen, shown) === 'whole')
    const roomy = whole.filter(({ box }) => standsIn(box, shown, Roomy) === 'whole')
    return {
        which: whole.map((one) => tabs.indexOf(one)).join(' '),
        counts: [told, whole, roomy, unmoved, withIts].flatMap((some) => [
            some.filter(({ playerId }) => playerId === viewer).length,
            some.length
        ])
    }
}

function viewsBy(
    tabs: readonly SeenTab[],
    viewer: string | undefined,
    now: MapShown,
    shownFrom: (corner: Point) => MapShown
): readonly { readonly most: number; readonly shown: () => MapShown }[] {
    const { view, zoomRow, scale } = now
    const clear = tabs.flatMap(({ box, seen }) => [
        grownBy(box, (Edge + 0.01) / scale),
        grownBy(seen, (Roomy + 0.01) / scale)
    ])
    const { x, y } = view
    // The table's own edges bring many of them to one place.
    const xs = clear
        .flatMap((box) => [box.x, box.x + box.width - view.width, box.x - zoomRow.width])
        .map((at) => shownFrom({ x: at, y }).view.x)
    const foot = view.height - zoomRow.height
    const ys = clear
        .flatMap((box) => [box.y, box.y + box.height - view.height, box.y + box.height - foot])
        .map((at) => shownFrom({ x, y: at }).view.y)
    const own = tabs.filter(({ playerId }) => playerId === viewer)
    const counted = (own.length > 0 ? own : tabs).map(({ box }) => box)
    const across = [...new Set([x, ...xs])].map((left) => ({
        left,
        fits: counted.map((box) => box.x >= left && box.x + box.width <= left + view.width)
    }))
    const down = [...new Set([y, ...ys])].map((top) => ({
        top,
        fits: counted.map((box) => box.y >= top && box.y + box.height <= top + view.height)
    }))
    const others = across.flatMap(({ left, fits }) =>
        down.map((row) => ({
            most: fits.reduce((all, fit, index) => (fit && row.fits[index] ? all + 1 : all), 0),
            shown: () => shownFrom({ x: left, y: row.top })
        }))
    )
    return [
        { most: counted.length, shown: () => now },
        ...others.toSorted((a, b) => b.most - a.most)
    ]
}

export function stageView(
    tabsAt: (table: TableShown) => readonly SeenTab[],
    viewer: string | undefined,
    along: ViewAlong,
    foot: OverTheFoot
): StageView {
    const from = along.stands
    const shownFrom = (corner: Point) => along.shownFrom(corner, foot)
    const now = shownFrom(from)
    const { scale } = now
    const stands: StageView = { table: { scale, shown: now } }
    const tabs = tabsAt({ scale })
    if (tabs.every(({ seen }) => along.shows(seen))) {
        return stands
    }
    const all = unionOfBoxes(tabs.map(({ seen }) => seen))
    if (along.holds(all)) {
        const corner = along.bring([all])
        return corner ? { corner, table: { scale, shown: shownFrom(corner) } } : stands
    }
    const placeWith = (shown: MapShown, some: readonly SeenTab[]): Tried => {
        const { x, y } = shown.view
        return {
            shown,
            slide: Math.hypot(x - from.x, y - from.y),
            whole: wholeIn(some, tabs, viewer, shown)
        }
    }
    // The first of the counts is of the viewer's own, and the next of everyone's.
    const counted = tabs.some(({ playerId }) => playerId === viewer) ? 0 : 1
    const places: Tried[] = []
    let best = 0
    for (const { most, shown } of viewsBy(tabs, viewer, now, shownFrom)) {
        // One fewer may still win, once its tabs stand where it shows them.
        if (most < best - 1) {
            break
        }
        const place = placeWith(shown(), tabs)
        best = Math.max(best, place.whole.counts[counted])
        places.push(place)
    }
    const tried = places.toSorted(bestFirst)
    // Of the places that show the same tabs only the best and the last are tried again.
    const [nearest, last] = [tried.toReversed(), tried].map(
        (some) => new Map(some.map((one) => [one.whole.which, one]))
    )
    const [{ shown, slide }] = [...new Set([...nearest.values(), ...last.values()])]
        .toSorted(bestFirst)
        .slice(0, MostTried)
        .map((one) => placeWith(one.shown, tabsAt({ scale, shown: one.shown })))
        .toSorted(bestFirst)
    const { x, y } = shown.view
    return slide === 0 ? stands : { corner: { x, y }, table: { scale, shown } }
}
