import { showsAt, worksNeeded } from '@tabletop/roads-and-boats'
import type { RoadsAndBoatsGameSession } from '$lib/model/session.svelte.js'

// Who has shown art at a home, and what the next exhibition there needs.
export function showWords(session: RoadsAndBoatsGameSession, hostId: string): string {
    const shows = showsAt(session.gameState, hostId)
    const needed = worksNeeded(shows)
    const held = shows.map(
        ({ playerId, works }) => `${session.getPlayerName(playerId)}, ${works} works`
    )
    return [
        `Exhibitions at the home of ${session.getPlayerName(hostId)}: ${held.join('; ') || 'none yet'}.`,
        needed === undefined ? 'No more can be held there.' : `The next one needs ${needed} works.`
    ].join(' ')
}
