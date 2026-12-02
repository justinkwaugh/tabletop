import { drawPyramid, pyramidSlots } from '$lib/board/pyramid.js'
import type { DrawnPiece } from '$lib/board/pieces.js'
import type { BoardView } from '$lib/board/view.js'

// Draws a turning piece's frame straight onto the elements Pyramid.svelte laid down for its turn,
// and its shadow, rather than through Svelte state every frame. Pyramid lays a turning piece down
// with the same elements in every pose, so each slot's attributes go to the element in its place.
export function paintPyramid(
    view: BoardView,
    drawn: DrawnPiece,
    body: SVGGElement | undefined,
    shadow: SVGElement | undefined
) {
    const drawing = drawPyramid(view, drawn.color, drawn.size, drawn.pose)
    shadow?.setAttribute('points', drawing.shadow)
    const group = body?.querySelector('g.pyramid')
    const slots = pyramidSlots(drawing, drawn.color, true)
    // Not yet laid down for the turn: Svelte draws the frame it was given.
    if (!group || group.children.length !== slots.length) return
    slots.forEach((slot, index) => {
        const node = group.children[index]
        if (node?.tagName !== slot.tag) return
        for (const [name, value] of Object.entries(slot.attrs)) {
            node.setAttribute(name, String(value))
        }
    })
}
