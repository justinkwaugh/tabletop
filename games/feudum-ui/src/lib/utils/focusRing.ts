import type { Attachment } from 'svelte/attachments'

const FocusMoves = ['blur', 'focusout', 'focus', 'focusin'] as const
/**
 * What is typed in keeps the focus, and a phone its keyboard: a browser rings it however it was
 * reached.
 */
const TypedIn = 'input, textarea, [contenteditable]'

/**
 * The board's view takes no focus from a press, so what the keys left it on would keep its ring
 * under a hand. The focus itself stays.
 */
export const pressDropsRing: Attachment<HTMLElement> = (table) => {
    const listening = new AbortController()
    const heard = { capture: true, signal: listening.signal }
    let dropping = false
    for (const move of FocusMoves) {
        table.addEventListener(move, (event) => dropping && event.stopImmediatePropagation(), heard)
    }
    const drops = () => {
        const ringed = table.querySelector<HTMLElement | SVGElement>(':focus-visible')
        if (!ringed || ringed.matches(TypedIn)) {
            return
        }
        // TypeScript's own FocusOptions has no focusVisible yet.
        const unringed = { preventScroll: true, focusVisible: false }
        dropping = true
        // Asked of what has the focus already, a browser keeps the ring as it is.
        ringed.blur()
        ringed.focus(unringed)
        dropping = false
    }
    table.addEventListener('pointerdown', drops, heard)
    return () => listening.abort()
}
