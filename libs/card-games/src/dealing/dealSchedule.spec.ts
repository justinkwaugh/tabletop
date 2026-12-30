import { turnOrderFrom } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { dealPackets, packetForEach, type DealtPacket } from './dealSchedule.js'

function cards(count: number): string[] {
    return Array.from({ length: count }, (_, index) => `${index + 1}`)
}

function cardsOf(packets: readonly DealtPacket<string>[], place: string): string[] {
    return packets.filter((packet) => packet.to === place).flatMap((packet) => packet.cardIds)
}

describe('dealPackets', () => {
    it("deals Skat's three, skat, four and three, with the dealer of four sitting out", () => {
        const table = ['a', 'b', 'c', 'd']
        const dealerId = 'b'
        const seats = turnOrderFrom(table, 'c').filter((playerId) => playerId !== dealerId)
        const { packets, rest } = dealPackets(cards(32), [
            ...packetForEach(seats, 3),
            { to: 'skat', size: 2 },
            ...packetForEach(seats, 4),
            ...packetForEach(seats, 3)
        ])
        expect(packets).toHaveLength(10)
        expect(packets[0]).toEqual({ to: 'c', cardIds: ['1', '2', '3'] })
        expect(packets[3]).toEqual({ to: 'skat', cardIds: ['10', '11'] })
        expect(cardsOf(packets, 'c')).toEqual([1, 2, 3, 12, 13, 14, 15, 24, 25, 26].map(String))
        expect(cardsOf(packets, 'a')).toHaveLength(10)
        expect(cardsOf(packets, dealerId)).toEqual([])
        expect(rest).toEqual([])
    })

    it("deals Doppelkopf's whole hands at once", () => {
        const deck = cards(48)
        const { packets, rest } = dealPackets(deck, packetForEach(['a', 'b', 'c', 'd'], 12))
        expect(cardsOf(packets, 'b')).toEqual(deck.slice(12, 24))
        expect(packets.flatMap((packet) => packet.cardIds)).toEqual(deck)
        expect(rest).toEqual([])
    })

    it("leaves Oh Hell's turned card and stock when hands are small", () => {
        const { rest } = dealPackets(cards(52), packetForEach(['a', 'b', 'c'], 2))
        expect(rest).toHaveLength(46)
        expect(rest[0]).toBe('7')
    })

    it("goes on with Belote's deal after the bidding interrupts it", () => {
        const seats = ['a', 'b', 'c', 'd']
        const first = dealPackets(cards(32), [
            ...packetForEach(seats, 3),
            ...packetForEach(seats, 2)
        ])
        expect(first.rest).toHaveLength(12)
        const [turned, ...stock] = first.rest
        const second = dealPackets(stock, [
            { to: 'a', size: 2 },
            ...packetForEach(['b', 'c', 'd'], 3)
        ])
        expect([
            ...cardsOf(first.packets, 'a'),
            turned,
            ...cardsOf(second.packets, 'a')
        ]).toHaveLength(8)
        expect(second.rest).toEqual([])
    })

    it('refuses a schedule longer than the deck', () => {
        expect(() => dealPackets(cards(10), packetForEach(['a', 'b'], 6))).toThrow('too few')
    })
})
