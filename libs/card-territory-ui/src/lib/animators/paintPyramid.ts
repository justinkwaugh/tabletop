import { drawPyramid, pyramidSlots, type PyramidColor, type PyramidPose } from '../board/pyramid.js'
import type { PyramidSize } from '@tabletop/card-territory'
import type { BoardView } from '../board/view.js'
import { put } from './svgPose.js'

export type Painted = { color: PyramidColor; size: PyramidSize; pose: PyramidPose }

// Draws a turning pyramid's frame straight onto the elements Pyramid.svelte laid down for its
// turn, rather than through Svelte state every frame. Pyramid lays a turning pyramid down with
// the same elements in every pose, so each slot's attributes go to the element in its place.
export function paintPyramid(view: BoardView, painted: Painted, node: SVGGElement | undefined) {
    const group = node?.querySelector('g.pyramid')
    const slotGroup = group?.querySelector('g.slots')
    if (!group || !slotGroup) return
    const drawing = drawPyramid(view, painted.color, painted.size, painted.pose)
    const shadow = group.querySelector<SVGPolygonElement>('polygon.shadow')
    if (shadow) put(shadow, 'points', drawing.shadow)
    const slots = pyramidSlots(drawing, painted.color, true)
    // Not yet laid down for the turn: Svelte draws the frame it was given.
    if (slotGroup.children.length !== slots.length) return
    slots.forEach((slot, index) => {
        const element = slotGroup.children[index]
        if (!(element instanceof SVGElement) || element.tagName !== slot.tag) return
        for (const [name, value] of Object.entries(slot.attrs)) {
            put(element, name, value)
        }
    })
}
