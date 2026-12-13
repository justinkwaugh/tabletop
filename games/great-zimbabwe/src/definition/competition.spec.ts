import { describe, expect, it } from 'vitest'
import {
    ActionSource,
    GameResult,
    Prng,
    assert,
    assertExists,
    validateGameResult,
    type Game
} from '@tabletop/common'
import { isPassBid } from '../actions/generosity.js'
import { GodId } from '../components/gods.js'
import {
    ZimbabweGameStateValidator,
    type HydratedZimbabweGameState,
    type ZimbabweGameState
} from '../model/gameState.js'
import { standings } from '../model/requirements.js'
import { compareMythologies } from '../model/rounds.js'
import { botAction } from '../testing/bot.js'
import { cultureTable } from '../testing/positions.js'
import { Table, createGame, engine, masterSeed } from '../testing/table.js'
import { ActionType } from './actions.js'
import { GodPool } from './gameConfig.js'
import { ZimbabweRuntime } from './runtime.js'
import { MachineState } from './states.js'

const COUNTS = [2, 3, 4, 5]
const POOLS = Object.values(GodPool)
const TABLES = COUNTS.flatMap((count) => POOLS.map((gods): [number, GodPool] => [count, gods]))

function rotations(playerIds: string[]): string[][] {
    return playerIds.map((_, offset) => [...playerIds.slice(offset), ...playerIds.slice(0, offset)])
}

function reversed(playerIds: string[]): string[] {
    return [...playerIds].reverse()
}

function playOne(game: Game, state: ZimbabweGameState, random: Prng): ZimbabweGameState {
    const [playerId] = state.activePlayerIds
    assertExists(playerId, `No active player in ${state.machineState}`)
    const action = botAction(
        ZimbabweRuntime.hydrator.hydrateState(structuredClone(state)),
        playerId,
        random
    )
    return engine.executeCanonicalAction({ game, state, action }).updatedState
}

describe.each(TABLES)('a tournament table of %i with the %s gods', (count, gods) => {
    // Seat one places the first monument and the seats follow in order. The first gifts then run
    // the other way, as the rules stack the markers: the last seat gives first and seat one last.
    it('seats the players in the assigned order', () => {
        const game = createGame(count, 11, { gods })
        for (const order of rotations(game.players.map((player) => player.id))) {
            let state = engine.startGame(game, {
                masterSeed,
                startingPositions: { playerIds: order }
            }).initialState
            expect(state.turnManager.turnOrder).toEqual(order)
            expect(state.players.map((player) => player.playerId)).toEqual(order)
            expect(state.activePlayerIds).toEqual([order[0]])

            const random = new Prng({ seed: 5, invocations: 0 })
            const builders: string[] = []
            while (state.machineState === MachineState.FirstMonuments) {
                builders.push(...state.activePlayerIds)
                state = playOne(game, state, random)
            }
            expect(builders).toEqual(order)

            expect(state.machineState).toBe(MachineState.Generosity)
            expect(state.generosity?.plaques.map((plaque) => plaque.playerId)).toEqual(
                reversed(order)
            )
            expect(state.turnManager.turnOrder).toEqual(reversed(order))
            expect(state.activePlayerIds).toEqual([order.at(-1)])
        }
    })

    it('deals the same table whoever sits where', () => {
        const game = createGame(count, 11, { gods })
        const uninitialized = engine.generateUninitializedState(game, masterSeed)
        const initialize = (playerIds?: string[]) =>
            ZimbabweRuntime.initializer
                .initializeGameState(
                    game,
                    structuredClone(uninitialized),
                    playerIds ? { playerIds } : undefined
                )
                .dehydrate()
        const byId = (state: ZimbabweGameState) =>
            state.players.toSorted((a, b) => a.playerId.localeCompare(b.playerId))

        const ordinary = initialize()
        expect(initialize(ordinary.turnManager.turnOrder)).toEqual(ordinary)
        for (const order of rotations(reversed(ordinary.turnManager.turnOrder))) {
            const assigned = initialize(order)
            assert(ZimbabweGameStateValidator.Check(assigned), 'Setup is canonical')
            expect(assigned.turnManager.turnOrder).toEqual(order)
            expect(assigned.requirementMarkers).toEqual(reversed(order))
            expect(byId(assigned)).toEqual(byId(ordinary))
            expect({
                ...assigned,
                turnManager: ordinary.turnManager,
                players: ordinary.players,
                requirementMarkers: ordinary.requirementMarkers
            }).toEqual(ordinary)
        }
    })
})

describe.each(COUNTS)('a finished tournament game of %i', (count) => {
    it('scores every player by the distance past their requirement', { timeout: 30_000 }, () => {
        const game = createGame(count)
        const order = reversed(game.players.map((player) => player.id))
        let state = engine.startGame(game, {
            masterSeed,
            startingPositions: { playerIds: order }
        }).initialState
        const random = new Prng({ seed: 17 + count, invocations: 0 })
        for (let step = 0; step < 3000 && state.result === undefined; step++) {
            state = playOne(game, state, random)
        }
        assert(ZimbabweGameStateValidator.Check(state), 'The finished state is canonical')
        expect(() => validateGameResult(state)).not.toThrow()

        const finalScores = ZimbabweRuntime.scoring.finalScores(state)
        expect(Object.keys(finalScores).toSorted()).toEqual(order.toSorted())
        const margins = standings(ZimbabweRuntime.hydrator.hydrateState(structuredClone(state)))
        expect(finalScores).toEqual(
            Object.fromEntries(margins.map((standing) => [standing.playerId, standing.margin]))
        )
        const best = Math.max(...Object.values(finalScores))
        expect(state.winningPlayerIds).toHaveLength(1)
        expect(state.winningPlayerIds.every((playerId) => finalScores[playerId] === best)).toBe(
            true
        )
    })
})

describe('the result of a finished game', () => {
    type Finish = (state: HydratedZimbabweGameState, me: string, other: string) => string

    // Each case lays out the monuments and returns who should win.
    const cases: [string, boolean, Finish][] = [
        [
            'the greater distance past the requirement wins',
            false,
            (state, me, other) => {
                state.monuments = [
                    { cell: '0,1', playerId: me, level: 5 },
                    { cell: '2,1', playerId: other, level: 5 },
                    { cell: '4,1', playerId: other, level: 1 }
                ]
                return other
            }
        ],
        [
            'Xango’s player wins a level finish',
            true,
            (state, me, other) => {
                state.gods = [{ id: GodId.Xango, playerId: me, cattle: 0 }]
                state.monuments = [
                    { cell: '0,1', playerId: me, level: 5 },
                    { cell: '2,1', playerId: other, level: 5 },
                    { cell: '4,1', playerId: other, level: 1 },
                    { cell: '0,4', playerId: other, level: 1 }
                ]
                state.turnManager.turnOrder = [other, me]
                return me
            }
        ],
        [
            'the most points win a level finish without Xango',
            true,
            (state, me, other) => {
                state.gods = [{ id: GodId.Dziva, playerId: other, cattle: 0 }]
                state.monuments = [
                    { cell: '0,1', playerId: me, level: 5 },
                    { cell: '4,1', playerId: me, level: 1 },
                    { cell: '2,1', playerId: other, level: 5 },
                    { cell: '0,4', playerId: other, level: 2 }
                ]
                state.turnManager.turnOrder = [me, other]
                return other
            }
        ],
        [
            'the earlier in the order of play wins a finish level in everything',
            true,
            (state, me, other) => {
                state.monuments = [
                    { cell: '0,1', playerId: me, level: 5 },
                    { cell: '2,1', playerId: other, level: 5 }
                ]
                state.turnManager.turnOrder = [other, me]
                return other
            }
        ]
    ]

    it.each(cases)('%s', (_name, level, finish) => {
        const { table, me, other } = cultureTable()
        let winner = ''
        table.edit((state) => {
            winner = finish(state, me, other)
            compareMythologies(state)
        })
        const loser = winner === me ? other : me
        expect(table.state.result).toBe(GameResult.Win)
        expect(table.state.winningPlayerIds).toEqual([winner])
        expect(() => validateGameResult(table.state)).not.toThrow()

        // A player beaten only on a tiebreak carries the same score as the winner.
        const finalScores = ZimbabweRuntime.scoring.finalScores(table.state)
        expect(finalScores[winner]).toBeGreaterThanOrEqual(0)
        if (level) expect(finalScores[loser]).toBe(finalScores[winner])
        else expect(finalScores[loser]).toBeLessThan(finalScores[winner])
    })

    it('records a pass as forced only when the player could not give', () => {
        const game = createGame(2)
        let state = engine.startGame(game, { masterSeed }).initialState
        const random = new Prng({ seed: 5, invocations: 0 })
        while (state.machineState === MachineState.FirstMonuments) {
            state = playOne(game, state, random)
        }
        const [playerId] = state.activePlayerIds
        assertExists(playerId, 'A player is giving')
        // What a hand-made request could add to a pass it chose to make.
        const claim: Record<string, unknown> = { forced: true }
        const { processedActions } = engine.executeCanonicalAction({
            game,
            state,
            action: {
                id: 'pass',
                gameId: state.gameId,
                source: ActionSource.User,
                type: ActionType.PassBid,
                playerId,
                ...claim
            }
        })
        const [pass] = processedActions
        assert(isPassBid(pass), 'The pass is recorded')
        expect(pass).not.toHaveProperty('forced')
        expect(pass.metadata?.place).toBe(2)
        expect(pass.metadata).not.toHaveProperty('forced')

        const table = new Table(3)
        table.playBotUntil(MachineState.Generosity, new Prng({ seed: 5, invocations: 0 }))
        const giver = table.active
        table.edit((edited) => {
            for (const player of edited.players) {
                if (player.playerId !== giver) player.cattle = 0
            }
        })
        const passes = table.act(giver, { type: ActionType.Bid, amount: 1 }).filter(isPassBid)
        expect(passes).toHaveLength(2)
        for (const forcedPass of passes) {
            expect(forcedPass.source).toBe(ActionSource.System)
            expect(forcedPass.metadata?.forced).toBe(true)
        }
    })
})
