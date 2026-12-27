import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { entrySegments, forcedPassSegments, islandWords, type Segment } from './entryText.js'
import type { PlayedEntry } from './historyEntries.js'

const span = { id: 'a', firstIndex: 0, lastIndex: 1, playerId: 'p1' }
const tiles = (islands: number, passedPlayerIds: string[] = []): PlayedEntry => ({
    ...span,
    kind: 'tiles',
    squares: ['J3', 'J4'],
    color: Color.Red,
    islands,
    gained: islands,
    passedPlayerIds
})

// The words a line reads as, with players by id and islands in words.
const words = (segments: Segment[]) =>
    segments
        .map((segment) => {
            switch (segment.kind) {
                case 'text':
                    return segment.text
                case 'player':
                    return segment.playerId
                case 'squares':
                    return (
                        segment.squares.join(segment.joint) +
                        (segment.islands > 0 ? ` [${islandWords(segment.islands)}]` : '')
                    )
            }
        })
        .join('')

describe('History lines', () => {
    it('name a turn’s squares and draw its islands', () => {
        expect(words(entrySegments(tiles(1)))).toBe(' placed J3 J4 [an island]')
        expect(words(entrySegments(tiles(2), true))).toBe(' placed J3 J4 [2 islands]')
    })

    it('join a bridge’s ends with a dash', () => {
        const bridge: PlayedEntry = {
            ...span,
            kind: 'bridge',
            from: 'F6',
            to: 'H6',
            color: Color.White,
            gained: 1,
            passedPlayerIds: []
        }
        expect(words(entrySegments(bridge))).toBe(' bridged F6–H6')
    })

    it('keep forced passes off the panel’s line and drop the banner’s islands for them', () => {
        expect(words(entrySegments(tiles(1, ['p2'])))).toBe(' placed J3 J4 [an island]')
        expect(words(entrySegments(tiles(1, ['p2']), true))).toBe(' placed J3 J4 · p2 passed')
        expect(words(forcedPassSegments('p2'))).toBe('p2 could not move and passed')
    })

    it('say a swap in full only in the panel', () => {
        const swap: PlayedEntry = { ...span, kind: 'swap', passedPlayerIds: [] }
        expect(words(entrySegments(swap))).toBe(' swapped to white, taking the opening')
        expect(words(entrySegments(swap, true))).toBe(' swapped to white')
    })
})
