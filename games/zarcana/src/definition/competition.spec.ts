import { assert, GameResult, Prng, validateGameResult } from '@tabletop/common'
import { minorCard, Suit } from '@tabletop/card-territory'
import { describe, expect, it } from 'vitest'
import { ZarcanaGameStateValidator, type ZarcanaProjectedState } from '../model/gameState.js'
import { ActionType } from './actions.js'
import { Length } from './config.js'
import { ZarcanaRuntime } from './runtime.js'
import { MachineState } from './states.js'
import {
    actionBase,
    chooseAction,
    createGame,
    engine,
    execute,
    hydrate,
    MASTER_SEED,
    playerIdsFor,
    startGame,
    userAction,
    type ZarcanaGame
} from './tests/playthrough.js'

function rotations(playerIds: readonly string[]): string[][] {
    return playerIds.map((_, offset) => [...playerIds.slice(offset), ...playerIds.slice(0, offset)])
}

function start(game: ZarcanaGame, playerIds: string[]) {
    return startGame(game, MASTER_SEED, { playerIds }).state
}

// Bids each colour's card: those named in `high` a ten, the rest a two of their own suit each.
function bidAll(game: ZarcanaGame, state: ZarcanaProjectedState, high: readonly string[]) {
    const suits = [Suit.Cups, Suit.Rods, Suit.Discs, Suit.Swords]
    state.factions.forEach((faction, index) => {
        const rank = high.includes(faction.playerId) ? 10 : 2 + Math.floor(index / suits.length)
        const suit = suits[index % suits.length]
        assert(suit !== undefined, 'A suit')
        faction.hand = [minorCard(suit, rank)]
        faction.handCount = 1
    })
    return state.factions.reduce((after, faction) => {
        const bid = userAction({
            ...actionBase(game, faction.playerId),
            type: ActionType.Bid,
            factionId: faction.id,
            cardId: faction.hand?.[0]
        })
        return execute(game, after, bid)
    }, state)
}

const SETUPS = [2, 3, 4, 5, 6].flatMap((players) =>
    [Length.Standard, Length.Short].flatMap((length) =>
        [false, true].map((extraCards) => ({ players, config: { length, extraCards } }))
    )
)

describe.each(SETUPS)('Zarcana tournaments: $players players, $config', ({ players, config }) => {
    it('changes only the seating of an ordinary seeded setup', () => {
        const game = createGame(config, playerIdsFor(players))
        const uninitialized = engine.generateUninitializedState(game, MASTER_SEED)
        const initialize = (playerIds?: string[]) =>
            ZarcanaRuntime.initializer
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
            assert(ZarcanaGameStateValidator.Check(assigned), 'Setup must be canonical')
            expect(assigned.turnManager.turnOrder).toEqual(order)
            expect({ ...assigned, turnManager: normal.turnManager }).toEqual(normal)
        }
    })

    it('leaves the first turn to the bids, the seats after it in the assigned order', () => {
        const game = createGame(config, playerIdsFor(players))
        for (const order of rotations(game.players.map((player) => player.id).reverse())) {
            const initial = start(game, order)
            expect(initial.machineState).toBe(MachineState.Bidding)
            const leader = order[1]
            assert(leader !== undefined, 'A second seat')
            const after = bidAll(game, initial, [leader])
            expect(after.activePlayerIds).toEqual([leader])
            // Those who bid alike keep their assigned order, round from the first player.
            const values = new Map(
                initial.factions.map((faction, index) => [faction.playerId, index < 4 ? 0 : 1])
            )
            const rest = [...order.slice(2), ...order.slice(0, 1)]
            const expected = rest.toSorted((a, b) => (values.get(b) ?? 0) - (values.get(a) ?? 0))
            expect(after.turnManager.turnOrder).toEqual([leader, ...expected])
        }
    })
})

describe('Zarcana tournament results', () => {
    it.each([2, 3, 4, 5, 6])('are valid for games of %i players won and drawn', (players) => {
        const game = createGame({ length: Length.Short }, playerIdsFor(players))
        const order = game.players.map((player) => player.id).reverse()
        for (let seed = 1; seed <= 3; seed++) {
            const random = new Prng({ seed, invocations: 0 }).random
            let state = start(game, order)
            for (let step = 0; step < 4000; step++) {
                const action = chooseAction(game, state, random)
                if (action === undefined) break
                state = execute(game, state, action)
            }
            expect(state.machineState).toBe(MachineState.EndOfGame)
            assert(ZarcanaGameStateValidator.Check(state), 'A finished game is canonical')
            expect(() => validateGameResult(state)).not.toThrow()
            const scores = ZarcanaRuntime.scoring.finalScores(state)
            const best = Math.max(...Object.values(scores))
            const leaders = order.filter((playerId) => scores[playerId] === best)
            expect(state.winningPlayerIds.toSorted()).toEqual(leaders.toSorted())
            expect(state.result).toBe(leaders.length === 1 ? GameResult.Win : GameResult.Draw)
            expect(hydrate(state).turnFactionId).toBeUndefined()
        }
    })
})
