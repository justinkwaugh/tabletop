import type { Attachment } from 'svelte/attachments'

// While `holds()`, a finger that starts on the element moves only what the element does with it:
// the table around it pans, pages and scrolls on every one-finger move that reaches it, whatever a
// card is doing under the same finger. Two fingers still reach the table and zoom it. Added once,
// as WebKit restyles the page whenever a touch listener comes or goes (docs/phone-rendering.md).
export function holdTouches(holds: () => boolean): Attachment<HTMLElement> {
    return (element) => {
        function onTouchMove(event: TouchEvent) {
            if (event.touches.length === 1 && holds()) {
                event.preventDefault()
                event.stopPropagation()
            }
        }
        element.addEventListener('touchmove', onTouchMove, { passive: false })
        return () => element.removeEventListener('touchmove', onTouchMove)
    }
}
