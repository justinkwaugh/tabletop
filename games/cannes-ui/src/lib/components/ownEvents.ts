import type { Attachment } from 'svelte/attachments'

const OWN_EVENTS = ['mousedown', 'touchstart', 'touchmove', 'touchend', 'wheel'] as const

// For what lies over the map: pressed or scrolled there, nothing is meant for the map under it.
// Presses go on, since Svelte answers them at the root.
export const keepsOwnEvents: Attachment<HTMLElement> = (node) => {
    const keep = (event: Event) => event.stopPropagation()
    for (const type of OWN_EVENTS) node.addEventListener(type, keep, { passive: true })
    return () => {
        for (const type of OWN_EVENTS) node.removeEventListener(type, keep)
    }
}
