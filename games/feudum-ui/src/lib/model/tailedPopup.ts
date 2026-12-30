import {
    detectOverflow,
    type Middleware,
    type MiddlewareState,
    type Padding
} from '@floating-ui/dom'
import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import { TableArea } from '$lib/utils/boardGeometry.js'
import { FramePadding } from './viewEdges.js'
import { TargetRoom } from './packedChips.js'
import type { PayClear } from './payPlace.js'
import {
    DeskPlacements,
    heldOff,
    inFullScreen,
    RowGap,
    slidToShow,
    unless,
    viewOf,
    viewRound,
    type PopupDown,
    type PopupEdge,
    type PopupRoom
} from './popupPlacement.js'
import { grownBy, meets, middleOf } from './boxes.js'

/** In px on screen. */
export interface TailedGround {
    readonly space: BoundingBox
    readonly lit: readonly BoundingBox[]
    readonly pawns: readonly BoundingBox[]
    readonly room: BoundingBox
    readonly fits?: (box: BoundingBox) => boolean
    readonly feet?: readonly number[]
    readonly framed?: FramedAcross
    readonly joined?: JoinedGround
}

export interface JoinedGround {
    readonly picked: readonly BoundingBox[]
    readonly pictures: readonly BoundingBox[]
    /** R-4.6.3 */
    readonly farm?: { readonly boards: readonly BoundingBox[] }
    readonly sides: readonly PopupEdge[]
    readonly foot: number
    readonly slidesLast?: boolean
    /** Across from the view's left edge. */
    readonly still: StillInView
}

export interface StillInView {
    readonly row?: BoundingBox
    readonly card: readonly BoundingBox[]
}

export interface FramedAcross {
    readonly view: Pick<BoundingBox, 'x' | 'width'>
    readonly table: Pick<BoundingBox, 'x' | 'width'>
}

/** In px: clear of the ring's glow. */
const ClearBy = 4
/** Under its space the cost's tab leaves its tail the length. */
const TailRoom = { under: 3, else: 12 } as const
/** In px. */
const SideReach = 48
/** In px. */
const JoinedRoom = 4
/** The error of a length read in floating point, in px. */
const Hair = 0.01

const pastEdges = (box: BoundingBox, of: BoundingBox): Record<PopupEdge, number> => ({
    top: of.y - box.y - box.height,
    right: box.x - of.x - of.width,
    bottom: box.y - of.y - of.height,
    left: of.x - box.x - box.width
})

const Edges = ['top', 'right', 'bottom', 'left'] as const

function facingEdge(of: BoundingBox, box: BoundingBox): PopupEdge {
    const past = pastEdges(box, of)
    return Edges.reduce((best, one) => (past[one] > past[best] ? one : best))
}

const isBeside = (edge: PopupEdge): boolean => edge === 'right' || edge === 'left'

function apart(a: BoundingBox, b: BoundingBox): number {
    const { top, right, bottom, left } = pastEdges(a, b)
    return Math.hypot(Math.max(0, left, right), Math.max(0, top, bottom))
}

/** In px (`BoardFocus`). */
const roundSpace = (table: Pick<BoundingBox, 'width'>) =>
    (TargetRoom * table.width) / TableArea.width

export function slideOf({ view, table }: FramedAcross, space: BoundingBox, width: number) {
    const last = table.x + table.width - view.width
    const onTable = (x: number) => Math.max(table.x, Math.min(x, last))
    const middle = middleOf(space).x
    const round = roundSpace(table)
    const pad = FramePadding.x
    const from = onTable(view.x)
    const startFor = (x: number) =>
        onTable(
            slidToShow(
                view,
                Math.min(x, middle - round) - pad,
                Math.max(x + width, middle + round) + pad
            )
        )
    const whole = (box: BoundingBox, start: number) =>
        box.x >= start - Hair && box.x + box.width <= start + view.width + Hair
    return {
        from,
        startFor,
        by: (x: number) => Math.abs(startFor(x) - from),
        cuts: (x: number, box: BoundingBox) => whole(box, from) && !whole(box, startFor(x)),
        edges: (boxes: readonly BoundingBox[]) =>
            [
                from,
                ...boxes
                    .filter((box) => whole(box, from))
                    .flatMap((box) => [box.x, box.x + box.width - view.width])
            ].flatMap((start) => [start + pad, start + view.width - pad - width])
    }
}

export function tailedPlace(
    { space, lit, pawns, room, fits = () => true, feet = [], framed, joined }: TailedGround,
    { width, height }: RectangleDimensions
): BoundingBox | undefined {
    const under = joined ? TailRoom.else : TailRoom.under
    const own: BoundingBox = {
        ...grownBy(space, TailRoom.else),
        height: TailRoom.else + space.height + under
    }
    const pictures = joined?.pictures ?? []
    const farm = joined?.farm
    const boards = farm?.boards ?? []
    const stops = [
        own,
        ...[...lit, ...pawns, ...pictures, ...boards].map((box) => grownBy(box, ClearBy))
    ]
    const middle = middleOf(space)
    const last = { x: room.x + room.width - width, y: room.y + room.height - height }
    const slide = framed && slideOf(framed, space, width)
    const pieces = [...lit, ...pawns]
    const inView = (box: BoundingBox): BoundingBox => ({
        ...box,
        x: box.x - (slide?.startFor(box.x) ?? 0)
    })
    const row = joined?.still.row && grownBy(joined.still.row, RowGap)
    const card = joined?.still.card.map((box) => grownBy(box, ClearBy)) ?? []
    const still = [...(row ? [row] : []), ...card]
    const xs = [
        middle.x - width / 2,
        room.x,
        last.x,
        ...(slide?.edges(pieces) ?? []),
        ...stops.flatMap((box) => [box.x - width, box.x + box.width]),
        ...still.flatMap((box) =>
            [box.x - width, box.x + box.width].map((x) => (slide?.from ?? 0) + x)
        )
    ].filter((x) => x >= room.x - Hair && x <= last.x + Hair)
    const ys = [
        middle.y - height / 2,
        ...(joined ? [space.y] : []),
        room.y,
        last.y,
        ...feet.map((foot) => foot - height),
        ...(joined ? [joined.foot - height] : []),
        ...[...stops, ...still].flatMap((box) => [box.y - height, box.y + box.height])
    ].filter((y) => y >= room.y - Hair && y <= last.y + Hair)
    const covers = (box: BoundingBox, by: readonly BoundingBox[]) =>
        by.filter((one) => meets(box, grownBy(one, ClearBy), Hair))
    const cut = (box: BoundingBox, by: readonly BoundingBox[]) =>
        by.filter((one) => slide?.cuts(box.x, one))
    const hidden = (box: BoundingBox, by: readonly BoundingBox[]) =>
        new Set([...covers(box, by), ...cut(box, by)]).size
    const sideOf = (box: BoundingBox): number => {
        const edge = facingEdge(space, box)
        const at = joined?.sides.indexOf(edge) ?? 0
        const level = isBeside(edge)
            ? box.y <= middle.y && box.y + height >= middle.y
            : box.x <= middle.x && box.x + width >= middle.x
        const near = level && apart(box, space) <= SideReach
        return joined && (at < 0 || !near) ? joined.sides.length : at
    }
    const bestFor = (box: BoundingBox): Point =>
        joined && isBeside(facingEdge(space, box))
            ? { x: middle.x, y: space.y + height / 2 }
            : middle
    return xs
        .flatMap((x) => ys.map((y): BoundingBox => ({ x, y, width, height })))
        .filter(
            (box) => !meets(box, own, Hair) && !card.some((one) => meets(inView(box), one, Hair))
        )
        .map((box) => {
            const { x, y } = middleOf(box)
            const best = bestFor(box)
            const side = sideOf(box)
            const overRow = row && meets(inView(box), row, Hair) ? 1 : 0
            return {
                box,
                ranks: [
                    joined ? hidden(box, joined.picked) : 0,
                    farm ? overRow : 0,
                    hidden(box, slide ? pieces : lit),
                    slide ? 0 : covers(box, pawns).length,
                    covers(box, pictures).length,
                    feet.filter((foot) => box.y + height > foot + Hair).length,
                    overRow,
                    covers(box, boards).length,
                    side === joined?.sides.length ? 1 : 0,
                    joined && box.y + height > joined.foot + Hair ? 1 : 0,
                    joined?.slidesLast && slide && slide.by(box.x) > Hair ? 1 : 0,
                    cut(box, pictures).length,
                    side,
                    Math.round(apart(box, space) + (slide?.by(box.x) ?? 0)),
                    Math.hypot(x - best.x, y - best.y)
                ]
            }
        })
        .toSorted((a, b) => {
            // Of two as good, one at each side, the first: else the table would slide to and fro.
            const ahead = a.ranks.map((rank, at) => rank - b.ranks[at])
            return ahead.find((by) => Math.abs(by) >= Hair) ?? 0
        })
        .find(({ box }) => fits(box))?.box
}

/** In px from the panel's own corner. */
export interface PopupTail {
    readonly edge: PopupEdge
    readonly base: Point
    readonly tip: Point
}

type TailGround = Pick<TailedGround, 'space' | 'lit'> & Partial<Pick<JoinedGround, 'pictures'>>

export const TailHalf = 9
const TailInset = 20
const TabTailInset = 17
const TailStep = 4

function nearTo(point: Point, from: Point, to: Point): number {
    const run = { x: to.x - from.x, y: to.y - from.y }
    const length = run.x ** 2 + run.y ** 2
    const along = (point.x - from.x) * run.x + (point.y - from.y) * run.y
    const share = length > 0 ? Math.max(0, Math.min(1, along / length)) : 0
    return Math.hypot(from.x + run.x * share - point.x, from.y + run.y * share - point.y)
}

export function tailOf(
    panel: BoundingBox,
    { space, lit, pictures = [] }: TailGround,
    tabTo = 0,
    { edge, inset = TailInset }: { readonly edge?: PopupEdge; readonly inset?: number } = {}
): PopupTail {
    const middle = middleOf(space)
    const to = { x: middle.x - panel.x, y: middle.y - panel.y }
    const facing = edge ?? facingEdge(panel, space)
    const past = pastEdges(space, panel)
    const others =
        pictures.length > 0 && !edge ? Edges.filter((one) => past[one] > -space.width / 2) : []
    const feet = [facing, ...others.filter((one) => one !== facing)].flatMap((side) => {
        const level = !isBeside(side)
        const from = (side === 'top' ? tabTo : 0) + inset
        const upTo = (level ? panel.width : panel.height) - inset
        const nearest = Math.max(from, Math.min(level ? to.x : to.y, upTo))
        const steps = Math.max(0, Math.floor((upTo - from) / TailStep)) + 1
        return [nearest, ...Array.from({ length: steps }, (_, step) => from + step * TailStep)].map(
            (at) => ({
                edge: side,
                base: level
                    ? { x: at, y: side === 'top' ? 0 : panel.height }
                    : { x: side === 'left' ? 0 : panel.width, y: at },
                off: Math.abs(at - nearest)
            })
        )
    })
    const ringsOf = (boxes: readonly BoundingBox[]) =>
        boxes.map((ring) => {
            const { x, y } = middleOf(ring)
            return { at: { x: x - panel.x, y: y - panel.y }, reach: ring.width / 2 + TailHalf }
        })
    const clearance = (rings: ReturnType<typeof ringsOf>, base: Point, enough: number) =>
        Math.min(enough, ...rings.map((ring) => nearTo(ring.at, base, to) - ring.reach))
    const [litRings, pictureRings] = [ringsOf(lit), ringsOf(pictures)]
    const { base, edge: from } = feet
        .map((foot) => ({
            ...foot,
            clears: clearance(litRings, foot.base, ClearBy),
            shows: clearance(pictureRings, foot.base, 0)
        }))
        .reduce((held, one) => {
            const by = one.clears - held.clears || one.shows - held.shows
            return by > 0 || (by === 0 && one.edge === held.edge && one.off < held.off) ? one : held
        })
    const far = Math.hypot(to.x - base.x, to.y - base.y)
    const share = far > 0 ? Math.max(0, 1 - space.width / 2 / far) : 0
    return {
        edge: from,
        base,
        tip: { x: base.x + (to.x - base.x) * share, y: base.y + (to.y - base.y) * share }
    }
}

/** R-4.2.2 Its places are from the panel's own corner, as any tail's. */
export function tailOfTab(panel: BoundingBox, tab: BoundingBox, ground: TailGround): PopupTail {
    const { edge, base, tip } = tailOf(tab, ground, 0, { edge: 'top', inset: TabTailInset })
    const onPanel = ({ x, y }: Point): Point => ({ x: x + tab.x - panel.x, y: y + tab.y - panel.y })
    return { edge, base: onPanel(base), tip: onPanel(tip) }
}

export function edgesFacing(panel: BoundingBox, space: BoundingBox): PopupEdge[] {
    const { x, y } = middleOf(space)
    const past = pastEdges({ x, y, width: 0, height: 0 }, panel)
    return Edges.filter((edge) => past[edge] > 0)
}

export function tailMeets(
    panel: BoundingBox,
    { edge, base, tip }: PopupTail,
    other: BoundingBox
): boolean {
    const across = isBeside(edge) ? { x: 0, y: TailHalf } : { x: TailHalf, y: 0 }
    return [1, -1].some((side) =>
        lineMeets(
            { x: panel.x + base.x + side * across.x, y: panel.y + base.y + side * across.y },
            { x: panel.x + tip.x, y: panel.y + tip.y },
            other
        )
    )
}

function lineMeets(from: Point, to: Point, { x, y, width, height }: BoundingBox): boolean {
    const within = (at: number, by: number, low: number, high: number): [number, number] => {
        if (by === 0) {
            return at > low && at < high ? [0, 1] : [1, 0]
        }
        const [a, b] = [(low - at) / by, (high - at) / by]
        return [Math.min(a, b), Math.max(a, b)]
    }
    const [across, down] = [
        within(from.x, to.x - from.x, x, x + width),
        within(from.y, to.y - from.y, y, y + height)
    ]
    return Math.max(0, across[0], down[0]) < Math.min(1, across[1], down[1])
}

export function tailPaths({ edge, base, tip }: PopupTail): { outline: string; mouth: string } {
    const inward = { top: [0, 1], right: [-1, 0], bottom: [0, -1], left: [1, 0] }[edge]
    const along = [Math.abs(inward[1]), Math.abs(inward[0])]
    const at = (side: number, into: number) =>
        [0, 1]
            .map(
                (axis) => (axis === 0 ? base.x : base.y) + along[axis] * side + inward[axis] * into
            )
            .join(' ')
    const inner = TailHalf - 1
    return {
        outline: `M ${at(TailHalf, 1)} L ${tip.x} ${tip.y} L ${at(-TailHalf, 1)}`,
        mouth: `M ${at(inner, 0)} L ${at(inner, 3)} L ${at(-inner, 3)} L ${at(-inner, 0)} Z`
    }
}

function panelOf(floating: HTMLElement): {
    readonly over: number
    readonly tabTo: number
    readonly tab?: BoundingBox
} {
    const popup = floating.getBoundingClientRect()
    const [panel, tab] = ['[data-popup-panel]', '[data-cost-tab]'].map((part) =>
        floating.querySelector(part)?.getBoundingClientRect()
    )
    const over = panel ? panel.y - popup.y : 0
    if (tab && floating.querySelector('[data-popup-tab-room]')) {
        const { x, y, width, height } = tab
        return { over, tabTo: 0, tab: { x: x - popup.x, y: y - popup.y, width, height } }
    }
    return { over, tabTo: tab ? tab.right - popup.x : 0 }
}

export function roomAcross(
    space: BoundingBox,
    table: BoundingBox,
    view: number,
    clear?: PayClear
): Pick<BoundingBox, 'x' | 'width'> {
    const middle = middleOf(space).x
    const pad = FramePadding.x
    const round = pad + roundSpace(table)
    const { from, to } = clear?.ring ?? { from: round, to: view - round }
    const x = Math.max(table.x, middle - to + pad + (clear?.left ?? 0))
    return { x, width: Math.min(table.x + table.width, middle - from + view - pad) - x }
}

/** From the table's left end, in px. */
export interface SlideHeld {
    readonly from: number
    readonly to: number
    readonly width: number
}

/**
 * Judged from where the view stood before the table slid for the popup, or the two would go to and
 * fro.
 */
export function beforeTheSlide(
    now: Pick<SlideHeld, 'from' | 'width'>,
    held: SlideHeld | undefined,
    slides: boolean
): number {
    const own = held?.width === now.width && (!slides || Math.abs(held.to - now.from) < 1)
    return held && own ? held.from : now.from
}

export interface TailedOptions {
    readonly padding: Padding
    readonly feet?: readonly number[]
    /** What the shared floater adds after this between the popup and its space. */
    readonly gap: number
    readonly ground: (floating: HTMLElement) => Pick<TailedGround, 'lit' | 'pawns'> & {
        readonly table: BoundingBox
        /** In board units; none on a phone. */
        readonly unslid?: Pick<BoundingBox, 'x' | 'width'>
        readonly pay?: PayClear
    }
    readonly joined?: JoinedOptions
    readonly stands: (room?: PopupRoom) => void
    readonly tail: (tail?: PopupTail) => void
}

export interface JoinedOptions {
    readonly picked: (floating: HTMLElement) => readonly BoundingBox[]
    readonly pictures: (floating: HTMLElement) => readonly BoundingBox[]
    /** R-4.6.3 */
    readonly boards?: (floating: HTMLElement) => readonly BoundingBox[]
    readonly sides: JoinedGround['sides']
    readonly pastFoot: boolean
    /** In px. */
    readonly strip: number
    readonly still: (floating: HTMLElement) => StillInView
    readonly held: () => { readonly slide?: SlideHeld; readonly slides: boolean }
    readonly holds: (slide: SlideHeld) => void
}

/** In px. */
interface GroundDown extends Pick<TailedGround, 'space' | 'lit'> {
    readonly head: number
    readonly feet: readonly number[]
    readonly size: RectangleDimensions
}

/** All is placed from its space, so a slide under way changes none of it. */
export function popupDown(
    view: BoundingBox,
    placeIn: (view: BoundingBox) => BoundingBox | undefined,
    { space, lit, head, feet, size }: GroundDown
): PopupDown {
    const middle = middleOf(space)
    const others = lit.map((box) => grownBy(box, ClearBy))
    const own = { ...grownBy(space, TailRoom.else), height: space.height + TailRoom.else }
    const lowest = feet.map((foot) => view.height - foot)
    return {
        at: (down) => {
            const box = placeIn({ ...view, y: middle.y - down })
            return (
                box && {
                    x: box.x - middle.x,
                    y: box.y - middle.y,
                    width: box.width,
                    height: box.height,
                    covers: others.filter((one) => meets(box, one, Hair)).length
                }
            )
        },
        turns: [
            ...lowest,
            ...[own, ...others].flatMap(({ y, height }) => [
                head + size.height - (y - middle.y),
                ...lowest.map((foot) => foot - size.height - (y + height - middle.y))
            ])
        ]
    }
}

async function screenRound(state: MiddlewareState): Promise<BoundingBox> {
    const { x, y } = state
    const { width, height } = state.rects.floating
    const overflow = await detectOverflow(state, { boundary: [], rootBoundary: 'viewport' })
    return viewOf({ x, y, width, height }, overflow)
}

export function tailedPlacement(
    { padding, feet, gap, ground, joined, stands, tail }: TailedOptions,
    [width, ...otherwise]: readonly Middleware[]
): Middleware[] {
    return [
        width,
        {
            name: 'tailed',
            async fn(state) {
                const { placement, rects, elements } = state
                const { reference, floating } = rects
                const page = elements.reference.getBoundingClientRect()
                // Each part is named: a DOMRect's own are not copied by a spread.
                const onSurface = ({ x, y, width, height }: BoundingBox): BoundingBox => ({
                    x: x + reference.x - page.x,
                    y: y + reference.y - page.y,
                    width,
                    height
                })
                const around = ground(elements.floating)
                const table = onSurface(around.table)
                const lit = around.lit.map(onSurface)
                const pawns = around.pawns.map(onSurface)
                const size = { width: floating.width, height: floating.height }
                const scale = table.width / TableArea.width
                const unslid = around.unslid && {
                    view: {
                        x: table.x + (around.unslid.x - TableArea.x) * scale,
                        width: around.unslid.width * scale
                    },
                    table
                }
                const head = around.pay?.head ? around.pay.head + ClearBy : 0
                const placeIn = (view: BoundingBox) => {
                    const across = roomAcross(reference, table, view.width, around.pay)
                    const room = { ...across, y: view.y + head, height: view.height - head }
                    const over = feet?.map((off) => view.y + view.height - off)
                    return tailedPlace(
                        { space: reference, lit, pawns, room, feet: over, framed: unslid },
                        size
                    )
                }
                const placeWithin = async (clear: Padding) =>
                    placeIn(await viewRound(state, 'top', clear))
                const placeJoined = async ({
                    picked,
                    pictures,
                    boards,
                    sides,
                    pastFoot,
                    strip,
                    still,
                    held,
                    holds
                }: JoinedOptions) => {
                    const view = await viewRound(state, 'top', 0)
                    const edge = strip > 0 ? inFullScreen(strip) : { top: 0, bottom: 0 }
                    const foot = view.y + view.height - edge.bottom - JoinedRoom
                    const screen = pastFoot ? await screenRound(state) : undefined
                    const past = screen && screen.y + screen.height - JoinedRoom
                    const y = view.y + edge.top + head + JoinedRoom
                    const room = {
                        ...roomAcross(reference, table, view.width, around.pay),
                        y,
                        height: Math.max(foot, past ?? foot) - y
                    }
                    const now = { from: view.x - table.x, width: view.width }
                    const { slide, slides } = held()
                    const from = beforeTheSlide(now, slide, slides)
                    const framed = unslid ?? {
                        view: { x: table.x + from, width: view.width },
                        table
                    }
                    const inView = (box: BoundingBox): BoundingBox => {
                        const drawn = onSurface(box)
                        return { ...drawn, x: drawn.x - view.x }
                    }
                    const { row, card } = still(elements.floating)
                    const box = tailedPlace(
                        {
                            space: reference,
                            lit,
                            pawns,
                            room,
                            framed,
                            joined: {
                                picked: picked(elements.floating).map(onSurface),
                                pictures: pictures(elements.floating).map(onSurface),
                                farm: boards && {
                                    boards: boards(elements.floating).map(onSurface)
                                },
                                sides,
                                foot,
                                slidesLast: strip > 0,
                                still: { row: row && inView(row), card: card.map(inView) }
                            }
                        },
                        size
                    )
                    if (box) {
                        const to = slideOf(framed, reference, box.width).startFor(box.x) - table.x
                        holds({ from: framed.view.x - table.x, to, width: view.width })
                    }
                    return box
                }
                const box = joined
                    ? await placeJoined(joined)
                    : ((feet ? undefined : await placeWithin(padding)) ?? (await placeWithin(0)))
                if (!box) {
                    stands()
                    tail()
                    return { data: { stands: false } }
                }
                const downTheView =
                    feet && !joined
                        ? popupDown(await viewRound(state, 'top', 0), placeIn, {
                              space: reference,
                              lit,
                              head,
                              feet,
                              size
                          })
                        : undefined
                stands({
                    ...size,
                    side: 'right',
                    stands: {
                        ...size,
                        x: box.x - reference.x - reference.width / 2,
                        y: box.y - reference.y - reference.height / 2
                    },
                    downTheView
                })
                const { over, tabTo, tab } = panelOf(elements.floating)
                const panel = { ...box, y: box.y + over, height: box.height - over }
                const by = {
                    space: reference,
                    lit: unslid ? [...lit, ...pawns] : lit,
                    pictures: joined?.pictures(elements.floating).map(onSurface) ?? []
                }
                const drawn = tailOf(panel, by, tabTo)
                tail(
                    tab && drawn.edge === 'top'
                        ? tailOfTab(panel, { ...tab, x: tab.x + box.x, y: tab.y + box.y }, by)
                        : drawn
                )
                const side = DeskPlacements.find((one) => one === placement) ?? 'top'
                const { x, y } = heldOff(side, box, -gap)
                return { x, y, data: { stands: true } }
            }
        },
        ...otherwise.map((middleware) =>
            unless(middleware, ({ middlewareData }) => middlewareData.tailed?.stands)
        )
    ]
}
