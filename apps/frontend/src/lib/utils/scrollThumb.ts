import type { Point } from '@tabletop/common'
import type { ScrollAxis } from '@tabletop/frontend-components'
import type { Edges, ScrollPane } from './scrollPane'
import { scrollForThumbTravel, thumbSpan } from './thumbGeometry'

const THICKNESS = 8
const HELD_THICKNESS = 12
/** A thicker thumb would take the presses meant for a tab strip. */
const MIN_BREADTH_TO_THICKEN = 60
const EDGE = 14
const RESIZE_GRIP = 16
const LINGER_MS = 900
/** Clear of a pane's rounded corners. */
const COVER_CHECK_INSET = 6

const SIDES = {
    x: { start: 'left', end: 'right', crossStart: 'top', crossEnd: 'bottom', cross: 'y' },
    y: { start: 'top', end: 'bottom', crossStart: 'left', crossEnd: 'right', cross: 'x' }
} as const satisfies Record<ScrollAxis, unknown>

export class ScrollThumb {
    pane?: ScrollPane
    private hideAt = 0
    private drawnAt?: Edges

    constructor(
        readonly axis: ScrollAxis,
        private readonly element: HTMLElement
    ) {}

    get isVisible() {
        return this.drawnAt !== undefined
    }

    reveal(pane: ScrollPane) {
        this.pane = pane
        this.hideAt = performance.now() + LINGER_MS
    }

    hide() {
        this.pane = undefined
        this.conceal()
    }

    draw(now: number, pointedAt: boolean, dragged: boolean) {
        const held = pointedAt || dragged
        if (held) this.hideAt = now + LINGER_MS
        if (!this.pane || now > this.hideAt || !this.pane.scrollsAlong(this.axis)) {
            this.hide()
            return
        }
        const edges = this.thumbEdges(this.pane, held)
        if (!dragged && this.isCovered(this.pane, edges)) {
            this.conceal()
            return
        }
        this.drawnAt = edges
        this.element.style.transform = `translate(${edges.left}px, ${edges.top}px)`
        this.element.style.width = `${edges.right - edges.left}px`
        this.element.style.height = `${edges.bottom - edges.top}px`
        this.element.classList.add('visible')
        this.element.classList.toggle('held', held)
    }

    isOver(point: Point) {
        return this.drawnAt !== undefined && this.contains(this.drawnAt, point)
    }

    isAtEdge(pane: ScrollPane, point: Point) {
        const { crossEnd, cross } = SIDES[this.axis]
        const edges = pane.visibleEdges()
        return this.contains(edges, point) && edges[crossEnd] - point[cross] <= EDGE
    }

    scrollForTravel(pane: ScrollPane, travel: number) {
        return scrollForThumbTravel(this.track(pane).length, pane.extent(this.axis), travel)
    }

    private contains(edges: Edges, { x, y }: Point) {
        return x >= edges.left && x < edges.right && y >= edges.top && y < edges.bottom
    }

    private conceal() {
        this.drawnAt = undefined
        this.element.classList.remove('visible', 'held')
    }

    private isCovered(pane: ScrollPane, { left, top, right, bottom }: Edges) {
        const inset = { x: (right - left) / 2, y: (bottom - top) / 2 }
        inset[this.axis] = Math.min(inset[this.axis], COVER_CHECK_INSET)
        return [
            { x: left + inset.x, y: top + inset.y },
            { x: (left + right) / 2, y: (top + bottom) / 2 },
            { x: right - inset.x, y: bottom - inset.y }
        ].some((point) => !pane.isOnTopAt(point))
    }

    private track(pane: ScrollPane) {
        const { start, end, crossStart, crossEnd, cross } = SIDES[this.axis]
        const edges = pane.visibleEdges()
        const otherBar = pane.scrollsAlong(cross) ? HELD_THICKNESS : 0
        const corner = pane.hasResizeGrip ? RESIZE_GRIP : otherBar
        return {
            start: edges[start],
            length: Math.max(0, edges[end] - edges[start] - corner),
            crossEdge: edges[crossEnd],
            breadth: edges[crossEnd] - edges[crossStart]
        }
    }

    private thumbEdges(pane: ScrollPane, held: boolean): Edges {
        const { start, end, crossStart, crossEnd } = SIDES[this.axis]
        const track = this.track(pane)
        const span = thumbSpan(track.length, pane.extent(this.axis))
        const thickens = held && track.breadth >= MIN_BREADTH_TO_THICKEN
        const edges = { left: 0, top: 0, right: 0, bottom: 0 }
        edges[start] = track.start + span.start
        edges[end] = edges[start] + span.length
        edges[crossEnd] = track.crossEdge
        edges[crossStart] = track.crossEdge - (thickens ? HELD_THICKNESS : THICKNESS)
        return edges
    }
}
