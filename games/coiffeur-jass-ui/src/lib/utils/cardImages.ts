import { Faces1850, Signs1850 } from '$lib/images/cards1850.generated.js'
import type { CardStyle } from './cardFaces.js'

// A card face that fails to load is asked for again, a little later each time, before the card
// gives up and shows its index instead.
export const CardArtRetries = 3
export const CardArtRetryDelayMs = 600

// The picture of a card, in a style whose faces are pictures.
export function cardArt(cardId: string, style: CardStyle): string | undefined {
    return style === 'swiss1850' ? Faces1850[cardId] : undefined
}

// The URL for a retry: a new query, so the browser asks again rather than reusing the failure.
export function retriedArt(url: string, attempt: number): string {
    if (attempt === 0) {
        return url
    }
    return `${url}${url.includes('?') ? '&' : '?'}retry=${attempt}`
}

const fetched = new Set<string>()

function fetchArt(url: string, attempt: number) {
    const image = new Image()
    image.onerror = () => {
        if (attempt < CardArtRetries) {
            setTimeout(() => fetchArt(url, attempt + 1), CardArtRetryDelayMs * (attempt + 1))
        }
    }
    image.src = retriedArt(url, attempt)
}

// Asks once for every picture of the style in use, so a card first shown mid-hand is already in the
// browser's cache. The images are not kept, so nothing stays decoded.
export function prefetchCardArt(style: CardStyle) {
    if (style !== 'swiss1850') {
        return
    }
    for (const url of [...Object.values(Faces1850), ...Object.values(Signs1850)]) {
        if (!fetched.has(url)) {
            fetched.add(url)
            fetchArt(url, 0)
        }
    }
}
