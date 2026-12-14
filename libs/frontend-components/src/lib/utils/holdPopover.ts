import type { Point } from '@tabletop/common'

const HoldPopoverMs = 380
const HoldPopoverMoveLimitPx = 10

function isDisabledButton(element: HTMLElement): boolean {
    return element instanceof HTMLButtonElement && element.disabled
}

/**
 * Closes a manual popover opened from an anchor: a press outside both, or Escape. A press on the
 * anchor is left to its trigger, unless the anchor has become disabled.
 */
export function closeOnOutsidePressOrEscape(
    element: HTMLElement,
    anchor: HTMLElement | undefined,
    onclose: () => void
): () => void {
    const onPointerDown = (event: PointerEvent) => {
        const target = event.target
        if (!(target instanceof Node)) return
        if (element.contains(target)) return
        if (anchor && !isDisabledButton(anchor) && anchor.contains(target)) return
        onclose()
    }
    const onKeyDown = (event: KeyboardEvent) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return
        event.preventDefault()
        onclose()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
        document.removeEventListener('pointerdown', onPointerDown, true)
        document.removeEventListener('keydown', onKeyDown)
    }
}

/** Moves focus into an element while it is open, and back to where it was as it closes. */
export function holdFocus(element: HTMLElement) {
    const returnTo = document.activeElement
    element.focus({ preventScroll: true })
    return () => {
        const focus = document.activeElement
        if (
            returnTo instanceof HTMLElement &&
            (!focus || focus === document.body || element.contains(focus))
        )
            returnTo.focus({ preventScroll: true })
    }
}

export function createHoldPopoverTrigger({
    canOpen,
    isOpen,
    setOpen,
    onClick
}: {
    canOpen: () => boolean
    isOpen: () => boolean
    setOpen: (open: boolean) => void
    onClick: () => void
}) {
    let holdTimer: ReturnType<typeof setTimeout> | undefined
    let holdOrigin: Point | undefined
    let suppressClick = false
    let suppressResetTimer: ReturnType<typeof setTimeout> | undefined
    let removeReleaseListener: (() => void) | undefined

    function cancelHold() {
        if (holdTimer !== undefined) {
            clearTimeout(holdTimer)
            holdTimer = undefined
        }
        holdOrigin = undefined
    }

    function clearSuppressClick() {
        suppressClick = false
        if (suppressResetTimer !== undefined) {
            clearTimeout(suppressResetTimer)
            suppressResetTimer = undefined
        }
        removeReleaseListener?.()
        removeReleaseListener = undefined
    }

    // Arm click suppression only for the click following this pointer sequence; releasing off the
    // button or hitting a mobile contextmenu clears it on the next turn so keyboard activation works.
    function armSuppressClick() {
        clearSuppressClick()
        suppressClick = true
        const onRelease = () => {
            removeReleaseListener?.()
            removeReleaseListener = undefined
            suppressResetTimer = setTimeout(clearSuppressClick, 0)
        }
        window.addEventListener('pointerup', onRelease, true)
        window.addEventListener('pointercancel', onRelease, true)
        removeReleaseListener = () => {
            window.removeEventListener('pointerup', onRelease, true)
            window.removeEventListener('pointercancel', onRelease, true)
        }
    }

    function onpointerdown(event: PointerEvent) {
        cancelHold()
        clearSuppressClick()
        if (event.button !== 0) return
        if (isOpen()) {
            setOpen(false)
            armSuppressClick()
            return
        }
        if (!canOpen()) return
        holdOrigin = { x: event.clientX, y: event.clientY }
        holdTimer = setTimeout(() => {
            holdTimer = undefined
            holdOrigin = undefined
            if (!canOpen()) return
            armSuppressClick()
            setOpen(true)
        }, HoldPopoverMs)
    }

    function onpointermove(event: PointerEvent) {
        if (!holdTimer || !holdOrigin) return
        const dx = event.clientX - holdOrigin.x
        const dy = event.clientY - holdOrigin.y
        if (dx * dx + dy * dy > HoldPopoverMoveLimitPx * HoldPopoverMoveLimitPx) {
            cancelHold()
        }
    }

    function onclick() {
        if (suppressClick) {
            clearSuppressClick()
            return
        }
        if (isOpen()) {
            setOpen(false)
            return
        }
        onClick()
    }

    function oncontextmenu(event: MouseEvent) {
        if (!canOpen()) return
        event.preventDefault()
        cancelHold()
        setOpen(true)
    }

    function onkeydown(event: KeyboardEvent) {
        if (!canOpen() || event.key !== 'ArrowDown') return
        event.preventDefault()
        setOpen(true)
    }

    function destroy() {
        cancelHold()
        clearSuppressClick()
    }

    return {
        destroy,
        handlers: {
            onpointerdown,
            onpointermove,
            onpointerup: cancelHold,
            onpointercancel: cancelHold,
            onpointerleave: cancelHold,
            oncontextmenu,
            onkeydown,
            onclick
        }
    }
}
