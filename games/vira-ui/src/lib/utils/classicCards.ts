import { ClassicBack, ClassicFaces } from '$lib/images/classicCards.generated.js'

export function classicFace(cardId: string): string | undefined {
    return ClassicFaces[cardId]
}

let fetched = false

// Asks once for the whole pack, so a card first shown mid-hand is already in the browser's cache.
// The images are not kept, so nothing stays decoded.
export function prefetchClassicCards() {
    if (fetched) {
        return
    }
    fetched = true
    for (const url of [ClassicBack, ...Object.values(ClassicFaces)]) {
        new Image().src = url
    }
}
