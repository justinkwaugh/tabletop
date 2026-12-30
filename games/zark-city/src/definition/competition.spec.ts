import { assert, Prng, validateGameResult, Visibility } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { ActionType } from './actions.js'
import { ZarkCityRuntime } from './runtime.js'
import { MachineState } from './states.js'
import { cardOf, ZARK_SUITS } from '../model/cards.js'
import { ZarkCityGameStateValidator, type ZarkCityProjectedState } from '../model/gameState.js'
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
    type ZarkCityGame
} from './tests/playthrough.js'

function rotations(playerIds: readonly string[]): string[][] {
    return playerIds.map((_, offset) => [...playerIds.slice(offset), ...playerIds.slice(0, offset)])
}

// Every colour holds a 5 of its own suit and nothing else, so every bid is level.
function levelHands(state: ZarkCityProjectedState): ZarkCityProjectedState {
    const fives = state.factions.map((_, index) => cardOf(ZARK_SUITS[index] ?? ZARK_SUITS[0], 5))
    const taken = new Set(fives)
    const returned = state.factions.flatMap((faction) => faction.hand ?? [])
    state.factions.forEach((faction, index) => {
        faction.hand = [fives[index] ?? -1]
        faction.handCount = 1
    })
    const items = [...state.deck.items, ...returned].filter((cardId) => !taken.has(cardId))
    state.deck = { items, remaining: items.length }
    return state
}

function act(
    game: ZarkCityGame,
    state: ZarkCityProjectedState,
    playerId: string,
    fields: Record<string, unknown> & { type: ActionType }
): ZarkCityProjectedState {
    const factionId = hydrate(state).factionOf(playerId).id
    return execute(game, state, userAction({ ...actionBase(game, playerId), factionId, ...fields }))
}

function playToEnd(game: ZarkCityGame, initial: ZarkCityProjectedState, seed: number) {
    const random = new Prng({ seed, invocations: 0 }).random
    let state = initial
    for (let count = 0; state.machineState !== MachineState.EndOfGame; count++) {
        if (count > 6000) throw Error('The game did not end')
        const action = chooseAction(game, state, random)
        if (action === undefined) throw Error(`Nobody can act in ${state.machineState}`)
        state = execute(game, state, action)
    }
    return state
}

describe.each([2, 3, 4, 5])('Zark City tournaments with %i players', (count) => {
    it('seats the assigned order, which settles level bids and lays the starting cards', () => {
        for (const order of rotations(playerIdsFor(count))) {
            const { game, state: initial } = startGame(
                createGame({}, playerIdsFor(count)),
                MASTER_SEED,
                { playerIds: order }
            )
            expect(game.protectedInformation).toBe(true)
            expect(initial.turnManager.turnOrder).toEqual(order)
            expect(initial.machineState).toBe(MachineState.Bidding)

            let state = levelHands(initial)
            for (const playerId of order) {
                const cardId = hydrate(state).factionOf(playerId).hand?.[0]
                state = act(game, state, playerId, { type: ActionType.Bid, cardId })
            }
            // Level bids keep the assigned order: seat one's card starts the city.
            expect(state.turnManager.turnOrder).toEqual(order)
            const first = hydrate(state).factionOf(order[0] ?? '')
            expect(state.board.territories).toEqual([
                { x: 0, y: 0, cardId: cardOf(ZARK_SUITS[first.id] ?? ZARK_SUITS[0], 5) }
            ])
            for (const [seat, playerId] of order.entries()) {
                if (seat === 0) continue
                expect(state.machineState).toBe(MachineState.PlacingStarters)
                expect(state.activePlayerIds).toEqual([playerId])
                state = act(game, state, playerId, { type: ActionType.PlaceStarter, x: seat, y: 0 })
            }
            expect(state.machineState).toBe(MachineState.Drawing)
            expect(state.activePlayerIds).toEqual([order[0]])
            assert(ZarkCityGameStateValidator.Check(state), 'Play must stay canonical')
        }
    })

    it('keeps the ordinary seeded setup, only the seats moved, and hides it in projections', () => {
        const game = createGame({}, playerIdsFor(count))
        const uninitialized = engine.generateUninitializedState(game, MASTER_SEED)
        const initialize = (playerIds?: string[]) =>
            ZarkCityRuntime.initializer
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
            expect(initialize(order)).toEqual(assigned)
            expect(assigned.turnManager.turnOrder).toEqual(order)
            expect({ ...assigned, turnManager: normal.turnManager }).toEqual(normal)
            assert(ZarkCityGameStateValidator.Check(assigned), 'Setup must be canonical')
            const perspectives: Visibility.Perspective[] = [
                { kind: 'spectator' },
                ...order.map((playerId): Visibility.Perspective => ({ kind: 'player', playerId }))
            ]
            for (const perspective of perspectives) {
                const view = ZarkCityRuntime.visibility.state.project(assigned, perspective)
                expect(view.deck).toEqual({ items: [], remaining: assigned.deck.remaining })
                expect(view.turnManager.turnOrder).toEqual(order)
                for (const faction of view.factions) {
                    const own =
                        perspective.kind === 'player' && perspective.playerId === faction.playerId
                    expect(Object.hasOwn(faction, 'hand')).toBe(own)
                }
                expect(() => ZarkCityRuntime.hydrator.hydrateState(view)).not.toThrow()
            }
        }
    })

    it('records a result tournaments accept from a finished assigned game', () => {
        const order = playerIdsFor(count).reverse()
        const { game, state: initial } = startGame(
            createGame({}, playerIdsFor(count)),
            MASTER_SEED,
            { playerIds: order }
        )
        const finished = playToEnd(game, initial, count)
        assert(ZarkCityGameStateValidator.Check(finished), 'The finished state must be canonical')
        expect(() => validateGameResult(finished)).not.toThrow()
        expect(finished.winningPlayerIds).toHaveLength(1)
        const finalScores = ZarkCityRuntime.scoring.finalScores(finished)
        expect(Object.keys(finalScores).toSorted()).toEqual(order.toSorted())
        expect(Object.values(finalScores).toSorted()).toEqual([
            ...Array<number>(count - 1).fill(0),
            1
        ])
        expect(finalScores[finished.winningPlayerIds[0] ?? '']).toBe(1)
    })
})
