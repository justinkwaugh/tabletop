import type { Point } from '@tabletop/common'
import type { ScrollAxis } from '@tabletop/frontend-components'
import { ScrollPane } from './scrollPane'
import { ScrollThumb } from './scrollThumb'

const OVERLAY_CLASS = 'overlay-scrollbars'

type Drag = {
    thumb: ScrollThumb
    pane: ScrollPane
    pointerId: number
    from: Point
    position: number
}

/**
 * The thumbs take no pointer events. A press on one is caught on its way to the pane underneath, so
 * a thumb over a modal dialog is not inert and grabbing one never counts as a click outside.
 */
export class ScrollThumbController {
    private readonly thumbs: Record<ScrollAxis, ScrollThumb>
    private readonly listeners = new AbortController()
    private readonly lastPositions = new WeakMap<HTMLElement, Point>()
    private pointerAt?: Point
    private pointerTarget?: Element
    private sidewaysPane?: ScrollPane
    private pointerMoved = false
    private lastPressed: EventTarget | null = null
    private pressTaken = false
    private drag?: Drag
    private frame?: number

    constructor(
        private readonly layer: HTMLElement,
        elements: Record<ScrollAxis, HTMLElement>
    ) {
        this.thumbs = {
            x: new ScrollThumb('x', elements.x),
            y: new ScrollThumb('y', elements.y)
        }
        document.documentElement.classList.add(OVERLAY_CLASS)
        layer.showPopover()

        const { signal } = this.listeners
        const watching = { capture: true, passive: true, signal }
        const intercepting = { capture: true, signal }
        document.addEventListener('scroll', this.onScroll, watching)
        document.documentElement.addEventListener('pointerleave', this.onPointerLeave, { signal })
        window.addEventListener('pointermove', this.onPointerMove, intercepting)
        window.addEventListener('pointerdown', this.onPointerDown, intercepting)
        window.addEventListener('pointerup', this.onPointerEnd, intercepting)
        window.addEventListener('pointercancel', this.onPointerEnd, intercepting)
        window.addEventListener('lostpointercapture', this.onCaptureLost, intercepting)
        for (const type of ['mousedown', 'mouseup', 'click', 'dblclick'] as const)
            window.addEventListener(type, this.onMousePress, intercepting)
    }

    destroy() {
        this.listeners.abort()
        if (this.frame !== undefined) cancelAnimationFrame(this.frame)
        this.thumbs.x.hide()
        this.thumbs.y.hide()
        this.layer.hidePopover()
        document.documentElement.classList.remove(OVERLAY_CLASS)
    }

    private reveal(axis: ScrollAxis, pane: ScrollPane) {
        if (this.drag) return
        const thumb = this.thumbs[axis]
        const appearing = !thumb.isVisible || thumb.pane?.element !== pane.element
        if (appearing && pane.isInTopLayer) this.raiseLayer()
        thumb.reveal(pane)
        this.scheduleFrame()
    }

    /** The top layer stacks in the order its elements were shown. */
    private raiseLayer() {
        this.layer.hidePopover()
        this.layer.showPopover()
    }

    private scheduleFrame() {
        this.frame ??= requestAnimationFrame(this.onFrame)
    }

    private readonly onFrame = (now: number) => {
        this.frame = undefined
        if (this.pointerMoved && !this.drag) this.followPointer()
        this.pointerMoved = false
        for (const thumb of [this.thumbs.x, this.thumbs.y]) {
            const pointedAt = this.pointerAt !== undefined && thumb.isOver(this.pointerAt)
            thumb.draw(now, !this.drag && pointedAt, this.drag?.thumb === thumb)
            if (thumb.pane) this.scheduleFrame()
        }
    }

    private followPointer() {
        const { pointerTarget: target, pointerAt: at } = this
        const previous = this.sidewaysPane
        this.sidewaysPane = undefined
        if (!target || !at) return
        const sideways = this.nearestPane(target, 'x')
        const upright = this.nearestPane(target, 'y')
        this.sidewaysPane = sideways
        const entered = sideways && !sideways.scrollsWithPane(previous?.element)
        if (sideways && (entered || this.thumbs.x.isAtEdge(sideways, at)))
            this.reveal('x', sideways)
        if (upright && this.thumbs.y.isAtEdge(upright, at)) this.reveal('y', upright)
    }

    /** Notes where the pane is, so that its first scroll shows only the bar that moves. */
    private nearestPane(target: Element, axis: ScrollAxis) {
        const pane = ScrollPane.nearest(target, axis)
        if (pane && !this.lastPositions.has(pane.element))
            this.lastPositions.set(pane.element, pane.positions)
        return pane
    }

    private isInUse(pane: ScrollPane) {
        return pane.isPointedAtOrFocused || pane.scrollsWithPane(this.lastPressed)
    }

    private readonly onScroll = (event: Event) => {
        const pane = ScrollPane.of(event.target)
        if (!pane) return
        const last = this.lastPositions.get(pane.element) ?? { x: 0, y: 0 }
        const position = pane.positions
        this.lastPositions.set(pane.element, position)
        if (!this.isInUse(pane)) return
        if (position.x !== last.x) this.reveal('x', pane)
        if (position.y !== last.y) this.reveal('y', pane)
    }

    private readonly onPointerLeave = () => {
        if (this.drag) return
        this.pointerAt = undefined
        this.pointerTarget = undefined
        this.sidewaysPane = undefined
    }

    private readonly onPointerMove = (event: PointerEvent) => {
        if (this.drag) {
            if (event.pointerId !== this.drag.pointerId) return
            event.stopImmediatePropagation()
            this.dragTo(this.drag, { x: event.clientX, y: event.clientY })
            return
        }
        if (event.pointerType === 'touch') return
        if (event.buttons !== 0) {
            this.pointerAt = undefined
            return
        }
        this.pointerAt = { x: event.clientX, y: event.clientY }
        this.pointerTarget = event.target instanceof Element ? event.target : undefined
        this.pointerMoved = true
        this.scheduleFrame()
    }

    private readonly onPointerDown = (event: PointerEvent) => {
        this.lastPressed = event.target
        this.pressTaken = false
        if (event.pointerType === 'touch' || event.button !== 0) return
        const at = { x: event.clientX, y: event.clientY }
        const thumb = [this.thumbs.x, this.thumbs.y].find((candidate) => candidate.isOver(at))
        const pane = thumb?.pane
        if (!thumb || !pane?.scrollsWithPane(event.target)) return
        event.preventDefault()
        event.stopImmediatePropagation()
        pane.element.setPointerCapture(event.pointerId)
        this.drag = {
            thumb,
            pane,
            pointerId: event.pointerId,
            from: at,
            position: pane.position(thumb.axis)
        }
        this.pressTaken = true
        this.scheduleFrame()
    }

    private dragTo({ thumb, pane, from, position }: Drag, at: Point) {
        const travel = at[thumb.axis] - from[thumb.axis]
        pane.scrollTo(thumb.axis, position + thumb.scrollForTravel(pane, travel))
        this.pointerAt = at
        this.scheduleFrame()
    }

    private readonly onPointerEnd = (event: PointerEvent) => {
        if (event.pointerId !== this.drag?.pointerId) return
        event.stopImmediatePropagation()
        this.drag = undefined
        this.scheduleFrame()
    }

    private readonly onCaptureLost = (event: PointerEvent) => {
        if (event.pointerId === this.drag?.pointerId) this.drag = undefined
    }

    /** Clicks from the keyboard or a script have no `detail`. */
    private readonly onMousePress = (event: MouseEvent) => {
        if (!this.pressTaken || event.detail === 0) return
        event.preventDefault()
        event.stopImmediatePropagation()
    }
}
