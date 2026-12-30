import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import type { SpaceId } from '@tabletop/feudum'
import { RoundRingEdge, RoundRingReach, SpaceCentres } from '$lib/utils/boardGeometry.js'
import {
    ArrowPair,
    arrowsAt,
    CardTall,
    ReadArrow,
    ReadGap,
    type ReadPlace,
    type ReadRoom
} from './readPlace.js'
import { edgesWithMore, EdgeShade } from './tableEdges.js'
import { footOf, rightOf } from './boxes.js'

/** In board units. */
export interface CharterMap {
    /** Px for each board unit. */
    readonly scale: number
    readonly from: Point
    readonly least: Point
    readonly most: Point
    /** In px. */
    readonly zoomRow: RectangleDimensions
    readonly strip: number
    readonly shaded: boolean
}

export interface CharterSlide {
    charterMap(): CharterMap | undefined
    standForCharter(corner: Point): void
    slideByHand(by: Point): void
}

export interface CharterRoom extends ReadRoom {
    readonly map: CharterMap
}

interface CharterParts {
    readonly spaces: readonly SpaceId[]
    /** In px. */
    readonly ladder: number
    readonly steps: boolean
}

export interface CharterPlace extends ReadPlace {
    readonly ladder: Point & { readonly width: number }
    readonly corner: Point
}

const LadderWidth = { wide: 200, slim: 137 }
const DeskTalls = [470, 460, 450, 440, 430, 420, 410, 400]
const SlimWidth = 214
const OverSeats = { left: 4, foot: 6, tall: 300 }

type Side = 'left' | 'right'

interface Look {
    readonly tall: number
    readonly ladder: number
}

const wideOf = ({ tall, ladder }: Look) => tall / CardTall + ReadGap + ladder

function looksOf({ page, view, hold }: ReadRoom): readonly Look[] {
    const room = page.height - 2 * ReadGap
    if (hold === 'sideways') {
        return [{ tall: Math.min(OverSeats.tall, room), ladder: LadderWidth.wide }]
    }
    const across = (hold ? page.width : view.width) - 2 * ReadGap
    const [tallest] = DeskTalls
    if (!hold && across >= wideOf({ tall: tallest, ladder: LadderWidth.wide })) {
        const fit = DeskTalls.filter((tall) => tall <= room)
        return (fit.length > 0 ? fit : [room]).map((tall) => ({ tall, ladder: LadderWidth.wide }))
    }
    const width = Math.min(SlimWidth, across - ReadGap - LadderWidth.slim)
    return [{ tall: Math.min(width * CardTall, room), ladder: LadderWidth.slim }]
}

export function ladderWidthOf(room: ReadRoom): number {
    return looksOf(room)[0].ladder
}

function standing(
    look: Look,
    side: Side,
    { page, view }: ReadRoom,
    { ladder: ladderTall, steps }: CharterParts
): Omit<CharterPlace, 'corner'> {
    const width = look.tall / CardTall
    const foot = footOf(page) - ReadGap
    const edge = Math.max(page.x, view.x)
    const x = side === 'left' ? edge + ReadGap : rightOf(view) - ReadGap - width
    const beside = side === 'left' ? x + width + ReadGap : x - ReadGap - look.ladder
    return {
        piece: { x, y: foot - look.tall, width, height: look.tall },
        ladder: {
            x: beside,
            y: foot - ladderTall - (steps ? ReadArrow + ReadGap : 0),
            width: look.ladder
        },
        ...(steps ? { arrows: arrowsAt({ x: beside, y: foot - ReadArrow }) } : {})
    }
}

function uprightStanding(look: Look, room: ReadRoom, parts: CharterParts) {
    return standing(look, 'left', { ...room, view: room.page }, parts)
}

function overSeats({ tall, ladder: width }: Look, { page }: ReadRoom, { steps }: CharterParts) {
    const piece = {
        x: page.x + OverSeats.left,
        y: footOf(page) - OverSeats.foot - tall,
        width: tall / CardTall,
        height: tall
    }
    const x = rightOf(piece) + ReadGap
    return {
        piece,
        ladder: { x, y: piece.y, width },
        ...(steps ? { arrows: arrowsAt({ x, y: footOf(piece) - ReadArrow }) } : {})
    }
}

function standingsOf(look: Look, room: ReadRoom, parts: CharterParts) {
    if (room.hold === 'upright') {
        return [uprightStanding(look, room, parts)]
    }
    const seats = room.view.x - room.page.x
    if (room.hold && seats >= OverSeats.left + look.tall / CardTall + ReadGap) {
        return [overSeats(look, room, parts)]
    }
    return (['left', 'right'] as const).map((side) => standing(look, side, room, parts))
}

function coversOf(
    { piece, ladder, arrows }: Omit<CharterPlace, 'corner'>,
    { ladder: ladderTall }: CharterParts,
    { view, map: { zoomRow, strip } }: CharterRoom
): BoundingBox[] {
    return [
        piece,
        { ...ladder, height: ladderTall },
        ...(arrows ? [{ ...arrows[0], width: ArrowPair, height: ReadArrow }] : []),
        { x: view.x, y: footOf(view) - zoomRow.height, ...zoomRow },
        { x: view.x, y: footOf(view) - strip, width: view.width, height: strip }
    ]
}

interface Span {
    readonly from: number
    readonly to: number
}

interface Corners {
    readonly x: Span
    readonly y: Span
}

function touching(at: Point, reach: number, box: BoundingBox, { view, map }: CharterRoom): Corners {
    const { scale } = map
    const along = (middle: number, start: number, length: number): Span => ({
        from: middle - reach - (start + length) / scale,
        to: middle + reach - start / scale
    })
    return {
        x: along(at.x, box.x - view.x, box.width),
        y: along(at.y, box.y - view.y, box.height)
    }
}

const Same = 0.01
const inside = (at: number, { from, to }: Span) => at > from + Same && at < to - Same
const within = (at: number, { from, to }: Span) => at >= from - Same && at <= to + Same

interface Seen {
    readonly whole: Corners
    readonly clear: Corners
    readonly hidden: readonly Corners[]
}

function seenOf(
    space: SpaceId,
    reach: number,
    covers: readonly BoundingBox[],
    room: CharterRoom
): Seen {
    const at = SpaceCentres[space]
    const { scale } = room.map
    const { width, height } = room.view
    const hold = (middle: number, length: number, inside = 0): Span => ({
        from: middle + reach - (length - inside) / scale,
        to: middle - reach - inside / scale
    })
    return {
        whole: { x: hold(at.x, width), y: hold(at.y, height) },
        clear: { x: hold(at.x, width, EdgeShade.across), y: hold(at.y, height, EdgeShade.down) },
        hidden: covers.map((box) => touching(at, reach, box, room))
    }
}

const shows = ({ x, y }: Point, { whole, hidden }: Seen) =>
    within(x, whole.x) &&
    within(y, whole.y) &&
    !hidden.some((cover) => inside(x, cover.x) && inside(y, cover.y))

function isClear({ x, y }: Point, { clear }: Seen, { view, map: { scale } }: CharterRoom): boolean {
    const shaded = edgesWithMore({ x, y, width: view.width / scale, height: view.height / scale })
    const past = {
        left: x > clear.x.to + Same,
        right: x < clear.x.from - Same,
        top: y > clear.y.to + Same,
        bottom: y < clear.y.from - Same
    }
    return !shaded.some((edge) => past[edge])
}

function endsAlong(axis: 'x' | 'y', seen: readonly Seen[], map: CharterMap): number[] {
    const edges = seen.flatMap(({ whole, clear, hidden }) =>
        [whole, ...(map.shaded ? [clear] : []), ...hidden].flatMap((corners) => [
            corners[axis].from,
            corners[axis].to
        ])
    )
    const kept = [map.from[axis], ...edges].map((at) =>
        Math.max(map.least[axis], Math.min(at, map.most[axis]))
    )
    return [...new Set(kept)]
}

interface Slide {
    readonly corner: Point
    readonly shown: number
    readonly clear: number
    readonly far: number
}

function better(one: Slide, other: Slide): boolean {
    const more = one.shown - other.shown || one.clear - other.clear
    return more > 0 || (more === 0 && one.far < other.far - Same)
}

function bestSlide(
    spaces: readonly SpaceId[],
    reach: number,
    covers: readonly BoundingBox[],
    room: CharterRoom
): Slide {
    const { map } = room
    const seen = spaces.map((space) => seenOf(space, reach, covers, room))
    const slideTo = (corner: Point): Slide => {
        const shown = seen.filter((one) => shows(corner, one))
        return {
            corner,
            shown: shown.length,
            clear: map.shaded ? shown.filter((one) => isClear(corner, one, room)).length : 0,
            far: Math.hypot(corner.x - map.from.x, corner.y - map.from.y)
        }
    }
    const down = endsAlong('y', seen, map)
    return endsAlong('x', seen, map)
        .flatMap((x) => down.map((y) => slideTo({ x, y })))
        .reduce((best, one) => (better(one, best) ? one : best))
}

interface Standing {
    readonly place: Omit<CharterPlace, 'corner'>
    readonly slide: Slide
}

function bestStanding(room: CharterRoom, parts: CharterParts, reach: number): Standing {
    const { spaces } = parts
    const [first, ...smaller] = looksOf(room)
    const standAt = (look: Look): Standing =>
        standingsOf(look, room, parts)
            .map((place) => ({
                place,
                slide: bestSlide(spaces, reach, coversOf(place, parts, room), room)
            }))
            .reduce((best, one) => (better(one.slide, best.slide) ? one : best))
    let best = standAt(first)
    for (const look of smaller) {
        if (best.slide.shown === spaces.length) {
            break
        }
        const next = standAt(look)
        best = next.slide.shown > best.slide.shown ? next : best
    }
    return best
}

/**
 * Of as many spaces shown whole, the larger charter, then the most of them out of the edges' shade,
 * then the shorter slide.
 */
export function charterPlaceOf(room: CharterRoom, parts: CharterParts): CharterPlace {
    const edged = bestStanding(room, parts, RoundRingEdge)
    const lit =
        edged.slide.shown < parts.spaces.length ? bestStanding(room, parts, RoundRingReach) : edged
    const { place, slide } = lit.slide.shown > edged.slide.shown ? lit : edged
    return { ...place, corner: slide.corner }
}
