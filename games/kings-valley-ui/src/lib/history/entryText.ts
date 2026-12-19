import { EndReason, otherSide, type GameEnding, type Side } from '@tabletop/kings-valley'
import type { MoveEntry, PushEntry } from './historyEntries.js'

export type Segment = { kind: 'text'; text: string } | { kind: 'cell'; cell: string }

const text = (value: string): Segment => ({ kind: 'text', text: value })

// `name` gives a cell's name and `sideName` a side's, as the session words them.
export type Namer = { cell: (cell: number) => string; side: (side: Side) => string }

function endingSegments(ending: GameEnding, mover: Side, names: Namer, brief: boolean): Segment[] {
    switch (ending.reason) {
        case EndReason.Valley:
            return [
                text(
                    brief
                        ? ', into the valley'
                        : `, and the ${names.side(mover)} rests in the valley`
                )
            ]
        case EndReason.Trapped:
            return [
                text(
                    brief
                        ? `; ${names.side(otherSide(mover))}'s king is trapped`
                        : `, leaving ${names.side(otherSide(mover))}'s king no way to move`
                )
            ]
    }
}

// Spaces live inside text segments: Svelte trims whitespace at the edges of template blocks.
// The brief form keeps the action banner to one line; the history panel uses the full one. Worded
// to read after a name or "You".
export function entrySegments(
    entry: MoveEntry | PushEntry,
    names: Namer,
    brief = false
): Segment[] {
    const route = [
        { kind: 'cell' as const, cell: names.cell(entry.from) },
        text('–'),
        { kind: 'cell' as const, cell: names.cell(entry.to) }
    ]
    const what =
        entry.kind === 'push'
            ? brief
                ? ' pushed a pillar '
                : ' spent a moon to push a pillar '
            : entry.king
              ? ' slid the king '
              : ' slid a soldier '
    return [
        text(what),
        ...route,
        ...(entry.ending ? endingSegments(entry.ending, entry.side, names, brief) : [])
    ]
}
