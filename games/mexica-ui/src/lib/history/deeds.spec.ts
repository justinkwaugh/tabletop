import { describe, expect, it } from 'vitest'
import { Axis } from '@tabletop/mexica'
import { deedsOf } from './deeds.js'
import type { Step } from './historyEntries.js'

const canal = (...cells: number[]): Step => ({ kind: 'canal', cells })
const bridge: Step = { kind: 'bridge', cell: 1, axis: Axis.EastWest }
const temple = (level: 1 | 2 | 3): Step => ({ kind: 'temple', cell: 1, level })

describe('what a turn did, in pieces', () => {
    it('shows each kind of piece once with how many, under one word', () => {
        expect(deedsOf([canal(1, 2), canal(3), canal(4, 5)])).toEqual([
            {
                kind: 'pieces',
                verb: 'Dug',
                pieces: [
                    { piece: 'double', count: 2 },
                    { piece: 'single', count: 1 }
                ]
            }
        ])
    })

    it('puts a bridge and temples built one after another together', () => {
        expect(deedsOf([bridge, temple(2), temple(2)])).toEqual([
            {
                kind: 'pieces',
                verb: 'Built',
                pieces: [
                    { piece: 'bridge', count: 1 },
                    { piece: 2, count: 2 }
                ]
            }
        ])
    })

    it('keeps the order things were done in', () => {
        const deeds = deedsOf([
            temple(1),
            { kind: 'token' },
            temple(1),
            { kind: 'move', to: 3, cost: 2, teleport: false }
        ])
        expect(deeds.map((deed) => deed.verb)).toEqual(['Built', 'Took', 'Built', 'Moved'])
    })
})
