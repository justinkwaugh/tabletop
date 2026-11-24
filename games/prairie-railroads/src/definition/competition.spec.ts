import { describe, expect, it } from 'vitest'
import {
    GameEngine,
    GameResult,
    MachineContext,
    assert,
    validateGameResult
} from '@tabletop/common'
import { PrairieGameStateValidator, type PrairieGameState } from '../model/gameState.js'
import { playRandomGame } from '../testing/bot.js'
import { MASTER_SEED, createGame } from '../testing/game.js'
import { PrairieRuntime } from './runtime.js'
import { MachineState } from './states.js'

const engine = new GameEngine(PrairieRuntime)

function rotations(playerIds: string[]): string[][] {
    return playerIds.map((_, offset) => [...playerIds.slice(offset), ...playerIds.slice(0, offset)])
}

// Seat order decides the player array, the turn manager and who opens the first auction;
// everything else must match an unassigned game with the same seed.
function orderIndependent(state: PrairieGameState) {
    const { players, turnManager, auction, activePlayerIds, ...rest } = state
    return {
        ...rest,
        players: players.toSorted((a, b) => a.playerId.localeCompare(b.playerId)),
        auctionRailroad: auction?.railroadId,
        turnSeries: turnManager.series,
        orderBound: [turnManager.turnOrder.length, activePlayerIds.length]
    }
}

describe.each([3, 4, 5])('Prairie Railroads tournaments with %i players', (count) => {
    const seats = createGame(count).players.map((player) => player.id)

    it('opens the first auction with seat one and bids in the assigned order', () => {
        const game = createGame(count)
        for (const order of rotations(seats)) {
            const { initialState } = engine.startGame(game, {
                masterSeed: MASTER_SEED,
                startingPositions: { playerIds: order }
            })
            const state = PrairieRuntime.hydrator.hydrateState(initialState)
            expect(state.turnManager.turnOrder).toEqual(order)
            expect(state.machineState).toBe(MachineState.Bidding)
            expect(state.activePlayerIds).toEqual([order[0]])
            expect(state.auction?.bidding.auctioneerId).toBe(order[0])
            expect(
                state.auction?.bidding.participants.map((participant) => participant.playerId)
            ).toEqual(order)
        }
    })

    it('keeps ordinary seeded setup for every assigned order', () => {
        const game = createGame(count)
        const uninitialized = engine.generateUninitializedState(game, MASTER_SEED)
        const initialize = (playerIds?: string[]) =>
            PrairieRuntime.initializer
                .initializeGameState(
                    game,
                    structuredClone(uninitialized),
                    playerIds ? { playerIds } : undefined
                )
                .dehydrate()
        const normal = initialize()
        expect(initialize(normal.turnManager.turnOrder)).toEqual(normal)
        for (const order of rotations([...normal.turnManager.turnOrder].reverse())) {
            const assigned = initialize(order)
            expect(assigned.turnManager.turnOrder).toEqual(order)
            expect(orderIndependent(assigned)).toEqual(orderIndependent(normal))
            assert(PrairieGameStateValidator.Check(assigned), 'Setup must be canonical')
        }
    })

    it.each(rotations(seats).map((order, rotation) => ({ order, rotation })))(
        'finishes and scores a random legal game in seat rotation $rotation',
        ({ order, rotation }) => {
            const { final } = playRandomGame({ count, moveSeed: rotation + 1, order })
            assert(PrairieGameStateValidator.Check(final), 'Finished state must be canonical')
            expect(final.machineState).toBe(MachineState.EndOfGame)
            expect(() => validateGameResult(final)).not.toThrow()
            const finalScores = PrairieRuntime.scoring.finalScores(final)
            expect(Object.keys(finalScores).toSorted()).toEqual(order.toSorted())
            const best = Math.max(...Object.values(finalScores))
            expect(final.winningPlayerIds.length).toBeGreaterThan(0)
            expect(final.winningPlayerIds.every((playerId) => finalScores[playerId] === best)).toBe(
                true
            )
            expect(order.filter((playerId) => finalScores[playerId] === best).toSorted()).toEqual(
                final.winningPlayerIds.toSorted()
            )
            const hydrated = PrairieRuntime.hydrator.hydrateState(final)
            for (const playerId of order) {
                expect(hydrated.projectedFinalCash(playerId)).toBe(finalScores[playerId])
            }
        }
    )
})

// The end entered from controlled final cash: nothing in play, the treasuries discarded.
describe('Prairie Railroads terminal results', () => {
    it.each([
        { cash: [90, 75, 60, 40], winners: ['dana'] },
        { cash: [75, 90, 90, 40], winners: ['rhys', 'ann'] },
        { cash: [70, 70, 70, 70], winners: ['dana', 'rhys', 'ann', 'tovah'] }
    ])('declares the winners for final cash $cash', ({ cash, winners }) => {
        const game = createGame(4)
        const seats = game.players.map((player) => player.id)
        const state = PrairieRuntime.hydrator.hydrateState(
            engine.startGame(game, {
                masterSeed: MASTER_SEED,
                startingPositions: { playerIds: [...seats].reverse() }
            }).initialState
        )
        state.auction = undefined
        state.cardInPlay = undefined
        for (const railroad of state.railroads) {
            railroad.treasury = 0
        }
        for (const player of state.players) {
            player.cash = cash[seats.indexOf(player.playerId)]
        }
        state.machineState = MachineState.EndOfGame
        PrairieRuntime.stateHandlers[MachineState.EndOfGame].enter(
            new MachineContext({ gameState: state, gameConfig: game.config })
        )
        const final = state.dehydrate()
        expect(final.result).toBe(winners.length === 1 ? GameResult.Win : GameResult.Draw)
        expect(final.winningPlayerIds.toSorted()).toEqual(winners.toSorted())
        expect(final.activePlayerIds).toEqual([])
        expect(() => validateGameResult(final)).not.toThrow()
        expect(PrairieRuntime.scoring.finalScores(final)).toEqual(
            Object.fromEntries(seats.map((playerId, index) => [playerId, cash[index]]))
        )
    })
})
