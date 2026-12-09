// Where a seat's press past the round-end summary is kept: the last round it pressed past, per
// game and seat, in this browser only. Nobody else waits on it, so losing it costs one more look.
export function roundEndSeenKey(gameId: string, playerId: string): string {
    return `locomotive-werks:${gameId}:${playerId}:roundEndSeen`
}

// Browser storage can hold anything under the key; a value that is not a round marks none seen.
export function readRoundEndSeen(stored: string | null | undefined): number | undefined {
    if (stored === null || stored === undefined) return undefined
    const round = Number(stored)
    return Number.isInteger(round) && round > 0 ? round : undefined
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

export function loadRoundEndSeen(gameId: string, playerId: string): number | undefined {
    try {
        return readRoundEndSeen(storage()?.getItem(roundEndSeenKey(gameId, playerId)))
    } catch {
        return undefined
    }
}

export function saveRoundEndSeen(gameId: string, playerId: string, round: number): void {
    try {
        storage()?.setItem(roundEndSeenKey(gameId, playerId), String(round))
    } catch {
        return
    }
}
