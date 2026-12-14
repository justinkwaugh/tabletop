import { describe, expect, it } from 'vitest'
import { entrySegments, type Segment } from './entryText.js'
import type { PlayerEntry } from './historyEntries.js'

function read(segments: Segment[]): string {
    return segments
        .map((segment) => {
            switch (segment.kind) {
                case 'text':
                    return segment.text
                case 'bird':
                    return `[${segment.color.toLowerCase()}]`
                case 'point':
                    return `${segment.coords.q},${segment.coords.r}`
                case 'player':
                    return segment.playerId
            }
        })
        .join('')
}

const span = { id: 'a', firstIndex: 0, lastIndex: 1, playerId: 'p' }

// Yellow birds are numbered 0-59, blue 60-119.
const flight: PlayerEntry = {
    ...span,
    kind: 'fly',
    birdIds: [3, 4, 5],
    from: [
        { q: 3, r: -2 },
        { q: 4, r: -3 },
        { q: 5, r: -4 }
    ],
    to: [
        { q: -3, r: 4 },
        { q: -2, r: 3 },
        { q: -1, r: 2 }
    ],
    direction: 4,
    cleared: [
        { id: 61, coords: { q: 0, r: -5 } },
        { id: 62, coords: { q: 1, r: -5 } }
    ],
    kept: { q: 4, r: 1 },
    passedPlayerId: 'bob'
}

describe('entrySegments', () => {
    it('gives the history panel every detail', () => {
        expect(read(entrySegments(flight))).toBe(
            ' flew 3 [yellow] 3,-2–5,-4 to -3,4–-1,2 and kept the region with 4,1, clearing 2 [blue]; bob had to pass'
        )
    })

    it('keeps the banner brief', () => {
        expect(read(entrySegments(flight, true))).toBe(
            ' flew [yellow] 3,-2–5,-4 to -3,4–-1,2, clearing 2 [blue]'
        )
    })

    it('names a lone bird by its one point', () => {
        const lone: PlayerEntry = {
            ...flight,
            birdIds: [70],
            from: [{ q: 0, r: 5 }],
            to: [{ q: 0, r: 2 }],
            cleared: undefined,
            kept: undefined,
            passedPlayerId: undefined
        }
        expect(read(entrySegments(lone))).toBe(' flew [blue] 0,5 to 0,2')
    })

    it('tells an added bird, a region kept on its own, and a pass', () => {
        const added: PlayerEntry = { ...span, kind: 'add', birdId: 60, coords: { q: 0, r: 1 } }
        expect(read(entrySegments(added))).toBe(' added [blue] at 0,1')

        const kept: PlayerEntry = {
            ...span,
            kind: 'keep',
            cleared: [{ id: 7, coords: { q: 0, r: -5 } }],
            kept: { q: 1, r: -5 }
        }
        expect(read(entrySegments(kept))).toBe(' kept the region with 1,-5, clearing 1 [yellow]')
        expect(read(entrySegments(kept, true))).toBe(' cleared 1 [yellow]')

        expect(read(entrySegments({ ...span, kind: 'pass' }))).toBe(' passed')
    })
})
