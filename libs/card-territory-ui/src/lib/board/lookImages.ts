import { SvelteSet } from 'svelte/reactivity'
import { type Look, PYRAMID_LOOKS } from './looks.js'
import { UPRIGHT_LOOKS } from './uprightLooks.generated.js'
import type { PyramidColor } from './pyramid.js'
import type { BoardView } from './view.js'

// A pyramid at rest shows its pre-rendered look, an image the page must fetch before it can draw
// it, and an image yet to arrive draws nothing. Every look the title ships in the colours at the
// table is fetched here: each pyramid's own as it is drawn, at high priority, and, once the table
// is drawn, the rest ahead of need at low priority, the view on show first. A pyramid is drawn as
// vectors until its look has arrived, or always if the title does not ship it. The images are held
// so the page keeps them whatever the server's cache headers say.

// The file of each look the title ships, by name: those standing upright in the colours every title
// has, and any it adds.
const urls = new Map<string, string>(Object.entries(UPRIGHT_LOOKS))

// Adds the looks of black pyramids (BLACK_LOOKS of @tabletop/card-territory-ui/black) or of those
// lying down (LYING_LOOKS of @tabletop/card-territory-ui/lying), once, as a title with them loads.
export function addLooks(looks: Readonly<Record<string, string>>) {
    for (const [name, url] of Object.entries(looks)) urls.set(name, url)
}

export function lookUrl(look: Look): string | undefined {
    return urls.get(look.name)
}

const held = new Map<string, HTMLImageElement>()
const arrived = new SvelteSet<string>()

export function lookArrived(href: string): boolean {
    return arrived.has(href)
}

export function fetchLook(href: string, priority: 'high' | 'low') {
    // A look still on its way at low priority that a pyramid now shows is asked for again at
    // high: raising the waiting image's fetchPriority leaves it where it is in the queue, while a
    // second request moves it up.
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

export function fetchAllLooks(shown: BoardView, colors: ReadonlySet<PyramidColor>) {
    const looks = PYRAMID_LOOKS.filter((look) => colors.has(look.color)).toSorted(
        (a, b) => Number(a.view !== shown) - Number(b.view !== shown)
    )
    for (const look of looks) {
        const href = lookUrl(look)
        if (href !== undefined) fetchLook(href, 'low')
    }
}
