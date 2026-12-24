// A piece drawn while its image is on the way can stay blank on a phone until something redraws
// it, so pieces and the board join only once their images are ready.

import type { Attachment } from 'svelte/attachments'

const ready: Record<string, boolean> = $state({})
const asked = new Map<string, HTMLImageElement>()

export function isDecoded(url: string): boolean {
    return ready[url] === true
}

export function decodeImage(url: string, priority: 'high' | 'low' = 'high'): Promise<void> {
    if (typeof Image === 'undefined') return Promise.resolve()
    const known = asked.get(url)
    if (known !== undefined && (priority === 'low' || known.fetchPriority === 'high')) {
        return known.decode().catch(() => {})
    }
    const image = new Image()
    image.fetchPriority = priority
    image.src = url
    asked.set(url, image)
    // An image that cannot be decoded ahead is drawn anyway, as the browser manages.
    const settle = () => {
        ready[url] = true
    }
    return image.decode().then(settle, settle)
}

// Safari decodes a large image inside an SVG only when it first paints it: it paints nothing, and
// should paint again once the image is decoded, but can miss that until something else redraws the
// group. So whenever the group's pictures change to `url`, this waits for them as the group itself
// draws them and then shifts it by a hair for a frame, which redraws it all. It does so again a
// moment later, for a decode that started only with that paint.
const SECOND_REDRAW = 400

export function redrawWhenDecoded(url: string): Attachment<SVGGElement> {
    return (group) => {
        let frame = 0
        const redraw = () => {
            group.setAttribute('transform', 'translate(0 0.01)')
            frame = requestAnimationFrame(() => {
                frame = requestAnimationFrame(() => group.removeAttribute('transform'))
            })
        }
        const later = setTimeout(redraw, SECOND_REDRAW)
        let gone = false
        void (async () => {
            const image = [...group.querySelectorAll('image')].find(
                (drawn) => drawn.getAttribute('href') === url
            )
            // Newer than TypeScript's own types, and not in every browser.
            const decode: unknown = image && Reflect.get(image, 'decode')
            try {
                if (typeof decode === 'function') await decode.call(image)
            } catch {
                // An image that cannot be decoded ahead is drawn anyway, as the browser manages.
            }
            if (!gone) redraw()
        })()
        return () => {
            gone = true
            clearTimeout(later)
            cancelAnimationFrame(frame)
            group.removeAttribute('transform')
        }
    }
}
