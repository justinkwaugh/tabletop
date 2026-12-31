import { cardRules } from './cardRules.js'

const held = new Map<string, HTMLImageElement>()
const decoded = new Set<string>()

function fetchArt(href: string): HTMLImageElement {
    const asked = held.get(href)
    if (asked) return asked
    const image = new Image()
    image.fetchPriority = 'low'
    image.src = href
    held.set(href, image)
    return image
}

function artOf(cardIds: readonly number[]): string[] {
    return cardIds.flatMap((cardId) => cardRules.artUrl(cardId) ?? [])
}

export function fetchDeckArt(cardIds: readonly number[]) {
    artOf(cardIds).forEach(fetchArt)
}

// Decoded besides, as WebKit paints a card's first frame blank even with its file here. Only for
// the few cards about to show: a whole deck decoded takes some 85 MB.
export function decodeHandArt(cardIds: readonly number[]) {
    for (const href of artOf(cardIds)) {
        if (decoded.has(href)) continue
        decoded.add(href)
        fetchArt(href)
            .decode()
            .catch(() => {
                decoded.delete(href)
                held.delete(href)
            })
    }
}
