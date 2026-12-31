import { GameKind, Pig, Rank, rankingOf, Suit } from '@tabletop/doppelkopf'
import { describe, expect, it } from 'vitest'
import { liftedTrumps, pigsOf, trumpChanges } from './pigText.js'

const names = { name: (playerId: string) => playerId.toUpperCase() }

describe('pigsOf', () => {
    it('gives each player what they declared', () => {
        const table = { schweine: 'anna', hyperschweine: 'bert' }
        expect(pigsOf(table, 'anna')).toEqual([Pig.Schweine])
        expect(pigsOf(table, 'bert')).toEqual([Pig.Hyperschweine])
        expect(pigsOf(table, 'cora')).toEqual([])
    })

    it('gives one player both', () => {
        const table = { schweine: 'anna', hyperschweine: 'anna' }
        expect(pigsOf(table, 'anna')).toEqual([Pig.Schweine, Pig.Hyperschweine])
    })
})

describe('trumpChanges', () => {
    it('is empty while the usual trumps hold', () => {
        expect(trumpChanges({}, names)).toEqual([])
        expect(
            trumpChanges({ contract: { kind: GameKind.Armut, playerId: 'anna' } }, names)
        ).toEqual([])
        expect(
            trumpChanges({ contract: { kind: GameKind.Diamonds, playerId: 'anna' } }, names)
        ).toEqual([])
    })

    it('names a solo with other trumps', () => {
        expect(
            trumpChanges({ contract: { kind: GameKind.Queens, playerId: 'anna' } }, names)
        ).toEqual(['Queen solo · ANNA'])
    })

    it('names each pig declared, but no contract the usual trumps go with', () => {
        const contract = { kind: GameKind.Armut, playerId: 'cora' }
        expect(trumpChanges({ schweine: 'anna', hyperschweine: 'bert', contract }, names)).toEqual([
            'Schweine · ANNA',
            'Hyperschweine · BERT'
        ])
    })
})

describe('liftedTrumps', () => {
    it('counts the pigs, whose cards rank first', () => {
        const both = rankingOf(GameKind.Normal, { schweine: true, hyperschweine: true })
        expect(both.trumps.slice(0, 2)).toEqual([
            { suit: Suit.Diamonds, rank: Rank.Nine },
            { suit: Suit.Diamonds, rank: Rank.Ace }
        ])
        expect(liftedTrumps({})).toBe(0)
        expect(liftedTrumps({ schweine: 'anna' })).toBe(1)
        expect(liftedTrumps({ schweine: 'anna', hyperschweine: 'bert' })).toBe(2)
    })
})
