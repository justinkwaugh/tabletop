import { CardArt, UniformRedPipArt } from '$lib/images/cards.generated.js'
import { ClassicCardArt, ClassicUniformRedPipArt } from '$lib/images/classicCards.generated.js'

// A card face that fails to load is asked for again, a little later each time, before the card
// gives up and shows its name instead (playtest: a face missing from a hand).
export const CardArtRetries = 3
export const CardArtRetryDelayMs = 600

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

// Asks once for every face of the pack in use, so a face first shown mid-hand (a talon card, an
// open hand) is already in the browser's cache, and a failed fetch is tried again early. The
// images are not kept, so nothing stays decoded.
export function prefetchCardArt(classicDeck: boolean) {
    const faces = classicDeck
        ? [ClassicCardArt, ClassicUniformRedPipArt]
        : [CardArt, UniformRedPipArt]
    for (const url of faces.flatMap((art) => Object.values(art))) {
        if (!fetched.has(url)) {
            fetched.add(url)
            fetchArt(url, 0)
        }
    }
}
