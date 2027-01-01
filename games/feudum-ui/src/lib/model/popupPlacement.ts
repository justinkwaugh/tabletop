import {
    detectOverflow,
    flip,
    limitShift,
    shift,
    size,
    type Middleware,
    type MiddlewareState,
    type Padding,
    type Placement,
    type SideObject
} from '@floating-ui/dom'
import type { BoundingBox, RectangleDimensions } from '@tabletop/common'
import { holds, meets } from './boxes.js'
import { ChipPixels, crossPixels } from './chipSize.js'
import type { PhoneHold } from './phoneLayout.svelte.js'

export const DeskPlacements = ['right-start', 'left-start', 'bottom', 'top'] as const
export const PhonePlacements = ['top', 'bottom'] as const
export const UnderFirst = ['bottom', 'top'] as const
export const PhoneSides = ['left-start', 'right-start'] as const

/** In px. */
export const OutsideGap = 8

/** In px. */
export function outsideCross(hold: PhoneHold | undefined): number {
    return crossPixels(ChipPixels[hold ? 'phone' : 'desk'])
}

export interface OutsideStand {
    readonly over?: boolean
    readonly gap?: number
}

export function outsideRoom(
    hold: PhoneHold | undefined,
    tab: number,
    { over = hold === 'upright', gap = OutsideGap }: OutsideStand = {}
): { right: number; top: number } {
    const wanted = outsideCross(hold) + gap
    return over ? { right: 0, top: Math.max(0, wanted - tab) } : { right: wanted, top: 0 }
}

export type PopupPlacement = (typeof DeskPlacements)[number] | (typeof PhonePlacements)[number]

export interface PopupRoom {
    readonly width: number
    readonly height: number
    readonly side: 'top' | 'right'
    /** From its own space's middle, in px on screen. */
    readonly stands?: BoundingBox
    readonly downTheView?: PopupDown
}

export interface PopupDown {
    /** From the space's middle; nothing where the view can't hold it. */
    readonly at: (down: number) => (BoundingBox & { readonly covers: number }) | undefined
    readonly turns: readonly number[]
}

export function slidToShow(
    view: Pick<BoundingBox, 'x' | 'width'>,
    from: number,
    to: number
): number {
    return Math.max(to - view.width, Math.min(view.x, from))
}

export function popupBox(
    placement: PopupPlacement,
    anchor: BoundingBox,
    size: RectangleDimensions
): BoundingBox {
    const centred = anchor.x + anchor.width / 2 - size.width / 2
    const { width, height } = size
    switch (placement) {
        case 'right-start': {
            return { x: anchor.x + anchor.width, y: anchor.y, width, height }
        }
        case 'left-start': {
            return { x: anchor.x - width, y: anchor.y, width, height }
        }
        case 'top': {
            return { x: centred, y: anchor.y - height, width, height }
        }
        case 'bottom': {
            return { x: centred, y: anchor.y + anchor.height, width, height }
        }
    }
}

/** `overflow` is positive past the view. */
export function viewOf(box: BoundingBox, overflow: SideObject): BoundingBox {
    const x = box.x + overflow.left
    const y = box.y + overflow.top
    return {
        x,
        y,
        width: box.x + box.width - overflow.right - x,
        height: box.y + box.height - overflow.bottom - y
    }
}

export function popupMaxWidth(box: BoundingBox, overflow: SideObject): number {
    return Math.max(0, viewOf(box, overflow).width)
}

export function withinTheView(padding: Padding = 0): Middleware {
    return size({
        altBoundary: true,
        padding,
        async apply(state) {
            const overflow = await detectOverflow(state, { altBoundary: true, padding })
            const width = popupMaxWidth(state.rects.floating, overflow)
            state.elements.floating.style.maxWidth = `${width}px`
        }
    })
}

function slide(
    start: number,
    length: number,
    view: { readonly from: number; readonly length: number },
    space: { readonly from: number; readonly length: number }
): number {
    const inView = Math.max(view.from, Math.min(start, view.from + view.length - length))
    return Math.max(space.from - length, Math.min(inView, space.from + space.length))
}

export function slidInto(
    placement: PopupPlacement,
    anchor: BoundingBox,
    size: RectangleDimensions,
    view: BoundingBox
): BoundingBox {
    const box = popupBox(placement, anchor, size)
    if (placement === 'right-start' || placement === 'left-start') {
        const y = slide(
            box.y,
            box.height,
            { from: view.y, length: view.height },
            { from: anchor.y, length: anchor.height }
        )
        return { ...box, y }
    }
    const x = slide(
        box.x,
        box.width,
        { from: view.x, length: view.width },
        { from: anchor.x, length: anchor.width }
    )
    return { ...box, x }
}

export function heldOff(placement: PopupPlacement, box: BoundingBox, gap: number): BoundingBox {
    switch (placement) {
        case 'right-start': {
            return { ...box, x: box.x + gap }
        }
        case 'left-start': {
            return { ...box, x: box.x - gap }
        }
        case 'top': {
            return { ...box, y: box.y - gap }
        }
        case 'bottom': {
            return { ...box, y: box.y + gap }
        }
    }
}

/** Two edges this near are the same edge, as the browser measures them, in px. */
export const HalfPixel = 0.5

export interface PlacementTests {
    readonly fits: (placement: PopupPlacement) => boolean
    readonly covers: (placement: PopupPlacement) => number
}

function fewestCovered(
    order: readonly PopupPlacement[],
    { fits, covers }: PlacementTests
): PopupPlacement | undefined {
    return order
        .filter((placement) => fits(placement))
        .reduce<PopupPlacement | undefined>(
            (best, placement) =>
                best === undefined || covers(placement) < covers(best) ? placement : best,
            undefined
        )
}

/**
 * The fewest other lit spaces covered, the earlier side on a tie; with no side in view, the first.
 */
export function choosePlacement(
    order: readonly PopupPlacement[],
    tests: PlacementTests,
    further: readonly PopupPlacement[] = []
): PopupPlacement {
    const best = fewestCovered(order, tests)
    if (further.length === 0 || (best !== undefined && tests.covers(best) === 0)) {
        return best ?? order[0]
    }
    return fewestCovered([...order, ...further], tests) ?? order[0]
}

export interface SideOptions {
    readonly padding?: Padding
    readonly gap?: number
    readonly cramped?: (size: RectangleDimensions) => void
    readonly firstOnly?: boolean
    readonly atLeast?: number
}

export function judgeSides(
    order: readonly PopupPlacement[],
    further: readonly PopupPlacement[],
    reference: BoundingBox,
    size: RectangleDimensions,
    view: BoundingBox,
    covers: (box: BoundingBox) => number,
    gap = 0,
    firstOnly = false
): { readonly chosen: PopupPlacement; readonly cramped: boolean } {
    const boxOn = (side: PopupPlacement): BoundingBox =>
        heldOff(side, slidInto(side, reference, size, view), gap)
    const fits = (side: PopupPlacement) => holds(view, boxOn(side), HalfPixel)
    const chosen = choosePlacement(order, { fits, covers: (side) => covers(boxOn(side)) }, further)
    const asked = firstOnly ? order.slice(0, 1) : [...order, ...further]
    return { chosen, cramped: !asked.some(fits) }
}

/**
 * The width cap comes first, so the popup is measured as it will stand before its side is judged.
 */
export function boardPopupPlacement(
    order: readonly PopupPlacement[],
    litBoxes: (floating: HTMLElement) => readonly BoundingBox[],
    further: readonly PopupPlacement[],
    options: SideOptions = {}
): Middleware[] {
    const padding = options.padding ?? 0
    return [
        withinTheView(padding),
        clearOfLit(order, litBoxes, further, options),
        flip({ altBoundary: true, crossAxis: false, padding }),
        shift({ altBoundary: true, limiter: limitShift(), padding })
    ]
}

export async function viewRound(
    state: MiddlewareState,
    side: PopupPlacement,
    padding: Padding
): Promise<BoundingBox> {
    const box = popupBox(side, state.rects.reference, state.rects.floating)
    return viewOf(box, await detectOverflow({ ...state, ...box }, { altBoundary: true, padding }))
}

/** The view is read back from how far the popup at its first side overflows it. */
export function clearOfLit(
    order: readonly PopupPlacement[],
    litBoxes: (floating: HTMLElement) => readonly BoundingBox[],
    further: readonly PopupPlacement[] = [],
    { padding = 0, gap = 0, cramped, firstOnly, atLeast = 0 }: SideOptions = {}
): Middleware {
    return {
        name: 'clearOfLit',
        async fn(state) {
            const { placement, rects, elements, middlewareData } = state
            if (middlewareData.clearOfLit) {
                return {}
            }
            const { reference } = rects
            const floating = {
                width: rects.floating.width,
                height: Math.max(rects.floating.height, atLeast)
            }
            const view = await viewRound(state, order[0], padding)
            const page = elements.reference.getBoundingClientRect()
            const lit = litBoxes(elements.floating)
            const onPage = (box: BoundingBox): BoundingBox => ({
                ...box,
                x: box.x + page.x - reference.x,
                y: box.y + page.y - reference.y
            })
            const { chosen, cramped: none } = judgeSides(
                order,
                further,
                reference,
                floating,
                view,
                (box) => lit.filter((one) => meets(onPage(box), one)).length,
                gap,
                firstOnly
            )
            if (none) {
                cramped?.({ width: floating.width, height: floating.height })
            }
            return chosen === placement
                ? { data: { chosen } }
                : { data: { chosen }, reset: { placement: chosen } }
        }
    }
}

export const DeskClearSides = DeskPlacements
export const PhoneClearSides = ['top', 'bottom', 'left-start', 'right-start'] as const

/** In px, so no rounding on screen lays one over the other. */
const ClearBy = 1

const beside = (placement: PopupPlacement) =>
    placement === 'left-start' || placement === 'right-start'

/**
 * The table slides across to it but not down, so a side counts only where the view has the height.
 */
export function clearPlace(
    order: readonly PopupPlacement[],
    space: BoundingBox,
    size: RectangleDimensions,
    lit: readonly BoundingBox[],
    down: { readonly from: number; readonly to: number },
    gap: number
): { readonly side: PopupPlacement; readonly box: BoundingBox } | undefined {
    const kept = lit.map(({ x, y, width, height }) => ({
        x: x - ClearBy,
        y: y - ClearBy,
        width: width + 2 * ClearBy,
        height: height + 2 * ClearBy
    }))
    for (const side of order) {
        const first = heldOff(side, popupBox(side, space, size), gap)
        const along = beside(side) ? 'y' : 'x'
        const length = beside(side) ? size.height : size.width
        const middle = beside(side) ? space.y + space.height / 2 : space.x + space.width / 2
        const clear = (at: number): boolean => {
            const box = { ...first, [along]: at }
            return (
                at >= middle - length + PointerInset &&
                at <= middle - PointerInset &&
                box.y >= down.from &&
                box.y + box.height <= down.to &&
                !kept.some((one) => meets(box, one))
            )
        }
        const stops = beside(side)
            ? [
                  down.from,
                  down.to - length,
                  ...kept.flatMap((one) => [one.y - length, one.y + one.height])
              ]
            : kept.flatMap((one) => [one.x - length, one.x + one.width])
        const at = [first[along], ...stops]
            .filter(clear)
            .toSorted((a, b) => Math.abs(a - first[along]) - Math.abs(b - first[along]))
            .at(0)
        if (at !== undefined) {
            return { side, box: { ...first, [along]: at } }
        }
    }
    return undefined
}

export function clearPopupPlacement(
    clearOrder: readonly PopupPlacement[],
    order: readonly PopupPlacement[],
    litBoxes: (floating: HTMLElement) => readonly BoundingBox[],
    further: readonly PopupPlacement[],
    { stands, ...options }: SideOptions & { readonly stands: (room?: PopupRoom) => void }
): Middleware[] {
    const { padding = 0, gap = 0 } = options
    const [width, ...rest] = boardPopupPlacement(order, litBoxes, further, options)
    return [
        width,
        standClear(clearOrder, litBoxes, padding, gap, stands),
        ...rest.map((middleware) =>
            unless(middleware, ({ middlewareData }) => middlewareData.standClear?.stands)
        )
    ]
}

/** Room asked for stays until it closes, so the table can't go back and forth between the two. */
export function roomHeld(held?: PopupRoom, now?: PopupRoom): PopupRoom | undefined {
    if (held && !held.stands) {
        return held
    }
    const [was, is] = [held?.stands, now?.stands]
    const same =
        was &&
        is &&
        Math.hypot(was.x - is.x, was.y - is.y) <= 1 &&
        Math.hypot(was.width - is.width, was.height - is.height) <= 1
    return same ? held : now
}

export function unless(
    middleware: Middleware,
    skipped: (state: MiddlewareState) => boolean | undefined
): Middleware {
    return { ...middleware, fn: (state) => (skipped(state) ? {} : middleware.fn(state)) }
}

export interface PopupStand {
    readonly placement: Placement
    readonly x: number
    readonly y: number
}

/** The press that sends puts out the lit spaces while the popup still shrinks away. */
export function leavingInPlace(
    placing: readonly Middleware[],
    leaves: (floating: HTMLElement) => PopupStand | undefined,
    stood: (stand: PopupStand, floating: HTMLElement) => void
): Middleware[] {
    return [
        {
            name: 'leaves',
            fn({ placement, elements }) {
                const stand = leaves(elements.floating)
                if (!stand) {
                    return {}
                }
                return stand.placement === placement
                    ? { x: stand.x, y: stand.y, data: { still: true } }
                    : { data: { still: true }, reset: { placement: stand.placement } }
            }
        },
        ...[
            ...placing,
            {
                name: 'stood',
                fn({ placement, x, y, elements }: MiddlewareState) {
                    stood({ placement, x, y }, elements.floating)
                    return {}
                }
            }
        ].map((middleware) =>
            unless(middleware, ({ middlewareData }) => middlewareData.leaves?.still)
        )
    ]
}

function standClear(
    order: readonly PopupPlacement[],
    litBoxes: (floating: HTMLElement) => readonly BoundingBox[],
    padding: Padding,
    gap: number,
    stands: (room?: PopupRoom) => void
): Middleware {
    return {
        name: 'standClear',
        async fn(state) {
            const { placement, rects, elements } = state
            const { reference, floating } = rects
            const view = await viewRound(state, order[0], padding)
            const page = elements.reference.getBoundingClientRect()
            // A DOMRect's own are not copied by a spread.
            const lit = litBoxes(elements.floating).map((box) => ({
                x: box.x + reference.x - page.x,
                y: box.y + reference.y - page.y,
                width: box.width,
                height: box.height
            }))
            const { width, height } = floating
            const down = { from: view.y, to: view.y + view.height }
            const place = clearPlace(order, reference, { width, height }, lit, down, gap)
            if (!place) {
                stands()
                return { data: { stands: false } }
            }
            const { side, box } = place
            if (side !== placement) {
                return { data: { stands: true }, reset: { placement: side } }
            }
            stands({
                width,
                height,
                side: beside(side) ? 'right' : 'top',
                stands: {
                    x: box.x - reference.x - reference.width / 2,
                    y: box.y - reference.y - reference.height / 2,
                    width,
                    height
                }
            })
            // The shared floater adds the gap after this, so the popup is given touching its space.
            const { x, y } = heldOff(side, box, -gap)
            return { x, y, data: { stands: true } }
        }
    }
}

/** In px, on each side: the padding the shared wrapper gives its view, which clips nothing. */
const FullScreenMargin = 8

export const inFullScreen = (strip: number) => ({
    top: FullScreenMargin,
    left: FullScreenMargin,
    right: FullScreenMargin,
    bottom: FullScreenMargin + strip
})

/** In px. */
export const RowGap = 8

export interface BesideRow {
    readonly stands: BoundingBox
    readonly reference: BoundingBox
    readonly view: BoundingBox
    readonly row: BoundingBox
    readonly lit: readonly BoundingBox[]
    readonly gap: number
}

export function besideRowPlace(
    order: readonly PopupPlacement[],
    { stands, reference, view, row, lit, gap }: BesideRow
): BoundingBox | undefined {
    const covers = (box: BoundingBox) => lit.filter((one) => meets(box, one)).length
    const offTheRow = {
        x: row.x - RowGap,
        y: row.y - RowGap,
        width: row.width + 2 * RowGap,
        height: row.height + 2 * RowGap
    }
    return order
        .map((side) => heldOff(side, slidInto(side, reference, stands, view), gap))
        .filter((box) => holds(view, box, HalfPixel) && !meets(box, offTheRow))
        .reduce<BoundingBox | undefined>(
            (best, box) => (covers(box) < covers(best ?? stands) ? box : best),
            undefined
        )
}

export function besideTheRow(
    order: readonly PopupPlacement[],
    litBoxes: (floating: HTMLElement) => readonly BoundingBox[],
    rowOf: (floating: HTMLElement) => BoundingBox | undefined,
    gap: number,
    padding: Padding
): Middleware {
    return {
        name: 'besideTheRow',
        async fn(state) {
            const { placement, x, y, rects, elements } = state
            const { reference, floating } = rects
            const row = rowOf(elements.floating)
            const side = order.find((one) => one === placement)
            if (!row || !side) {
                return {}
            }
            const page = elements.reference.getBoundingClientRect()
            const onGround = (box: BoundingBox): BoundingBox => ({
                x: box.x + reference.x - page.x,
                y: box.y + reference.y - page.y,
                width: box.width,
                height: box.height
            })
            const { width, height } = floating
            const box = besideRowPlace(order, {
                stands: heldOff(side, { x, y, width, height }, gap),
                reference,
                view: await viewRound(state, order[0], padding),
                row: onGround(row),
                lit: litBoxes(elements.floating).map(onGround),
                gap
            })
            if (!box) {
                return {}
            }
            // The shared floater adds the gap after this, on the side it took.
            const touching = heldOff(side, box, -gap)
            return { x: touching.x, y: touching.y }
        }
    }
}

export type PopupEdge = 'top' | 'right' | 'bottom' | 'left'

/** The round corner, and half the pointer. */
export const PointerInset = 20

export function pointerPlace(
    placement: Placement,
    popup: BoundingBox,
    space: BoundingBox
): { readonly edge: PopupEdge; readonly at: number } {
    const along = (middle: number, start: number, length: number) =>
        Math.max(PointerInset, Math.min(middle - start, length - PointerInset))
    const across = along(space.x + space.width / 2, popup.x, popup.width)
    const down = along(space.y + space.height / 2, popup.y, popup.height)
    if (placement.startsWith('top')) {
        return { edge: 'bottom', at: across }
    }
    if (placement.startsWith('bottom')) {
        return { edge: 'top', at: across }
    }
    return { edge: placement.startsWith('left') ? 'right' : 'left', at: down }
}

export function pointAtSpace(): Middleware {
    return {
        name: 'pointAtSpace',
        fn({ x, y, placement, rects, elements }) {
            const { width, height } = rects.floating
            const { edge, at } = pointerPlace(placement, { x, y, width, height }, rects.reference)
            elements.floating.dataset.popupEdge = edge
            elements.floating.style.setProperty('--popup-pointer', `${at}px`)
            return {}
        }
    }
}
