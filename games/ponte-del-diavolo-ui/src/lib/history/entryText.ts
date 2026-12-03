import type { PlayedEntry } from './historyEntries.js'

export type Segment =
    | { kind: 'text'; text: string }
    | { kind: 'square'; square: string }
    | { kind: 'player'; playerId: string }
    | { kind: 'islands'; count: number }

const text = (value: string): Segment => ({ kind: 'text', text: value })
const square = (name: string): Segment => ({ kind: 'square', square: name })

// Spaces live inside text segments: Svelte trims whitespace at the edges of template blocks.
// The brief form keeps the action banner to one line on a phone: it draws each island a turn
// makes, as the cards do, but leaves points to the cards, and drops the islands where a forced
// pass shares the line. The history panel uses the full form.
export function entrySegments(entry: PlayedEntry, brief = false): Segment[] {
    return [...actionSegments(entry, brief), ...passSegments(entry.passedPlayerIds, brief)]
}

function actionSegments(entry: PlayedEntry, brief: boolean): Segment[] {
    switch (entry.kind) {
        case 'tiles': {
            const [first, second] = entry.squares
            if (brief) {
                const placed = second
                    ? [text(' placed '), square(first), text(' '), square(second)]
                    : [text(' placed '), square(first)]
                if (entry.islands === 0 || entry.passedPlayerIds.length > 0) return placed
                return [...placed, { kind: 'islands', count: entry.islands }]
            }
            const placed: Segment[] = second
                ? [text(' placed tiles on '), square(first), text(' and '), square(second)]
                : [text(' placed a tile on '), square(first)]
            if (entry.islands === 0) return placed
            const island = entry.islands === 1 ? 'an island' : `${entry.islands} islands`
            return [...placed, text(`, making ${island} (${points(entry.points)})`)]
        }
        case 'bridge':
            return [
                text(' bridged '),
                square(entry.from),
                text('–'),
                square(entry.to),
                ...(brief ? [] : [text(` (${points(entry.points)})`)])
            ]
        case 'pass':
            return [text(' passed')]
        case 'swap':
            return [text(brief ? ' swapped to white' : ' swapped to white, taking the opening')]
    }
}

function points(count: number): string {
    return count === 1 ? '1 point' : `${count} points`
}

// Turns that passed for want of a move.
function passSegments(passedPlayerIds: readonly string[], brief: boolean): Segment[] {
    return passedPlayerIds.flatMap((playerId) => [
        text(brief ? ' · ' : '; '),
        { kind: 'player' as const, playerId },
        text(brief ? ' passed' : ' could not move and passed')
    ])
}
