import type { Attachment } from 'svelte/attachments'

// The ring around a chosen cell, and a little of the next one.
const MARGIN = 10

// Keeps the chosen cell in the part of its row that is seen, also when the row gets narrower.
export function inView(chosen: boolean): Attachment<HTMLElement> | undefined {
    if (!chosen) return undefined
    return (cell) => {
        const row = cell.parentElement
        if (!row) return
        const watcher = new ResizeObserver(() => {
            const start = cell.offsetLeft - row.offsetLeft - MARGIN
            const end = start + cell.offsetWidth + 2 * MARGIN
            if (start < row.scrollLeft) row.scrollLeft = start
            else if (end > row.scrollLeft + row.clientWidth) row.scrollLeft = end - row.clientWidth
        })
        watcher.observe(row)
        return () => watcher.disconnect()
    }
}
