import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { EndReason, geometryOf, Layout, type Side } from '@tabletop/kings-valley'
import { entrySegments, type Segment } from './entryText.js'
import type { MoveEntry, PushEntry } from './historyEntries.js'

const geometry = geometryOf(Layout.Classic)
const names = {
    cell: (cell: number) => geometry.name(cell),
    side: (side: Side) => (side === Color.White ? 'Stag' : 'Dragon')
}

function read(segments: Segment[]): string {
    return segments
        .map((segment) => (segment.kind === 'text' ? segment.text : segment.cell))
        .join('')
}

const span = { id: 'a', firstIndex: 0, lastIndex: 0, playerId: 'p' }
const soldier: MoveEntry = {
    ...span,
    kind: 'move',
    side: Color.White,
    king: false,
    from: geometry.cellNamed('A1'),
    to: geometry.cellNamed('A4')
}

describe('entrySegments', () => {
    it('names the piece and its slide', () => {
        expect(read(entrySegments(soldier, names))).toBe(' slid a soldier A1–A4')
        expect(read(entrySegments({ ...soldier, king: true }, names, true))).toBe(
            ' slid the king A1–A4'
        )
    })

    it('says how the game ended', () => {
        const valley = {
            ...soldier,
            king: true,
            ending: { reason: EndReason.Valley, winnerId: 'p' }
        }
        expect(read(entrySegments(valley, names, true))).toBe(
            ' slid the king A1–A4, into the valley'
        )
        expect(read(entrySegments(valley, names))).toBe(
            ' slid the king A1–A4, and the Stag rests in the valley'
        )
        const trapped = { ...soldier, ending: { reason: EndReason.Trapped, winnerId: 'p' } }
        expect(read(entrySegments(trapped, names, true))).toBe(
            " slid a soldier A1–A4; Dragon's king is trapped"
        )
    })

    it('tells a push, briefly for the banner', () => {
        const pushed: PushEntry = { ...soldier, kind: 'push' }
        expect(read(entrySegments(pushed, names, true))).toBe(' pushed a pillar A1–A4')
        expect(read(entrySegments(pushed, names))).toBe(' spent a moon to push a pillar A1–A4')
    })
})
