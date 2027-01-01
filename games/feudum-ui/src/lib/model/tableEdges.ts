import type { BoundingBox } from '@tabletop/common'
import { TableArea } from '$lib/utils/boardGeometry.js'
import type { TableView } from '$lib/utils/tableView.js'
import { overlapOf } from './boxes.js'
import type { ViewEdge } from './edgeGlows.js'

/** In px. */
export const EdgeShade = { across: 34, down: 24 }

/** In board units. */
const LeastPast = 8

/** In board units. */
export function edgesWithMore({ x, y, width, height }: BoundingBox): ViewEdge[] {
    const past: readonly (readonly [ViewEdge, number])[] = [
        ['left', x - TableArea.x],
        ['right', TableArea.x + TableArea.width - (x + width)],
        ['top', y - TableArea.y],
        ['bottom', TableArea.y + TableArea.height - (y + height)]
    ]
    return past.flatMap(([edge, more]) => (more > LeastPast ? [edge] : []))
}

/** In board units. */
export function edgesOverAsked(view: TableView, asked: readonly BoundingBox[]): ViewEdge[] {
    const { x, y, width, height, scale } = view
    const across = EdgeShade.across / scale
    const down = EdgeShade.down / scale
    const shades: readonly (readonly [ViewEdge, BoundingBox])[] = [
        ['left', { x, y, width: across, height }],
        ['right', { x: x + width - across, y, width: across, height }],
        ['top', { x, y, width, height: down }],
        ['bottom', { x, y: y + height - down, width, height: down }]
    ]
    return shades.flatMap(([edge, shade]) =>
        asked.some((box) => overlapOf(box, shade) > 0) ? [edge] : []
    )
}
