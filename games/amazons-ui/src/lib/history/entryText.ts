import { Color } from '@tabletop/common'
import { EndReason, squareName, type AmazonColor, type GameEnding } from '@tabletop/amazons'
import type { ShotEntry, SwapEntry, TurnEntry } from './historyEntries.js'

export type Segment = { kind: 'text'; text: string } | { kind: 'square'; square: string }

const text = (value: string): Segment => ({ kind: 'text', text: value })
const square = (value: number): Segment => ({ kind: 'square', square: squareName(value) })

const colorName = (color: AmazonColor) => (color === Color.White ? 'White' : 'Black')
const other = (color: AmazonColor): AmazonColor =>
    color === Color.White ? Color.Black : Color.White

function endingSegments(ending: GameEnding, mover: AmazonColor, brief: boolean): Segment[] {
    if (ending.reason === EndReason.Blocked) {
        return [
            text(
                brief
                    ? `; ${colorName(other(mover))} cannot move`
                    : `, leaving ${colorName(other(mover))} no move`
            )
        ]
    }
    return [
        text(
            brief
                ? `; sealed off, White ${ending.white} to Black ${ending.black}`
                : `, sealing the board off with ${ending.white} squares left to White and ${ending.black} to Black`
        )
    ]
}

// Spaces live inside text segments: Svelte trims whitespace at the edges of template blocks.
// The brief form keeps the action banner to one line; the history panel uses the full one.
export function entrySegments(entry: TurnEntry | ShotEntry | SwapEntry, brief = false): Segment[] {
    switch (entry.kind) {
        case 'turn':
            return [
                text(' moved '),
                square(entry.from),
                text('–'),
                square(entry.to),
                ...(entry.arrow === undefined
                    ? []
                    : [text(brief ? ' → ' : ' and shot at '), square(entry.arrow)]),
                ...(entry.ending ? endingSegments(entry.ending, entry.color, brief) : [])
            ]
        case 'shot':
            return [
                text(' shot at '),
                square(entry.arrow),
                ...(entry.ending ? endingSegments(entry.ending, entry.color, brief) : [])
            ]
        case 'swap':
            // Worded to read with a name or with "You".
            return [text(brief ? ' took White' : " took over White's opening, trading colours")]
    }
}
