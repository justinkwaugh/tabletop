import { cardRules } from './cardRules.js'

// How many of the deck's cards are fetched at once ahead of need: few, so one needed now does not
// share the connection with the whole deck.
const FETCHED_AT_ONCE = 3

const held = new Map<string, HTMLImageElement>()
const decoding = new Map<string, Promise<void>>()
const decoded = new Set<string>()
let queue: string[] = []
let fetching = 0

function artOf(cardIds: readonly number[]): string[] {
    return cardIds.flatMap((cardId) => cardRules.artUrl(cardId) ?? [])
}

function fetchArt(href: string, priority: 'high' | 'low'): HTMLImageElement {
    const image = new Image()
    image.fetchPriority = priority
    image.src = href
    held.set(href, image)
    return image
}

function fetchQueued() {
    while (fetching < FETCHED_AT_ONCE) {
        const href = queue.shift()
        if (href === undefined) return
        if (held.has(href)) continue
        fetching++
        const image = fetchArt(href, 'low')
        const next = () => {
            fetching--
            fetchQueued()
        }
        image.addEventListener('load', next, { once: true })
        image.addEventListener(
            'error',
            () => {
                held.delete(href)
                next()
            },
            { once: true }
        )
    }
}

// Returns what stops it: nothing more is asked for, though what is on its way still comes.
export function fetchDeckArt(cardIds: readonly number[]): () => void {
    queue = artOf(cardIds).filter((href) => !held.has(href))
    fetchQueued()
    return () => (queue = [])
}

function decode(href: string): Promise<void> {
    const under = decoding.get(href)
    if (under) return under
    const image = held.get(href) ?? fetchArt(href, 'high')
    const done = image
        .decode()
        .then(
            () => void decoded.add(href),
            () => void held.delete(href)
        )
        .finally(() => decoding.delete(href))
    decoding.set(href, done)
    return done
}

// Settles once the cards' art can be painted, or could not be fetched; nothing if it can be now.
// Decoded and not only fetched, as WebKit paints a card's first frame blank otherwise. Only for
// cards about to show: a whole deck decoded takes some 85 MB.
export function readyArt(cardIds: readonly number[]): Promise<void> | undefined {
    const unready = artOf(cardIds).filter((href) => !decoded.has(href))
    if (unready.length === 0) return undefined
    return Promise.all(unready.map(decode)).then(() => undefined)
}
