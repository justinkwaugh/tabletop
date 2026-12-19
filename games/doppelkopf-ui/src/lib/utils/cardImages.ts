import { assertExists } from '@tabletop/common'
import { card } from '@tabletop/doppelkopf'
import { CardArt } from '$lib/images/cards.js'

export function cardArt(cardId: string): string {
    const { suit, rank } = card(cardId)
    const url = CardArt[`${suit}-${rank}`]
    assertExists(url, `No art for ${cardId}`)
    return url
}

// A card face that fails to load is asked for again, a little later each time, before the card
// gives up and shows its name instead.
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

// Asks once for every face, so one first shown mid-hand is already in the browser's cache, and a
// failed fetch is tried again early. The images are not kept, so nothing stays decoded.
export function prefetchCardArt() {
    for (const url of Object.values(CardArt)) {
        if (!fetched.has(url)) {
            fetched.add(url)
            fetchArt(url, 0)
        }
    }
}
