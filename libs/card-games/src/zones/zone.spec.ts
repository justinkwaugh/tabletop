import { Visibility } from '@tabletop/common'
import * as Type from 'typebox'
import { describe, expect, it } from 'vitest'
import { Zone } from './zone.js'

const CardIds = Type.Array(Type.String())
const Count = Type.Integer({ minimum: 0 })

const Player = Type.Object({
    playerId: Type.String(),
    hand: Visibility.protect(CardIds, {
        policy: Visibility.Policy.anyOf(
            Visibility.Policy.Owner,
            Visibility.Policy.stateEquals('handsOpen', true)
        )
    }),
    handCount: Count,
    melds: CardIds
})
const State = Type.Object({
    players: Type.Array(Player),
    stock: Visibility.protect(CardIds, { policy: Visibility.Policy.HostOnly }),
    stockCount: Count,
    kitty: Visibility.protect(CardIds, { policy: Visibility.Policy.HostOnly }),
    handsOpen: Type.Boolean()
})

const Hand = new Zone({ cards: 'hand', count: 'handCount' })
const Melds = new Zone({ cards: 'melds' })
const Stock = new Zone({ cards: 'stock', count: 'stockCount' })
const Kitty = new Zone({ cards: 'kitty' })

function newPlayer(playerId: string): Type.Static<typeof Player> {
    return { playerId, hand: [], handCount: 0, melds: [] }
}

function dealtState() {
    const alice = newPlayer('alice')
    const bob = newPlayer('bob')
    const state = {
        players: [alice, bob],
        stock: [],
        stockCount: 0,
        kitty: [],
        handsOpen: false
    }
    Hand.add(alice, ['clubs-A', 'hearts-K'])
    Hand.add(bob, ['spades-7', 'spades-8', 'spades-9'])
    Melds.add(alice, ['hearts-K'])
    Stock.add(state, ['diamonds-10', 'diamonds-J'])
    Kitty.add(state, ['hearts-2'])
    return { state, alice, bob }
}

const projector = Visibility.createProjector(State)
const Spectator: Visibility.Perspective = { kind: 'spectator' }
const Alice: Visibility.Perspective = { kind: 'player', playerId: 'alice' }

describe('Zone', () => {
    it('keeps the count in step with the cards', () => {
        const { alice } = dealtState()
        Hand.add(alice, ['clubs-2'])
        expect(alice).toMatchObject({ hand: ['clubs-A', 'hearts-K', 'clubs-2'], handCount: 3 })
        Hand.remove(alice, ['clubs-A', 'clubs-2'])
        expect(alice).toMatchObject({ hand: ['hearts-K'], handCount: 1 })
        Hand.replace(alice, ['spades-2', 'spades-3'])
        expect(alice).toMatchObject({ hand: ['spades-2', 'spades-3'], handCount: 2 })
        Hand.clear(alice)
        expect(alice).toMatchObject({ hand: [], handCount: 0 })
    })

    it('moves nothing when one of the cards is missing', () => {
        const { alice } = dealtState()
        expect(() => Hand.remove(alice, ['clubs-A', 'clubs-3'])).toThrow('no clubs-3 in hand')
        expect(() => Hand.remove(alice, ['clubs-A', 'clubs-A'])).toThrow('no clubs-A in hand')
        expect(alice).toMatchObject({ hand: ['clubs-A', 'hearts-K'], handCount: 2 })
    })

    it('does not share its cards with the list they came from', () => {
        const { alice } = dealtState()
        const packet = ['clubs-2']
        Hand.replace(alice, packet)
        Hand.add(alice, ['clubs-3'])
        expect(packet).toEqual(['clubs-2'])
    })

    it('adds no count to a state that declares none', () => {
        const { state } = dealtState()
        Kitty.remove(state, ['hearts-2'])
        expect(Object.keys(state).sort()).toEqual([
            'handsOpen',
            'kitty',
            'players',
            'stock',
            'stockCount'
        ])
    })
})

describe('what a Zone lets others see', () => {
    it('gives a spectator the counts and public cards, but no hidden card IDs', () => {
        const view = projector.project(dealtState().state, Spectator)
        expect(view).toEqual({
            players: [
                { playerId: 'alice', handCount: 2, melds: ['hearts-K'] },
                { playerId: 'bob', handCount: 3, melds: [] }
            ],
            stockCount: 2,
            handsOpen: false
        })
    })

    it('refuses to act on cards the viewer cannot see', () => {
        const [alice, bob] = projector.project(dealtState().state, Alice).players
        expect(Hand.knownCards(alice)).toEqual(['clubs-A', 'hearts-K'])
        expect(() => Hand.knownCards(bob)).toThrow('The cards in hand are hidden')
        expect(() => Hand.add(bob, ['clubs-2'])).toThrow('hidden')
        expect(() => Hand.remove(bob, ['spades-7'])).toThrow('hidden')
        expect(bob).toEqual({ playerId: 'bob', handCount: 3, melds: [] })
    })

    it('opens to everyone when the title’s condition holds', () => {
        const { state } = dealtState()
        state.handsOpen = true
        const [alice, bob] = projector.project(state, Spectator).players
        expect(Hand.knownCards(alice)).toEqual(['clubs-A', 'hearts-K'])
        expect(Hand.knownCards(bob)).toEqual(['spades-7', 'spades-8', 'spades-9'])
    })
})
