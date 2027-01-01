import type { Middleware, MiddlewareState, ReferenceElement } from '@floating-ui/dom'
import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import { TableArea } from '$lib/utils/boardGeometry.js'
import type { TableView } from '$lib/utils/tableView.js'
import { HalfPixel } from './popupPlacement.js'

/** From the drawn table's own corner. */
export interface ViewAsked {
    readonly rect: BoundingBox
    readonly maxScale: number
    readonly padding: Point
    readonly align?: 'top'
}

/** In board units. */
export interface TableDrawn {
    readonly height: number
    readonly middled: boolean
}

/**
 * The shared ScalingWrapper's own sum for a focus (`getViewForFocusTarget` and its clamp), told
 * beforehand.
 */
export function viewAtRest(
    { rect, maxScale, padding, align }: ViewAsked,
    view: RectangleDimensions,
    table: TableDrawn
): TableView | undefined {
    const { width: across } = TableArea
    const least = Math.min(view.width / across, view.height / table.height, 1)
    const fits = Math.min(
        (view.width - 2 * padding.x) / rect.width,
        (view.height - 2 * padding.y) / rect.height,
        maxScale
    )
    const scale = Math.min(1, Math.max(least, fits))
    if (!(scale > 0)) {
        return undefined
    }
    const width = view.width / scale
    const height = view.height / scale
    const within = (at: number, spare: number, short: number) =>
        spare > 0 ? Math.max(0, Math.min(at, spare)) : short
    const x = rect.x + rect.width / 2 - width / 2
    const y = align === 'top' ? rect.y - padding.y / scale : rect.y + rect.height / 2 - height / 2
    const [spareAcross, spareDown] = [across - width, table.height - height]
    return {
        x: TableArea.x + within(x, spareAcross, spareAcross / 2),
        y: TableArea.y + within(y, spareDown, table.middled ? spareDown / 2 : 0),
        width,
        height,
        scale
    }
}

export type ToRest = (box: BoundingBox) => BoundingBox

export function toRestOf(drawn: TableView, rest: TableView, view: Point): ToRest | undefined {
    const off = Math.hypot(rest.x - drawn.x, rest.y - drawn.y) * rest.scale
    const grown = rest.scale / drawn.scale
    if (off < HalfPixel && Math.abs(grown - 1) * drawn.width * drawn.scale < HalfPixel) {
        return undefined
    }
    const { scale } = rest
    return ({ x, y, width, height }) => ({
        x: view.x + (drawn.x - rest.x) * scale + (x - view.x) * grown,
        y: view.y + (drawn.y - rest.y) * scale + (y - view.y) * grown,
        width: width * grown,
        height: height * grown
    })
}

export function ridesBy(popup: BoundingBox, rest: BoundingBox, now: BoundingBox): Point {
    const along = (middle: number, from: number, length: number) =>
        length > 0 ? Math.max(0, Math.min(1, (middle - from) / length)) : 0
    const across = along(popup.x + popup.width / 2, rest.x, rest.width)
    const down = along(popup.y + popup.height / 2, rest.y, rest.height)
    return {
        x: now.x + across * now.width - rest.x - across * rest.width,
        y: now.y + down * now.height - rest.y - down * rest.height
    }
}

const boxOf = (element: ReferenceElement): BoundingBox => {
    const { x, y, width, height } = element.getBoundingClientRect()
    return { x, y, width, height }
}

interface AtRest {
    readonly space?: BoundingBox
    readonly surface: Point
}

/** `toRest` is read as each placement begins. */
export function placedAtRest(
    placing: readonly Middleware[],
    toRest: () => ToRest | undefined
): Middleware[] {
    const restOf = ({ middlewareData }: MiddlewareState): AtRest | undefined =>
        middlewareData.atRest
    const seen = (state: MiddlewareState): MiddlewareState => {
        const space = restOf(state)?.space
        const { reference, floating } = state.elements
        if (!space) {
            return state
        }
        const { x, y, width, height } = space
        const getBoundingClientRect = () => ({
            ...space,
            left: x,
            top: y,
            right: x + width,
            bottom: y + height
        })
        // The Floater's own reference is virtual too, and names the element whose view clips it.
        return {
            ...state,
            elements: { floating, reference: { ...reference, getBoundingClientRect } }
        }
    }
    return [
        {
            name: 'atRest',
            fn(state) {
                const { reference } = state.rects
                const drawn = boxOf(state.elements.reference)
                const { space, surface }: AtRest = restOf(state) ?? {
                    space: toRest()?.(drawn),
                    surface: { x: reference.x - drawn.x, y: reference.y - drawn.y }
                }
                const data = { space, surface }
                if (!space) {
                    return { data }
                }
                const at = { ...space, x: space.x + surface.x, y: space.y + surface.y }
                return at.x === reference.x && at.y === reference.y && at.width === reference.width
                    ? { data }
                    : { data, reset: { rects: { ...state.rects, reference: at } } }
            }
        },
        ...placing.map((middleware) => ({
            ...middleware,
            fn: (state: MiddlewareState) => middleware.fn(seen(state))
        })),
        {
            name: 'rides',
            fn(state) {
                const { x, y, rects, elements } = state
                const { space, surface } = restOf(state) ?? {}
                if (!space || !surface) {
                    return {}
                }
                const { width, height } = rects.floating
                const popup = { x: x - surface.x, y: y - surface.y, width, height }
                const by = ridesBy(popup, space, boxOf(elements.reference))
                return { x: x + by.x, y: y + by.y }
            }
        }
    ]
}
