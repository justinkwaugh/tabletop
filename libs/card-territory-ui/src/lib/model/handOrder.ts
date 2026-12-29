// The order the viewer has laid one of their hands out in, by dragging its cards along it. The
// game keeps no order of a hand; this one is the viewer's, kept in this browser only, for each
// title, game and colour, and nobody else sees it.

// The hand in the order laid out: the cards laid out in that order, then any the order does not
// hold, as cards drawn since, in the game's order, at the right.
export function arranged(order: readonly number[] | undefined, hand: readonly number[]): number[] {
    if (!order) return [...hand]
    const held = new Set(hand)
    const laid = order.filter((cardId) => held.has(cardId))
    const placed = new Set(laid)
    return [...laid, ...hand.filter((cardId) => !placed.has(cardId))]
}

// The order with the card taken out and put back in at `to`.
export function moved(order: readonly number[], cardId: number, to: number): number[] {
    const rest = order.filter((other) => other !== cardId)
    if (rest.length === order.length) return [...order]
    rest.splice(Math.max(0, Math.min(to, rest.length)), 0, cardId)
    return rest
}

export function handOrderKey(title: string, gameId: string, factionId: number): string {
    return `${title}:${gameId}:${factionId}:handOrder`
}

// Browser storage can hold anything under the key; anything but a list of card ids lays out none.
export function readHandOrder(stored: string | null | undefined): number[] | undefined {
    if (stored === null || stored === undefined) return undefined
    try {
        const order: unknown = JSON.parse(stored)
        return isCardList(order) ? order : undefined
    } catch {
        return undefined
    }
}

function isCardList(value: unknown): value is number[] {
    return Array.isArray(value) && value.every((cardId) => Number.isInteger(cardId))
}

// A server render has no storage, and a browser blocking site data throws on reaching it or on
// reading and writing it; the hand then shows in the game's order, and a new order lasts until
// the page is left.
function storage(): Pick<Storage, 'getItem' | 'setItem'> | undefined {
    try {
        return typeof localStorage === 'undefined' ? undefined : localStorage
    } catch {
        return undefined
    }
}

export function loadHandOrder(
    title: string,
    gameId: string,
    factionId: number
): number[] | undefined {
    try {
        return readHandOrder(storage()?.getItem(handOrderKey(title, gameId, factionId)))
    } catch {
        return undefined
    }
}

export function saveHandOrder(
    title: string,
    gameId: string,
    factionId: number,
    order: readonly number[]
): void {
    try {
        storage()?.setItem(handOrderKey(title, gameId, factionId), JSON.stringify(order))
    } catch {
        return
    }
}
