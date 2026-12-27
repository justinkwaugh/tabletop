import { assert, GameEngine, validateGameResult } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { CoiffeurJassGameStateValidator } from '../model/gameState.js'
import {
    createGame,
    createTestSession,
    step,
    playOutGame,
    TestMasterSeed
} from '../util/testHelper.js'
import { contractsFor, GameLength, TieBreak, type CoiffeurJassGameConfig } from './config.js'
import { CoiffeurJassRuntime } from './runtime.js'

const Setups: CoiffeurJassGameConfig[] = Object.values(GameLength).flatMap((length) =>
    Object.values(TieBreak).map((tieBreak) => ({ length, tieBreak }))
)

const engine = new GameEngine(CoiffeurJassRuntime)

function rotations(playerIds: string[]): string[][] {
    return playerIds.map((_, offset) => [...playerIds.slice(offset), ...playerIds.slice(0, offset)])
}

function startAssigned(order: string[], config: CoiffeurJassGameConfig) {
    const { initialState, startedGame } = engine.startGame(createGame(config), {
        masterSeed: TestMasterSeed,
        startingPositions: { playerIds: order }
    })
    return { startedGame, session: createTestSession(startedGame, initialState) }
}

describe.each(Setups)('Coiffeur Jass tournaments: $length, $tieBreak', (config) => {
    it('makes seat one the first to choose, and the later seats play in order', () => {
        const players = createGame().players.map((player) => player.id)
        for (const order of [...rotations(players), ...rotations(players.toReversed())]) {
            const { startedGame, session } = startAssigned(order, config)
            expect(session.state.contracts).toEqual(contractsFor(config.length))
            expect(session.state.tieBreak).toBe(config.tieBreak)
            expect(startedGame.protectedInformation).toBe(true)
            expect(session.state.turnManager.turnOrder).toEqual(order)
            expect(session.state.dealerId).toBe(order[2])
            const players: string[] = []
            step(session)
            for (let play = 0; play < order.length; play++) {
                players.push(session.activePlayerId())
                step(session)
            }
            expect(players).toEqual(order)
        }
    })

    it('keeps the ordinary seeded setup, seat by seat, and projects it for every Perspective', () => {
        const game = createGame(config)
        const uninitialized = engine.generateUninitializedState(game, TestMasterSeed)
        const initialize = (playerIds?: string[]) =>
            CoiffeurJassRuntime.initializer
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
            assert(CoiffeurJassGameStateValidator.Check(assigned), 'Setup must be canonical')
            expect(assigned.turnManager.turnOrder).toEqual(order)
            // Each seat is dealt what that seat is dealt in the ordinary game, and every player
            // keeps their colour.
            expect(assigned.players.map((player) => player.hand)).toEqual(
                normal.players.map((player) => player.hand)
            )
            for (const player of assigned.players) {
                expect(player.color).toBe(
                    normal.players.find((other) => other.playerId === player.playerId)?.color
                )
            }
            expect({
                ...assigned,
                turnManager: normal.turnManager,
                dealerId: normal.dealerId,
                players: normal.players,
                trick: normal.trick
            }).toEqual(normal)
            for (const perspective of [
                { kind: 'spectator' } as const,
                ...order.map((playerId) => ({ kind: 'player', playerId }) as const)
            ]) {
                const view = CoiffeurJassRuntime.visibility.state.project(assigned, perspective, {
                    config: game.config
                })
                expect(view).not.toHaveProperty('masterSeed')
                expect(view.turnManager.turnOrder).toEqual(order)
                for (const player of view.players) {
                    const own =
                        perspective.kind === 'player' && perspective.playerId === player.playerId
                    expect(Object.hasOwn(player, 'hand')).toBe(own)
                }
                expect(() => CoiffeurJassRuntime.hydrator.hydrateState(view)).not.toThrow()
            }
        }
    })
})

describe.each(Setups)('a finished tournament game: $length, $tieBreak', (config) => {
    it('records a result the host accepts and scores every player', () => {
        const order = createGame()
            .players.map((player) => player.id)
            .reverse()
        const { startedGame, session } = startAssigned(order, config)
        playOutGame(session)
        const finished = session.state
        assert(CoiffeurJassGameStateValidator.Check(finished), 'Finished state must be canonical')
        expect(() => validateGameResult(finished)).not.toThrow()
        const finalScores = CoiffeurJassRuntime.scoring.finalScores(finished)
        expect(Object.keys(finalScores).toSorted()).toEqual(order.toSorted())
        const best = Math.max(...Object.values(finalScores))
        expect(finished.winningPlayerIds.every((playerId) => finalScores[playerId] === best)).toBe(
            true
        )
        const spectatorView = CoiffeurJassRuntime.visibility.state.project(
            finished,
            { kind: 'spectator' },
            { config: startedGame.config }
        )
        expect(CoiffeurJassRuntime.scoring.finalScores(spectatorView)).toEqual(finalScores)
    })
})
