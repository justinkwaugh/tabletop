import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { EndReason, parseSquare as sq } from '@tabletop/amazons'
import { entrySegments, type Segment } from './entryText.js'
import type { ShotEntry, SwapEntry, TurnEntry } from './historyEntries.js'

function read(segments: Segment[]): string {
    return segments
        .map((segment) => (segment.kind === 'text' ? segment.text : segment.square))
        .join('')
}

const span = { id: 'a', firstIndex: 0, lastIndex: 1, playerId: 'p' }
const turn: TurnEntry = {
    ...span,
    kind: 'turn',
    color: Color.White,
    from: sq('D1'),
    to: sq('D7'),
    arrow: sq('G7')
}

describe('entrySegments', () => {
    it('names the move and the shot, briefly for the banner', () => {
        expect(read(entrySegments(turn))).toBe(' moved D1–D7 and shot at G7')
        expect(read(entrySegments(turn, true))).toBe(' moved D1–D7 → G7')
        expect(read(entrySegments({ ...turn, arrow: undefined }))).toBe(' moved D1–D7')
    })

    it('says how the game ended', () => {
        const blocked = { reason: EndReason.Blocked, winnerId: 'p', white: 12, black: 0 }
        expect(read(entrySegments({ ...turn, ending: blocked }, true))).toBe(
            ' moved D1–D7 → G7; Black cannot move'
        )
        const sealed = { reason: EndReason.Sealed, winnerId: 'p', white: 30, black: 28 }
        expect(read(entrySegments({ ...turn, ending: sealed }))).toBe(
            ' moved D1–D7 and shot at G7, sealing the board off with 30 squares left to White and 28 to Black'
        )
    })

    it('tells a shot whose move is not shown, and a swap', () => {
        const shot: ShotEntry = { ...span, kind: 'shot', color: Color.Black, arrow: sq('J10') }
        expect(read(entrySegments(shot))).toBe(' shot at J10')
        const swap: SwapEntry = { ...span, kind: 'swap' }
        expect(read(entrySegments(swap, true))).toBe(' took White')
    })
})
