import { assert, GameEngine, validateGameResult } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { DoppelkopfGameStateValidator } from '../model/gameState.js'
import {
    createGame,
    createTestSession,
    playOutHand,
    sayGesund,
    TestMasterSeed
} from '../util/testHelper.js'
import { TimesAround, type DoppelkopfGameConfig } from './config.js'
import { DoppelkopfRuntime } from './runtime.js'
import { MachineState } from './states.js'

const engine = new GameEngine(DoppelkopfRuntime)

function rotations(playerIds: string[]): string[][] {
    return playerIds.map((_, offset) => [...playerIds.slice(offset), ...playerIds.slice(0, offset)])
}

function startAssigned(order: string[], config: Partial<DoppelkopfGameConfig>) {
    const game = createGame(config)
    const { initialState, startedGame } = engine.startGame(game, {
        masterSeed: TestMasterSeed,
        startingPositions: { playerIds: order }
    })
    return { startedGame, session: createTestSession(startedGame, initialState) }
}

const Configs: Partial<DoppelkopfGameConfig>[] = [
    ...Object.values(TimesAround).map((timesAround) => ({ timesAround })),
    { compulsorySolo: false },
    { secondDulleWins: false },
    { withoutNines: true },
    { armut: false },
    { fiveNinesRedeal: false }
]

describe.each(Configs)('Doppelkopf tournaments, %j', (config) => {
    it('makes seat one Forehand, the first to lead, and the others follow in order', () => {
        const players = createGame().players.map((player) => player.id)
        for (const order of [...rotations(players), ...rotations(players.toReversed())]) {
            const { startedGame, session } = startAssigned(order, config)
            expect(startedGame.protectedInformation).toBe(true)
            expect(session.state.turnManager.turnOrder).toEqual(order)
            expect(session.state.dealerId).toBe(order[3])
            sayGesund(session)
            const played: string[] = []
            for (let card = 0; card < 4; card++) {
                const playerId = session.activePlayerId()
                played.push(playerId)
                session.play(session.hydrated().legalPlays(playerId)[0])
            }
            expect(played).toEqual(order)
        }
    })

    it('keeps the ordinary seeded setup, seat by seat, and projects it for every Perspective', () => {
        const game = createGame(config)
        const uninitialized = engine.generateUninitializedState(game, TestMasterSeed)
        const initialize = (playerIds?: string[]) =>
            DoppelkopfRuntime.initializer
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
            assert(DoppelkopfGameStateValidator.Check(assigned), 'Setup must be canonical')
            expect(assigned.players.map((player) => player.hand)).toEqual(
                normal.players.map((player) => player.hand)
            )
            for (const player of assigned.players) {
                expect(player.color).toBe(
                    normal.players.find((other) => other.playerId === player.playerId)?.color
                )
            }
            for (const perspective of [
                { kind: 'spectator' } as const,
                ...order.map((playerId) => ({ kind: 'player', playerId }) as const)
            ]) {
                const view = DoppelkopfRuntime.visibility.state.project(assigned, perspective, {
                    config: game.config
                })
                expect(view).not.toHaveProperty('masterSeed')
                expect(view.turnManager.turnOrder).toEqual(order)
                for (const player of view.players) {
                    const own =
                        perspective.kind === 'player' && perspective.playerId === player.playerId
                    expect(Object.hasOwn(player, 'hand')).toBe(own)
                }
                expect(() => DoppelkopfRuntime.hydrator.hydrateState(view)).not.toThrow()
            }
        }
    })
})

describe('a finished tournament game', () => {
    it('records a result the host accepts and scores every player', () => {
        const order = createGame()
            .players.map((player) => player.id)
            .reverse()
        const { startedGame, session } = startAssigned(order, { timesAround: TimesAround.Two })
        expect(startedGame.progress).toMatchObject({ fraction: 0, label: 'Deal 1 of 12' })
        sayGesund(session)
        while (session.state.machineState !== MachineState.EndOfGame) {
            playOutHand(session)
        }
        const finished = session.state
        assert(DoppelkopfGameStateValidator.Check(finished), 'Finished state must be canonical')
        expect(() => validateGameResult(finished)).not.toThrow()
        expect(DoppelkopfRuntime.progression.progress(finished)).toEqual({
            fraction: 1,
            label: 'Last deal',
            final: true
        })
        const finalScores = DoppelkopfRuntime.scoring.finalScores(finished)
        const best = Math.max(...Object.values(finalScores))
        expect(finished.winningPlayerIds.length).toBeGreaterThan(0)
        expect(finished.winningPlayerIds.every((id) => finalScores[id] === best)).toBe(true)
        const spectatorView = DoppelkopfRuntime.visibility.state.project(
            finished,
            { kind: 'spectator' },
            { config: startedGame.config }
        )
        expect(DoppelkopfRuntime.scoring.finalScores(spectatorView)).toEqual(finalScores)
    })
})
