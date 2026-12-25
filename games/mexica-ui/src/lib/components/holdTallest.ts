import type { Attachment } from 'svelte/attachments'

// Lines wrap at other places at another width and in a font's stand-in, so both start it over, a
// frame later: within the observer's own callback the change would set it off again.
export const holdTallest: Attachment<HTMLElement> = (node) => {
    let width = node.clientWidth
    let tallest = 0
    let frame = 0
    let attached = true

    const hold = () => {
        const height = node.offsetHeight
        if (height <= tallest) return
        tallest = height
        const style = getComputedStyle(node)
        const frameHeight =
            style.boxSizing === 'content-box'
                ? parseFloat(style.paddingTop) +
                  parseFloat(style.paddingBottom) +
                  parseFloat(style.borderTopWidth) +
                  parseFloat(style.borderBottomWidth)
                : 0
        node.style.minHeight = `${height - frameHeight}px`
    }

    const startOver = () => {
        if (!attached) return
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(() => {
            tallest = 0
            node.style.minHeight = ''
            hold()
        })
    }

    const observer = new ResizeObserver(() => {
        if (node.clientWidth === width) {
            hold()
            return
        }
        width = node.clientWidth
        startOver()
    })
    observer.observe(node)
    // WebKit fires no `loadingdone`.
    for (const font of document.fonts) font.loaded.then(startOver, () => undefined)
    hold()

    return () => {
        attached = false
        observer.disconnect()
        cancelAnimationFrame(frame)
    }
}
