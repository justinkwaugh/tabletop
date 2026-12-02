import type { OffsetCoordinates } from '@tabletop/common'
import { Direction, moveNotation, PlacedAs, stepFrom } from '@tabletop/tak'
import type { MoveEntry, PlayerEntry } from './historyEntries.js'

export type Segment =
    | { kind: 'text'; text: string }
    | { kind: 'space'; coords: OffsetCoordinates }
    | { kind: 'player'; playerId: string }

const text = (value: string): Segment => ({ kind: 'text', text: value })
const space = (coords: OffsetCoordinates): Segment => ({ kind: 'space', coords })

const PLACED: Record<PlacedAs, string> = {
    [PlacedAs.Flat]: 'a flat stone',
    [PlacedAs.Wall]: 'a wall',
    [PlacedAs.Capstone]: 'the capstone'
}

const DIRECTION_WORDS: Record<Direction, string> = {
    [Direction.Up]: 'up',
    [Direction.Down]: 'down',
    [Direction.Left]: 'left',
    [Direction.Right]: 'right'
}

// Spaces live inside text segments: Svelte trims whitespace at the edges of template blocks.
// The brief form keeps the action banner to one line; the history panel uses the full one.
export function entrySegments(entry: PlayerEntry, brief = false): Segment[] {
    switch (entry.kind) {
        case 'place':
            return [text(` placed ${PLACED[entry.as]} on `), space(entry.coords)]
        case 'move':
            return moveSegments(entry, brief)
    }
}

function moveSegments(entry: MoveEntry, brief: boolean): Segment[] {
    const carried = entry.drops.reduce((sum, count) => sum + count, 0)
    const last = stepFrom(entry.from, entry.direction, entry.drops.length)
    const flattened = entry.flattened ? ', flattening a wall' : ''
    const what = carried === 1 ? 'a piece' : `${carried}`
    if (entry.drops.length === 1) {
        return [
            text(` moved ${what} from `),
            space(entry.from),
            text(' onto '),
            space(last),
            text(flattened)
        ]
    }
    if (brief) {
        return [
            text(` moved ${what} from `),
            space(entry.from),
            text(' to '),
            space(last),
            text(` (${entry.drops.join('-')})${flattened}`)
        ]
    }
    return [
        text(` moved ${what} ${DIRECTION_WORDS[entry.direction]} from `),
        space(entry.from),
        text(` to `),
        space(last),
        text(
            `, dropping ${entry.drops.join(', ')}${flattened} · ${moveNotation(entry.from, entry)}`
        )
    ]
}
