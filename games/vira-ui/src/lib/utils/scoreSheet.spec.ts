import { Suit } from '@tabletop/vira'
import { describe, expect, it } from 'vitest'
import lastDeal from '../../scenarios/last-deal.json'
import { poolChanges, poolShare, trumpStanding, type PoolLine } from './scoreSheet.js'

const lines: PoolLine[] = lastDeal.state.ledger

describe('the score sheet', () => {
    it('adds up to zero on every line, the pool in pinnar as the players are', () => {
        const pool = poolChanges(lines)
        expect(lines.length).toBeGreaterThan(3)
        lines.forEach(({ changes }, index) => {
            const players = changes.reduce((sum, { pinnar }) => sum + pinnar, 0)
            expect(players + (pool[index] ?? NaN)).toBe(0)
        })
    })

    it('names what the trumps were worth beside that hand’s Preference card', () => {
        const hand = { preferenceCard: 'spades-10', gaskMisar: false }
        expect(trumpStanding({ ...hand, trump: Suit.Spades })).toBe('Preference')
        expect(trumpStanding({ ...hand, trump: Suit.Clubs })).toBe('Second')
        expect(trumpStanding({ ...hand, trump: Suit.Hearts })).toBe('Common')
        expect(trumpStanding(hand)).toBeUndefined()
    })

    it('finds what a player took from the pool shared out at the end', () => {
        const [change] = lines[0]?.changes ?? []
        const playerId = change?.playerId ?? ''
        const played = lines.reduce(
            (sum, { changes }) =>
                sum + (changes.find((line) => line.playerId === playerId)?.pinnar ?? 0),
            0
        )
        expect(poolShare(lines, playerId, played + 5)).toBe(5)
    })
})
