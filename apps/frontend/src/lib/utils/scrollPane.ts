import type { Point } from '@tabletop/common'
import {
    SCROLL_AXES,
    scrollsAlong,
    visualClientRect,
    type ScrollAxis
} from '@tabletop/frontend-components'
import type { ScrollExtent } from './thumbGeometry'

export type Edges = Pick<DOMRectReadOnly, 'left' | 'top' | 'right' | 'bottom'>

const TOP_LAYER = ':is(dialog:modal, :popover-open, :fullscreen)'

const REVERSED_BY = { x: 'row-reverse', y: 'column-reverse' } as const satisfies Record<
    ScrollAxis,
    string
>

export class ScrollPane {
    private readonly clips: Element[]

    private constructor(readonly element: HTMLElement) {
        this.clips = ScrollPane.clippingAncestors(element)
    }

    static of(target: EventTarget | null) {
        return ScrollPane.canBe(target) ? new ScrollPane(target) : undefined
    }

    static nearest(target: Element, axis: ScrollAxis) {
        for (const current of ScrollPane.scrollingTogetherWith(target))
            if (ScrollPane.canBe(current) && ScrollPane.scrolls(current, axis))
                return new ScrollPane(current)
        return undefined
    }

    get isInTopLayer() {
        return this.element.closest(TOP_LAYER) !== null
    }

    get hasResizeGrip() {
        return getComputedStyle(this.element).resize !== 'none'
    }

    get isPointedAtOrFocused() {
        return this.element.matches(':hover, :focus-within')
    }

    scrollsAlong(axis: ScrollAxis) {
        return this.element.isConnected && ScrollPane.scrolls(this.element, axis)
    }

    visibleEdges(): Edges {
        const windowEdges = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }
        return [this.element, ...this.clips].reduce<Edges>((edges, clip) => {
            const inner = ScrollPane.paddingEdges(clip)
            return {
                left: Math.max(edges.left, inner.left),
                top: Math.max(edges.top, inner.top),
                right: Math.min(edges.right, inner.right),
                bottom: Math.min(edges.bottom, inner.bottom)
            }
        }, windowEdges)
    }

    extent(axis: ScrollAxis): ScrollExtent {
        const { viewport, range } = SCROLL_AXES[axis]
        const reach = range(this.element)
        return {
            viewport: viewport(this.element),
            range: reach,
            offset: this.position(axis) + (this.startsAtEnd(axis) ? reach : 0)
        }
    }

    get positions(): Point {
        return { x: this.position('x'), y: this.position('y') }
    }

    position(axis: ScrollAxis) {
        return this.element[SCROLL_AXES[axis].position]
    }

    scrollTo(axis: ScrollAxis, position: number) {
        const destination = SCROLL_AXES[axis].windowScroll(position)
        this.element.scrollTo({ ...destination, behavior: 'instant' })
    }

    isOnTopAt({ x, y }: Point) {
        return this.scrollsWithPane(document.elementFromPoint(x, y))
    }

    scrollsWithPane(target: EventTarget | null | undefined) {
        if (!(target instanceof Element)) return false
        for (const current of ScrollPane.scrollingTogetherWith(target))
            if (current === this.element) return true
        return false
    }

    /** The page's own scrollbar stays the browser's, so the document's elements are never panes. */
    private static canBe(element: unknown): element is HTMLElement {
        return (
            element instanceof HTMLElement &&
            element !== document.body &&
            element !== document.documentElement
        )
    }

    /** Firefox computes a textarea's overflow as visible, and scrolls it. */
    private static scrolls(element: HTMLElement, axis: ScrollAxis) {
        if (scrollsAlong(element, axis)) return true
        const { overflow, overflows } = SCROLL_AXES[axis]
        return (
            element instanceof HTMLTextAreaElement &&
            overflow(getComputedStyle(element)) === 'visible' &&
            overflows(element)
        )
    }

    private static *scrollingTogetherWith(element: Element) {
        for (
            let current: Element | null = element;
            current && current !== document.body;
            current = current.parentElement
        ) {
            yield current
            if (current.matches(TOP_LAYER) || getComputedStyle(current).position === 'fixed') return
        }
    }

    private static clippingAncestors(element: HTMLElement) {
        const clips: Element[] = []
        for (const current of ScrollPane.scrollingTogetherWith(element)) {
            const { display, overflowX, overflowY } = getComputedStyle(current)
            const clipping = overflowX !== 'visible' || overflowY !== 'visible'
            if (current !== element && clipping && display !== 'contents') clips.push(current)
        }
        return clips
    }

    private static paddingEdges(element: Element): Edges {
        const rect = visualClientRect(element)
        if (!(element instanceof HTMLElement) || element.offsetWidth === 0) return rect
        const scale = rect.width / element.offsetWidth
        const left = rect.left + element.clientLeft * scale
        const top = rect.top + element.clientTop * scale
        return {
            left,
            top,
            right: left + element.clientWidth * scale,
            bottom: top + element.clientHeight * scale
        }
    }

    private startsAtEnd(axis: ScrollAxis) {
        const { display, flexDirection, direction } = getComputedStyle(this.element)
        const reversed = display.includes('flex') && flexDirection === REVERSED_BY[axis]
        return axis === 'x' && direction === 'rtl' ? !reversed : reversed
    }
}
