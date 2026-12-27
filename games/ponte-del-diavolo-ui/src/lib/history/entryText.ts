import type { PlayedEntry } from './historyEntries.js'

export type Segment =
    | { kind: 'text'; text: string }
    | { kind: 'player'; playerId: string }
    // A turn's squares, joined by a space (two tiles) or a dash (a bridge), with the islands the
    // turn made drawn after them; kept on one line together.
    | { kind: 'squares'; squares: string[]; joint: ' ' | '–'; islands: number }

const text = (value: string): Segment => ({ kind: 'text', text: value })

// Spaces live inside text segments: Svelte trims whitespace at the edges of template blocks.
// The action banner and the history panel say a turn the same short way, drawing each island it
// makes as the cards do and leaving points to the cards and the panel's own column. The brief
// (banner) form adds forced passes to the line and drops the islands there, which would wrap on a
// phone; the history panel puts forced passes on lines of their own.
export function entrySegments(entry: PlayedEntry, brief = false): Segment[] {
    const action = actionSegments(entry, brief)
    if (!brief) return action
    return [
        ...action,
        ...entry.passedPlayerIds.flatMap((playerId) => [
            text(' · '),
            { kind: 'player' as const, playerId },
            text(' passed')
        ])
    ]
}

// A forced pass, as the history panel says it under the turn that left the player no move.
export function forcedPassSegments(playerId: string): Segment[] {
    return [{ kind: 'player', playerId }, text(' could not move and passed')]
}

function actionSegments(entry: PlayedEntry, brief: boolean): Segment[] {
    switch (entry.kind) {
        case 'tiles': {
            const islands = brief && entry.passedPlayerIds.length > 0 ? 0 : entry.islands
            return [
                text(' placed '),
                { kind: 'squares', squares: entry.squares, joint: ' ', islands }
            ]
        }
        case 'bridge':
            return [
                text(' bridged '),
                { kind: 'squares', squares: [entry.from, entry.to], joint: '–', islands: 0 }
            ]
        case 'pass':
            return [text(' passed')]
        case 'swap':
            return [text(brief ? ' swapped to white' : ' swapped to white, taking the opening')]
    }
}

// The islands a turn made, in words for screen readers.
export function islandWords(count: number): string {
    return count === 1 ? 'an island' : `${count} islands`
}
