import { describe, expect, it } from 'vitest'
import { opening } from '@tabletop/food-chain-magnate/testing'
import { reserveView } from './reserve.js'

function table() {
    const state = opening(3)
    const [viewer, second, third] = state.players
    viewer.reserve = 300
    second.reserve = 100
    third.reserve = 300
    return { state, viewer }
}

describe('what a viewer knows of the bank reserve', () => {
    it('is their own card while the reserve lies face down', () => {
        const { state, viewer } = table()
        expect(reserveView(state, viewer)).toEqual({ kind: 'own', cards: [300], own: 300 })
    })

    it('is every card for the holder of the milestone that looks at them', () => {
        const { state, viewer } = table()
        viewer.reservesSeen = [100, 300, 300]
        expect(reserveView(state, viewer)).toEqual({
            kind: 'seen',
            cards: [100, 300, 300],
            total: 700,
            ceoSlots: 4,
            unitPrice: 10,
            own: 300
        })
    })

    it('is a vote on the price with price cards, which all add the same', () => {
        const { state, viewer } = table()
        viewer.reservesSeen = [5, 20, 20]
        expect(reserveView(state, viewer, true)).toMatchObject({
            total: 600,
            ceoSlots: 3,
            unitPrice: 20
        })
    })

    it('is the cards turned up once the bank has broken', () => {
        const { state, viewer } = table()
        state.reserve = { cards: [100, 300, 300], setsPrice: false, round: 2 }
        expect(reserveView(state, viewer)).toEqual({
            kind: 'opened',
            cards: [100, 300, 300],
            total: 700,
            ceoSlots: 4,
            unitPrice: 10
        })
    })

    it('is nothing for somebody with no card in it', () => {
        expect(reserveView(table().state, undefined)).toEqual({ kind: 'hidden', cards: [] })
    })
})
