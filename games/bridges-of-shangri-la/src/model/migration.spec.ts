import { ActionSource, assertExists, GameResult } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { HydratedBeginJourney } from '../actions/beginJourney.js'
import { EndOfGameStateHandler } from '../stateHandlers/endOfGame.js'
import { ActionType } from '../definition/actions.js'
import { Discipline } from '../definition/discipline.js'
import { BridgesRuntime } from '../definition/runtime.js'
import { createGame, engine } from '../util/testPlaythrough.js'
import { MigrationOutcome, resolveMigration } from './migration.js'
import type { HydratedBridgesGameState } from './gameState.js'
import { MachineContext } from '@tabletop/common'

const { Book, Mask, Claw, Eye, Mushroom, Candle, Moon } = Discipline
const [BLUE, RED, BLACK, WHITE] = ['p0', 'p1', 'p2', 'p3']

function emptyState() {
    const game = createGame(4)
    return {
        game,
        state: BridgesRuntime.hydrator.hydrateState(engine.startGame(game).initialState)
    }
}

function place(
    state: HydratedBridgesGameState,
    village: number,
    scholars: [Discipline, string, 1 | 2][]
) {
    for (const [discipline, playerId, count] of scholars) {
        state.board.villages[village].addMaster(discipline, playerId)
        state.getPlayerState(playerId).removePiece(discipline)
        if (count === 2) {
            state.board.villages[village].addStudent(discipline, playerId)
            state.getPlayerState(playerId).removePiece(discipline)
        }
    }
    state.score()
}

function migrate(
    state: HydratedBridgesGameState,
    from: number,
    to: number,
    playerId: string = RED
) {
    const action = new HydratedBeginJourney({
        id: 'migrate',
        gameId: state.gameId,
        source: ActionSource.User,
        type: ActionType.BeginJourney,
        playerId,
        from,
        to
    })
    action.apply(state)
    assertExists(action.metadata)
    return action.metadata
}

describe('Migrating students', () => {
    it('follows the rulebook when the destination is stronger', () => {
        const { state } = emptyState()
        place(state, 7, [
            [Mask, WHITE, 2],
            [Eye, RED, 2],
            [Candle, RED, 2],
            [Moon, BLUE, 2]
        ])
        place(state, 8, [
            [Book, BLACK, 2],
            [Mask, BLACK, 2],
            [Claw, BLUE, 1],
            [Candle, BLUE, 2],
            [Moon, BLUE, 1]
        ])
        for (const neighbor of [4, 10, 11]) {
            const { villages } = state.board
            villages[7].neighbors = villages[7].neighbors.filter((village) => village !== neighbor)
        }
        const markers = state.stones
        const migration = migrate(state, 7, 8)
        expect(migration.originStronger).toBe(false)
        expect(migration.origin).toEqual({ scholars: 8, masters: 4 })
        expect(migration.destination).toEqual({ scholars: 8, masters: 5 })
        expect(migration.migrants.map(({ discipline, outcome }) => [discipline, outcome])).toEqual([
            [Mask, MigrationOutcome.Returns],
            [Eye, MigrationOutcome.Settles],
            [Candle, MigrationOutcome.Returns],
            [Moon, MigrationOutcome.Returns]
        ])
        expect(migration.peace).toEqual([7])
        expect(state.board.villages[7].stone).toBe(true)
        expect(state.stones).toBe(markers - 1)
        expect(state.board.villages[8].spaces[Eye]).toEqual({
            masterType: Eye,
            playerId: RED,
            student: false
        })
        expect(state.getPlayerState(WHITE).pieces[Mask]).toBe(5)
        expect(state.board.villages[7].strength()).toBe(4)
    })

    it('follows the rulebook when the origin is stronger', () => {
        const { state } = emptyState()
        place(state, 2, [
            [Book, BLACK, 2],
            [Mask, WHITE, 2],
            [Claw, BLUE, 2],
            [Mushroom, BLACK, 1],
            [Moon, BLUE, 2]
        ])
        place(state, 1, [
            [Book, WHITE, 1],
            [Mask, WHITE, 1],
            [Eye, RED, 1],
            [Moon, RED, 2]
        ])
        const migration = migrate(state, 2, 1, BLUE)
        expect(migration).toEqual({
            originStronger: true,
            origin: { scholars: 9, masters: 5 },
            destination: { scholars: 5, masters: 4 },
            migrants: [
                {
                    discipline: Book,
                    playerId: BLACK,
                    outcome: MigrationOutcome.Displaces,
                    displaced: { playerId: WHITE, scholars: 1 }
                },
                { discipline: Mask, playerId: WHITE, outcome: MigrationOutcome.Joins },
                { discipline: Claw, playerId: BLUE, outcome: MigrationOutcome.Settles },
                {
                    discipline: Moon,
                    playerId: BLUE,
                    outcome: MigrationOutcome.Displaces,
                    displaced: { playerId: RED, scholars: 2 }
                }
            ],
            peace: []
        })
        const { spaces } = state.board.villages[1]
        expect(spaces[Book]).toEqual({ masterType: Book, playerId: BLACK, student: false })
        expect(spaces[Mask]).toEqual({ masterType: Mask, playerId: WHITE, student: true })
        expect(spaces[Moon]).toEqual({ masterType: Moon, playerId: BLUE, student: false })
        expect(state.getPlayerState(WHITE).pieces[Book]).toBe(6)
        expect(state.getPlayerState(RED).pieces[Moon]).toBe(6)
        expect(state.board.villages[2].strength()).toBe(5)
        expect(state.board.villages[1].neighbors).not.toContain(2)
    })

    it('breaks a tie in strength by masters, then for the destination', () => {
        const { state } = emptyState()
        place(state, 0, [[Book, RED, 2]])
        place(state, 1, [
            [Mask, BLUE, 1],
            [Eye, BLUE, 1]
        ])
        expect(resolveMigration(state.board, 0, 1).originStronger).toBe(false)
        expect(resolveMigration(state.board, 1, 0).originStronger).toBe(true)
        place(state, 3, [[Moon, BLACK, 2]])
        expect(resolveMigration(state.board, 0, 3).originStronger).toBe(false)
        expect(resolveMigration(state.board, 3, 0).originStronger).toBe(false)
    })

    it('returns a student that finds two of its own colour', () => {
        const { state } = emptyState()
        place(state, 0, [
            [Book, RED, 2],
            [Mask, BLUE, 2]
        ])
        place(state, 1, [[Book, RED, 2]])
        expect(migrate(state, 0, 1).migrants[0]).toEqual({
            discipline: Book,
            playerId: RED,
            outcome: MigrationOutcome.Returns
        })
        expect(state.getPlayerState(RED).pieces[Book]).toBe(3)
    })
})

describe('Winning', () => {
    function finish(place3: (state: HydratedBridgesGameState) => void) {
        const { game, state } = emptyState()
        place3(state)
        state.turnManager.endTurn(0)
        new EndOfGameStateHandler().enter(
            new MachineContext({ action: undefined, gameConfig: game.config, gameState: state })
        )
        expect(state.result).toBe(
            state.winningPlayerIds.length === 1 ? GameResult.Win : GameResult.Draw
        )
        return { state, winners: state.winningPlayerIds }
    }

    it('goes to the tied player with the most students', () => {
        const { winners } = finish((state) => {
            place(state, 0, [
                [Book, RED, 1],
                [Mask, BLUE, 2]
            ])
        })
        expect(winners).toEqual([BLUE])
    })

    it('then to the tied player who would have played next', () => {
        const { state, winners } = finish((state) => {
            place(
                state,
                0,
                state.turnManager.turnOrder.map((playerId, index) => [
                    Object.values(Discipline)[index],
                    playerId,
                    index === 1 ? 1 : 2
                ])
            )
        })
        expect(winners).toEqual([state.turnManager.turnOrder[2]])
    })

    it('goes by villages occupied, and may be shared, in a game begun under the first edition', () => {
        const { winners } = finish((state) => {
            delete state.tiebreak
            place(state, 0, [
                [Book, RED, 2],
                [Mask, RED, 2],
                [Eye, BLUE, 1],
                [Claw, WHITE, 1]
            ])
            place(state, 1, [
                [Book, BLUE, 1],
                [Mask, WHITE, 1]
            ])
        })
        expect(winners.toSorted()).toEqual([BLUE, WHITE])
    })
})
