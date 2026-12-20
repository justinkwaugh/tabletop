import { describe, expect, it } from 'vitest'
import { Direction, PlacedAs, spaceFromName, spaceName } from '@tabletop/tak'
import { entrySegments, type Segment } from './entryText.js'

const span = { id: 'a', firstIndex: 0, lastIndex: 0, playerId: 'p' }

function joined(segments: Segment[]): string {
    return segments
        .map((segment) =>
            segment.kind === 'text'
                ? segment.text
                : segment.kind === 'space'
                  ? spaceName(segment.coords)
                  : 'P'
        )
        .join('')
}

describe('history text', () => {
    it('names what was placed and where', () => {
        const entry = {
            ...span,
            kind: 'place' as const,
            coords: spaceFromName('C3'),
            as: PlacedAs.Wall,
            pieceId: 3
        }
        expect(joined(entrySegments(entry))).toBe(' placed a wall on C3')
    })

    it('tells a one-space move, and a flattened wall', () => {
        const entry = {
            ...span,
            kind: 'move' as const,
            from: spaceFromName('B2'),
            direction: Direction.Up,
            drops: [1],
            flattened: true
        }
        expect(joined(entrySegments(entry))).toBe(
            ' moved a piece from B2 onto B3, flattening a wall'
        )
    })

    it('tells a spread in brief and in full with its notation', () => {
        const entry = {
            ...span,
            kind: 'move' as const,
            from: spaceFromName('A3'),
            direction: Direction.Right,
            drops: [2, 1, 1],
            flattened: false
        }
        expect(joined(entrySegments(entry, true))).toBe(' moved 4 from A3 to D3 (2-1-1)')
        expect(joined(entrySegments(entry))).toBe(
            ' moved 4 right from A3 to D3, dropping 2, 1, 1 · 4A3>211'
        )
    })
})
