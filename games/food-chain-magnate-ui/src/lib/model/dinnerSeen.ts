// Kept in this browser only: nobody else waits on it, so losing it costs one more look.
export function dinnerSeenKey(gameId: string, seat: string): string {
    return `food-chain-magnate:${gameId}:${seat}:dinnerSeen`
}

// A server render has no storage, and a browser blocking site data throws on reaching it or on
// reading and writing it; the summary then shows as if nothing were stored.
function storage(): Pick<Storage, 'getItem' | 'setItem'> | undefined {
    try {
        return typeof localStorage === 'undefined' ? undefined : localStorage
    } catch {
        return undefined
    }
}

export function loadDinnerSeen(gameId: string, seat: string): string | undefined {
    try {
        return storage()?.getItem(dinnerSeenKey(gameId, seat)) || undefined
    } catch {
        return undefined
    }
}

export function saveDinnerSeen(gameId: string, seat: string, dinnerId: string): void {
    try {
        storage()?.setItem(dinnerSeenKey(gameId, seat), dinnerId)
    } catch {
        return
    }
}
