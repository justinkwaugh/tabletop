import { SvelteSet } from 'svelte/reactivity'
import { PYRAMID_LOOKS } from './looks.js'
import { LOOK_URLS } from './lookUrls.js'
import type { BoardView } from './view.js'

// A piece at rest shows its pre-rendered look, an image the page must fetch before it can draw
// it. On the hosted site that fetch crosses the network, and an image yet to arrive draws
// nothing, so the first time each move was seen most of its pieces went missing. Every look is
// fetched here instead: each piece's own as it is drawn, at high priority, and, once the table is
// drawn, all the rest ahead of need at low priority, the view on show first. A piece is drawn as
// vectors until its look has arrived.
//
// The images are held so the page keeps them whatever the server's cache headers say: some
// 4.6 MB as files. None is decoded until a piece first shows it, as a view's looks decoded would
// take tens of megabytes.

const held = new Map<string, HTMLImageElement>()
const arrived = new SvelteSet<string>()

export function lookArrived(href: string): boolean {
    return arrived.has(href)
}

export function fetchLook(href: string, priority: 'high' | 'low') {
    // A look still on its way at low priority that a piece now shows is asked for again at high:
    // raising the waiting image's fetchPriority leaves it where it is in the queue, while a
    // second request moves it up (in Chromium, the 30th of 40 waiting looks came 6 s sooner).
    const asked = held.get(href)
    if (asked && (priority === 'low' || asked.fetchPriority === 'high' || arrived.has(href))) {
        return
    }
    const image = new Image()
    image.fetchPriority = priority
    image.addEventListener('load', () => arrived.add(href), { once: true })
    image.src = href
    held.set(href, image)
}

export function fetchAllLooks(shown: BoardView) {
    const looks = PYRAMID_LOOKS.toSorted(
        (a, b) => Number(a.view !== shown) - Number(b.view !== shown)
    )
    for (const look of looks) {
        const href = LOOK_URLS[look.name]
        if (href !== undefined) fetchLook(href, 'low')
    }
}
