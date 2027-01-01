import type { BoundingBox, RectangleDimensions } from '@tabletop/common'

export const ViewEdges = ['left', 'right', 'top', 'bottom'] as const
export type ViewEdge = (typeof ViewEdges)[number]

/** In px. */
export const EdgeGlowSize = { deep: 26, long: 110 } as const

/** In px. */
export interface EdgeGlow {
    readonly edge: ViewEdge
    readonly at: number
    /** In px. */
    readonly off?: number
}

/** In px. */
export interface GlowColumn {
    readonly wide: number
    readonly foot: number
}

export type GlowColumns = Partial<Readonly<Record<'left' | 'right', GlowColumn>>>

export interface GlowSource extends BoundingBox {
    readonly drawn?: BoundingBox
    readonly past?: ViewEdge
}

/** In px: no more than rounding. */
const CutLeast = 0.5

function edgesCutting(box: BoundingBox, view: RectangleDimensions): ViewEdge[] {
    const past: Record<ViewEdge, number> = {
        left: -box.x,
        right: box.x + box.width - view.width,
        top: -box.y,
        bottom: box.y + box.height - view.height
    }
    return ViewEdges.filter((edge) => past[edge] > CutLeast)
}

export function edgePast(box: BoundingBox, view: RectangleDimensions): ViewEdge | undefined {
    if (box.x + box.width <= 0) {
        return 'left'
    }
    if (box.x >= view.width) {
        return 'right'
    }
    if (box.y + box.height <= 0) {
        return 'top'
    }
    return box.y >= view.height ? 'bottom' : undefined
}

function runsOf(places: readonly number[]): number[][] {
    const runs: number[][] = []
    for (const at of places.toSorted((a, b) => a - b)) {
        const run = runs.at(-1)
        if (run && at - run[0] <= EdgeGlowSize.long / 2) {
            run.push(at)
        } else {
            runs.push([at])
        }
    }
    return runs
}

/** In the view's own px, from its top left. */
export function edgeGlows(
    lit: readonly GlowSource[],
    view: RectangleDimensions,
    columns: GlowColumns = {}
): EdgeGlow[] {
    if (!(view.width > 0 && view.height > 0)) {
        return []
    }
    const marked = lit.map((box) => {
        const past = box.past ?? edgePast(box, view)
        return { box, on: past ? [past] : box.drawn ? edgesCutting(box.drawn, view) : [] }
    })
    return ViewEdges.flatMap((edge) => {
        const down = edge === 'left' || edge === 'right'
        const along = down ? view.height : view.width
        const half = Math.min(EdgeGlowSize.long, along) / 2
        const reach = edge === 'top' ? 0 : view.height - EdgeGlowSize.deep
        const over = (side: 'left' | 'right') => {
            const column = down ? undefined : columns[side]
            return column && column.foot > reach ? column.wide : 0
        }
        const least = over('left') + half
        const most = along - over('right') - half
        const places = marked
            .filter(({ on }) => on.includes(edge))
            .map(({ box }) => (down ? box.y + box.height / 2 : box.x + box.width / 2))
            .map((at) => Math.max(least, Math.min(at, most)))
        const column = edge === 'left' || edge === 'right' ? columns[edge] : undefined
        return runsOf(places).map((run) => {
            const at = (run[0] + run[run.length - 1]) / 2
            return column && at - half < column.foot ? { edge, at, off: column.wide } : { edge, at }
        })
    })
}
