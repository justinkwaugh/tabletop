import type { Attachment } from 'svelte/attachments'

// How far a press travels before it is a drag rather than a tap.
const DRAG_THRESHOLD = 8

export type HandDrag = {
    // Whether a press on the card may drag it, asked as it is pressed.
    may: () => boolean
    // Whether the press has become something else before it travelled, and drags nothing.
    taken: () => boolean
    // The drag has begun, the pointer `DRAG_THRESHOLD` from where it was pressed.
    start: () => void
    // The pointer's travel from where it was pressed, on screen.
    move: (dx: number, dy: number) => void
    // Let go of after a drag, or lost to the browser (`cancelled`).
    end: (cancelled: boolean) => void
}

type Press = {
    element: HTMLElement
    drag: HandDrag
    x: number
    y: number
    pointerId: number
    dragging: boolean
}

const drags = new Map<HTMLElement, HandDrag>()
const unselectable = new Set<HTMLElement>()
let press: Press | undefined
let selectionHeld = false
// After a drag, the click the browser may send as it is let go, wherever it lands and however
// late, is no tap: it is swallowed, until the next press or key. Kept apart from the card dragged,
// which may be gone by then, played, leaving the card that was under it to take the click.
let swallowing = false

// Added once, as the page loads: WebKit restyles the whole page whenever a pointer listener is
// added or removed anywhere (docs/phone-rendering.md), which froze a phone as each move ended and
// its hand was offered.
if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', pressed, true)
    window.addEventListener('pointermove', moved, true)
    window.addEventListener('pointerup', (event) => lifted(event, false), true)
    window.addEventListener('pointercancel', (event) => lifted(event, true), true)
    window.addEventListener('keydown', () => (swallowing = false), true)
    window.addEventListener('click', swallowClick, true)
    window.addEventListener('selectstart', holdSelection, true)
}

function holding<T extends HTMLElement>(elements: Iterable<T>, target: EventTarget | null) {
    if (!(target instanceof Node)) return undefined
    for (const element of elements) if (element.contains(target)) return element
    return undefined
}

function pressed(event: PointerEvent) {
    swallowing = false
    if (event.button !== 0 || !event.isPrimary) return
    selectionHeld = holding(unselectable, event.target) !== undefined
    const element = holding(drags.keys(), event.target)
    const drag = element && drags.get(element)
    if (!element || !drag?.may()) return
    letGo(true)
    press = {
        element,
        drag,
        x: event.clientX,
        y: event.clientY,
        pointerId: event.pointerId,
        dragging: false
    }
}

function moved(event: PointerEvent) {
    if (!press || event.pointerId !== press.pointerId) return
    const dx = event.clientX - press.x
    const dy = event.clientY - press.y
    const { element, drag } = press
    if (!press.dragging) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return
        if (drag.taken()) {
            letGo(true)
            return
        }
        press.dragging = true
        if (element.isConnected) element.setPointerCapture(event.pointerId)
        drag.start()
    }
    drag.move(dx, dy)
}

function lifted(event: PointerEvent, cancelled: boolean) {
    selectionHeld = false
    if (event.pointerId !== press?.pointerId) return
    if (press.dragging && !cancelled) swallowing = true
    letGo(cancelled)
}

function letGo(cancelled: boolean) {
    const last = press
    press = undefined
    if (last?.dragging) last.drag.end(cancelled)
}

function swallowClick(event: MouseEvent) {
    if (!swallowing) return
    swallowing = false
    event.stopPropagation()
    event.preventDefault()
}

function holdSelection(event: Event) {
    if (selectionHeld) event.preventDefault()
}

// A press anywhere on the hand, on a card or between them, draggable or not, selects no text as
// the mouse sweeps on over the page, until it is let go: the hand itself is unselectable, but a
// browser starts a selection from the text the pointer reaches.
export const noTextSelection: Attachment<HTMLElement> = (element) => {
    unselectable.add(element)
    return () => unselectable.delete(element)
}

// Drags a card of the hand with the pointer. A press that never travels past the threshold stays
// a tap, its click untouched; after a drag the click that follows is swallowed, so the card is
// not also tapped. The pointer is followed over the whole window from the press, as a mouse soon
// leaves the strip of the card it pressed for the card over it, and captured once the drag
// begins, so the card keeps it wherever it goes.
export function handDrag(drag: HandDrag): Attachment<HTMLElement> {
    return (element) => {
        drags.set(element, drag)
        return () => {
            drags.delete(element)
            if (press?.element === element) letGo(true)
        }
    }
}
