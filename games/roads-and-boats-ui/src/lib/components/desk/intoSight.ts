import type { Attachment } from 'svelte/attachments'

const MARGIN = 8

// The answers to a question the ground asks, which can lie below what fits on a phone.
export const intoSight: Attachment<HTMLElement> = (answers) => {
    let around = answers.parentElement
    while (around && !scrolls(around)) around = around.parentElement
    if (!around) return
    const seen = around.getBoundingClientRect()
    const { top, bottom } = answers.getBoundingClientRect()
    const hidden = Math.min(bottom + MARGIN - seen.bottom, top - seen.top)
    if (hidden > 0) around.scrollTop += hidden
}

function scrolls(element: HTMLElement): boolean {
    return (
        element.scrollHeight > element.clientHeight &&
        ['auto', 'scroll'].includes(getComputedStyle(element).overflowY)
    )
}
