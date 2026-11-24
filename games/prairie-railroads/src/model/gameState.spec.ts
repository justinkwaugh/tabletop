import { describe, expect, it } from 'vitest'
import { PrairieRuntime } from '../definition/runtime.js'
import { startState } from '../testing/game.js'
import { RailroadId } from '../maps/types.js'
import { CardKind } from './cards.js'
import { CURRENT_PRAIRIE_REVISION, PrairieGameStateValidator } from './gameState.js'

describe.each([3, 4, 5])('the state of a %i player game', (count) => {
    it('survives dehydrating and hydrating unchanged', () => {
        const initial = startState(count)
        expect(PrairieGameStateValidator.Check(initial)).toBe(true)
        const hydrated = PrairieRuntime.hydrator.hydrateState(structuredClone(initial))
        const roundTripped = hydrated.dehydrate()
        expect(roundTripped).toEqual(initial)
        expect(PrairieRuntime.hydrator.hydrateState(roundTripped).dehydrate()).toEqual(initial)
    })

    it('hydrates the players, the turn order and the Draw deck with their behaviour', () => {
        const hydrated = PrairieRuntime.hydrator.hydrateState(startState(count))
        expect(hydrated.turnManager.turnOrder).toHaveLength(count)
        expect(hydrated.getPlayerState(hydrated.players[0].playerId).hand).toEqual(
            hydrated.players[0].hand
        )
        expect(hydrated.drawDeck.count()).toBe(hydrated.drawDeck.items.length)
        expect(hydrated.railroad(RailroadId.KP).owners).toEqual([])
    })
})

describe('the game state', () => {
    it('records the rules revision the game was created under', () => {
        expect(startState(4).prairieRevision).toBe(CURRENT_PRAIRIE_REVISION)
        expect(CURRENT_PRAIRIE_REVISION).toBe(1)
    })

    it('holds only what play changes, leaving rule data in code', () => {
        const state = startState(4)
        expect(Object.keys(state).sort()).toEqual(
            [
                'actionChecksum',
                'actionCount',
                'activePlayerIds',
                'auction',
                'drawDeck',
                'dividendsPlayed',
                'gameId',
                'grown',
                'id',
                'machineState',
                'masterSeed',
                'players',
                'prairieRevision',
                'prng',
                'protectedPrng',
                'railroads',
                'result',
                'seed',
                'systemVersion',
                'track',
                'turnManager',
                'used',
                'westernBuilds',
                'winningPlayerIds'
            ].sort()
        )
        expect(Object.keys(state.players[0]).sort()).toEqual(
            ['cash', 'color', 'hand', 'playerId'].sort()
        )
        expect(Object.keys(state.railroads[0]).sort()).toEqual(['id', 'owners', 'treasury'])
    })

    it('keeps hands, the Used pile and the Draw deck as card kinds', () => {
        const state = startState(4)
        expect(Object.keys(state.used).sort()).toEqual(
            [CardKind.ConstructTrack, CardKind.OfferStock, CardKind.PayDividends].sort()
        )
        expect(state.drawDeck.items.every((kind) => Object.values(CardKind).includes(kind))).toBe(
            true
        )
    })
})
