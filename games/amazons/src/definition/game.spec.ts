import { describe, expect, it } from 'vitest'
import { assert, Color, GameResult } from '@tabletop/common'
import { AmazonsRuntime } from './runtime.js'
import {
    endWhenSealedFromConfig,
    Opening,
    openingFromConfig,
    Setup,
    setupFromConfig,
    WhitePlayer,
    whitePlayerFromConfig
} from './config.js'
import { MachineState } from './states.js'
import { ActionType } from './actions.js'
import {
    AmazonsGameStateValidator,
    HydratedAmazonsGameState,
    type AmazonsGameState
} from '../model/gameState.js'
import { amazonColor, HydratedAmazonsBoard } from '../model/board.js'
import { EndReason } from '../model/ending.js'
import { startingSquares } from '../model/setups.js'
import { facingAlong, parseSquare as sq, squareName, SQUARE_COUNT } from '../model/squares.js'
import { isMoveAmazon, type MoveAmazon } from '../actions/moveAmazon.js'
import { isShootArrow, type ShootArrow } from '../actions/shootArrow.js'
import type { SwapColors } from '../actions/swapColors.js'
import {
    actionBase as base,
    createGame as createTestGame,
    engine,
    execute,
    legalActions,
    MASTER_SEED,
    playToEnd,
    type AmazonsConfig,
    type AmazonsGame
} from './tests/playthrough.js'

const W = 'white'
const B = 'black'

function createGame(
    config: AmazonsConfig = {},
    owner?: { ownerId: string; userIds: Record<string, string> }
) {
    return createTestGame(config, [W, B], owner)
}

function start(game: AmazonsGame): AmazonsGameState {
    return engine.startGame(game, { startingPositions: { playerIds: [W, B] } }).initialState
}

function moveAction(game: AmazonsGame, playerId: string, amazonId: number, to: string): MoveAmazon {
    return { ...base(game, playerId), type: ActionType.MoveAmazon, amazonId, to: sq(to) }
}

function shootAction(game: AmazonsGame, playerId: string, to: string): ShootArrow {
    return { ...base(game, playerId), type: ActionType.ShootArrow, to: sq(to) }
}

function swapAction(game: AmazonsGame, playerId: string): SwapColors {
    return { ...base(game, playerId), type: ActionType.SwapColors }
}

function idAt(state: AmazonsGameState, square: string): number {
    const amazon = state.board.amazons.find((candidate) => candidate.square === sq(square))
    assert(amazon !== undefined, `An amazon stands on ${square}`)
    return amazon.id
}

// Moves the amazon on `from` to `to` and, unless `arrow` is left out, shoots it there.
function turn(
    game: AmazonsGame,
    state: AmazonsGameState,
    playerId: string,
    from: string,
    to: string,
    arrow?: string
): AmazonsGameState {
    let next = execute(game, state, moveAction(game, playerId, idAt(state, from), to))
    if (arrow !== undefined) next = execute(game, next, shootAction(game, playerId, arrow))
    return next
}

function colorOf(state: AmazonsGameState, playerId: string) {
    return state.players.find((player) => player.playerId === playerId)?.color
}

// The started game with White's amazons on `white`, Black's on `black` and arrows on `arrows`;
// White is to move.
function position(
    game: AmazonsGame,
    white: string[],
    black: string[],
    arrows: string[]
): AmazonsGameState {
    const state = start(game)
    state.board.amazons = [...white, ...black].map((square, id) => ({
        id,
        square: sq(square),
        facing: 0
    }))
    state.board.arrows = arrows.map((square, id) => ({ id, square: sq(square), facing: 0 }))
    assert(AmazonsGameStateValidator.Check(state), 'The position is canonical')
    return state
}

const row = (rank: number, except: string[] = []) =>
    'ABCDEFGHIJ'
        .split('')
        .map((letter) => `${letter}${rank}`)
        .filter((square) => !except.includes(square))

describe('The board', () => {
    it('names squares A1 to J10, A1 at the bottom left as White sees it', () => {
        expect(squareName(0)).toBe('A1')
        expect(squareName(9)).toBe('J1')
        expect(squareName(SQUARE_COUNT - 1)).toBe('J10')
        expect(sq('D10')).toBe(93)
        for (const name of ['K1', 'A0', 'A11', 'a1', '']) expect(() => sq(name)).toThrow()
    })

    it('sets out each setup as AbstractPlay does, four amazons a side', () => {
        const expected = {
            [Setup.Default]: [
                ['D1', 'G1', 'A4', 'J4'],
                ['A7', 'J7', 'D10', 'G10']
            ],
            [Setup.Cross]: [
                ['A4', 'J4', 'A7', 'J7'],
                ['D1', 'G1', 'D10', 'G10']
            ],
            [Setup.Scrambled]: [
                ['D1', 'J4', 'A7', 'G10'],
                ['G1', 'A4', 'J7', 'D10']
            ]
        }
        for (const setup of Object.values(Setup)) {
            const state = start(createGame({ setup }))
            const named = (color: Color) =>
                state.board.amazons
                    .filter((amazon) => amazonColor(amazon.id) === color)
                    .map((amazon) => squareName(amazon.square))
            expect([named(Color.White), named(Color.Black)]).toEqual(expected[setup])
            expect(startingSquares(setup, Color.White).map(squareName)).toEqual(expected[setup][0])
            expect(state.board.arrows).toEqual([])
            expect(state.activePlayerIds).toEqual([W])
            expect(colorOf(state, W)).toBe(Color.White)
        }
    })
})

describe('A turn', () => {
    it('moves an amazon like a queen, then shoots an arrow like a queen from where she lands', () => {
        const game = createGame({ opening: Opening.Unbalanced })
        let state = execute(game, start(game), moveAction(game, W, idAt(start(game), 'D1'), 'D7'))
        expect(state.machineState).toBe(MachineState.ShootingArrow)
        expect(state.activePlayerIds).toEqual([W])
        expect(state.shooterId).toBe(idAt(state, 'D7'))
        state = execute(game, state, shootAction(game, W, 'G7'))
        expect(state.board.arrows).toEqual([
            { id: 0, square: sq('G7'), facing: facingAlong(sq('D7'), sq('G7')) }
        ])
        expect(state.shooterId).toBeUndefined()
        expect(state.machineState).toBe(MachineState.MovingAmazon)
        expect(state.activePlayerIds).toEqual([B])
    })

    it('records where the amazon came from and the arrow it shot', () => {
        const game = createGame({ opening: Opening.Unbalanced })
        const id = idAt(start(game), 'D1')
        const moved = engine.executeCanonicalAction({
            game,
            state: start(game),
            action: moveAction(game, W, id, 'D7')
        })
        const move = moved.processedActions[0]
        assert(isMoveAmazon(move), 'The move is recorded')
        expect(move.metadata).toEqual({ from: sq('D1') })
        const shot = engine.executeCanonicalAction({
            game,
            state: moved.updatedState,
            action: shootAction(game, W, 'D1')
        })
        const arrow = shot.processedActions[0]
        assert(isShootArrow(arrow), 'The shot is recorded')
        expect(arrow.metadata).toEqual({
            amazonId: id,
            arrow: { id: 0, square: sq('D1'), facing: facingAlong(sq('D7'), sq('D1')) }
        })
    })

    it('turns an amazon to face the way she moves, then the way she shoots', () => {
        const game = createGame({ opening: Opening.Unbalanced })
        const facingOf = (state: AmazonsGameState, square: string) =>
            state.board.amazons.find((amazon) => amazon.square === sq(square))?.facing
        const started = start(game)
        // Into the board: D1 and G1 up the files, A4 and J4 along the rank, Black's likewise.
        expect(
            ['D1', 'G1', 'A4', 'J4', 'A7', 'J7', 'D10', 'G10'].map((square) =>
                facingOf(started, square)
            )
        ).toEqual([2, 2, 0, 4, 0, 4, 6, 6])
        const moved = execute(game, started, moveAction(game, W, idAt(started, 'D1'), 'H5'))
        expect(facingOf(moved, 'H5')).toBe(1)
        const shot = execute(game, moved, shootAction(game, W, 'B5'))
        expect(facingOf(shot, 'H5')).toBe(4)
        expect(facingOf(shot, 'G1')).toBe(2)
    })

    it('lets an amazon shoot back onto the square she left', () => {
        const game = createGame({ opening: Opening.Unbalanced })
        const state = turn(game, start(game), W, 'G1', 'G5', 'G1')
        expect(state.board.arrows[0].square).toBe(sq('G1'))
    })

    it('never passes over or onto an amazon or an arrow, and moves only in queen lines', () => {
        const game = createGame({ opening: Opening.Unbalanced })
        const opened = turn(game, start(game), W, 'D1', 'D5', 'D7')
        const id = idAt(opened, 'D10')
        for (const to of ['D7', 'D6', 'D5', 'D4', 'D3', 'E8', 'C7', 'D10']) {
            expect(() => execute(game, opened, moveAction(game, B, id, to))).toThrow()
        }
        expect(() => execute(game, opened, moveAction(game, B, id, 'D8'))).not.toThrow()
        const moved = execute(game, opened, moveAction(game, B, idAt(opened, 'A7'), 'C5'))
        for (const to of ['D5', 'E5', 'F5', 'C5', 'D7', 'B8']) {
            expect(() => execute(game, moved, shootAction(game, B, to))).toThrow()
        }
        for (const to of ['A7', 'E3', 'B6']) {
            expect(() => execute(game, moved, shootAction(game, B, to))).not.toThrow()
        }
    })

    it("refuses another player's amazon, and squares that are not squares", () => {
        const game = createGame({ opening: Opening.Unbalanced })
        const state = start(game)
        expect(() => execute(game, state, moveAction(game, W, idAt(state, 'D10'), 'D9'))).toThrow()
        const id = idAt(state, 'D1')
        for (const to of [0.5, -1, 100, 1e9, Number.NaN]) {
            const move: MoveAmazon = { ...moveAction(game, W, id, 'D2'), to }
            expect(() => execute(game, state, move)).toThrow()
        }
        const stranger: MoveAmazon = { ...moveAction(game, W, id, 'D2'), amazonId: 8 }
        expect(() => execute(game, state, stranger)).toThrow()
        const moved = execute(game, state, moveAction(game, W, id, 'D2'))
        for (const to of [12.5, -10, 100]) {
            const shot: ShootArrow = { ...shootAction(game, W, 'D3'), to }
            expect(() => execute(game, moved, shot)).toThrow()
        }
    })

    it('does not offer a move to a player whose turn it is not', () => {
        const game = createGame({ opening: Opening.Unbalanced })
        const state = start(game)
        expect(() => execute(game, state, moveAction(game, B, idAt(state, 'D10'), 'D9'))).toThrow()
    })
})

describe('No first shot', () => {
    it("ends White's opening turn after the move, and every later turn shoots", () => {
        const game = createGame({ opening: Opening.NoFirstShot })
        let state = turn(game, start(game), W, 'D1', 'D5')
        expect(state.machineState).toBe(MachineState.MovingAmazon)
        expect(state.activePlayerIds).toEqual([B])
        expect(state.shooterId).toBeUndefined()
        expect(state.board.arrows).toEqual([])
        state = turn(game, state, B, 'D10', 'D8')
        expect(state.machineState).toBe(MachineState.ShootingArrow)
        state = execute(game, state, shootAction(game, B, 'D9'))
        state = turn(game, state, W, 'D5', 'E5')
        expect(state.machineState).toBe(MachineState.ShootingArrow)
    })

    it('is not applied under the other openings', () => {
        for (const opening of [Opening.PieRule, Opening.Unbalanced]) {
            const game = createGame({ opening })
            const state = turn(game, start(game), W, 'D1', 'D5')
            expect(state.machineState).toBe(MachineState.ShootingArrow)
        }
    })
})

describe('The pie rule', () => {
    it("lets Black take over White's opening turn: colours trade and the new Black moves", () => {
        const game = createGame({ opening: Opening.PieRule })
        let state = turn(game, start(game), W, 'D1', 'D5', 'D7')
        state = execute(game, state, swapAction(game, B))
        expect(colorOf(state, B)).toBe(Color.White)
        expect(colorOf(state, W)).toBe(Color.Black)
        expect(state.activePlayerIds).toEqual([W])
        expect(state.board.arrows).toHaveLength(1)
        state = turn(game, state, W, 'D10', 'D8', 'D9')
        expect(state.activePlayerIds).toEqual([B])
        expect(() => execute(game, state, swapAction(game, B))).toThrow()
    })

    it('is offered only to Black, before Black moves, and cannot be swapped back', () => {
        const game = createGame({ opening: Opening.PieRule })
        const offersSwap = (state: AmazonsGameState) =>
            legalActions(game, state).some((action) => action.type === ActionType.SwapColors)
        const opening = start(game)
        const answer = turn(game, opening, W, 'D1', 'D5', 'D7')
        const moving = turn(game, answer, B, 'D10', 'D8')
        const swapped = execute(game, answer, swapAction(game, B))
        expect(offersSwap(opening)).toBe(false)
        expect(offersSwap(answer)).toBe(true)
        expect(offersSwap(moving)).toBe(false)
        expect(offersSwap(swapped)).toBe(false)
        expect(() => execute(game, moving, swapAction(game, B))).toThrow()
        expect(() => execute(game, swapped, swapAction(game, W))).toThrow()
        expect(() => execute(game, opening, swapAction(game, W))).toThrow()
    })

    it('is not offered under the other openings', () => {
        const unbalanced = createGame({ opening: Opening.Unbalanced })
        const state = turn(unbalanced, start(unbalanced), W, 'D1', 'D5', 'D7')
        expect(() => execute(unbalanced, state, swapAction(unbalanced, B))).toThrow()
        const shotless = createGame({ opening: Opening.NoFirstShot })
        const opened = turn(shotless, start(shotless), W, 'D1', 'D5')
        expect(() => execute(shotless, opened, swapAction(shotless, B))).toThrow()
    })
})

// Black's amazons are boxed in along the top edge but for E10, which White's arrow from G8
// closes.
function boxedBlack(game: AmazonsGame): AmazonsGameState {
    return position(
        game,
        ['D1', 'G1', 'A4', 'J4'],
        ['A10', 'B10', 'C10', 'D10'],
        ['A9', 'B9', 'C9', 'D9', 'E9', 'F10']
    )
}

describe('The end of the game', () => {
    it('comes when the player to move cannot move, and the player who just moved wins', () => {
        const game = createGame({ opening: Opening.Unbalanced })
        const state = turn(game, boxedBlack(game), W, 'G1', 'G8')
        const processed = engine.executeCanonicalAction({
            game,
            state,
            action: shootAction(game, W, 'E10')
        })
        const finished = processed.updatedState
        expect(finished.machineState).toBe(MachineState.EndOfGame)
        expect(finished.result).toBe(GameResult.Win)
        expect(finished.winningPlayerIds).toEqual([W])
        expect(finished.activePlayerIds).toEqual([])
        expect(AmazonsRuntime.scoring?.finalScores(finished)).toEqual({ [W]: 1, [B]: 0 })
        expect(new HydratedAmazonsGameState(finished).endReason()).toBe(EndReason.Blocked)
        const shot = processed.processedActions[0]
        assert(isShootArrow(shot), 'The last action is the shot')
        expect(shot.metadata?.ending).toEqual({
            reason: EndReason.Blocked,
            winnerId: W,
            white: 85,
            black: 0
        })
        assert(AmazonsGameStateValidator.Check(finished), 'The finished state is canonical')
    })

    it('does not come while the player to move has one move left', () => {
        const game = createGame({ opening: Opening.Unbalanced })
        const state = turn(game, boxedBlack(game), W, 'G1', 'G8', 'G9')
        expect(state.machineState).toBe(MachineState.MovingAmazon)
        expect(state.activePlayerIds).toEqual([B])
        expect(legalActions(game, state).map((action) => action.type)).toEqual([
            ActionType.MoveAmazon
        ])
    })

    it('can never be a draw: every random game ends with one winner', () => {
        for (const opening of Object.values(Opening)) {
            for (const endWhenSealed of [false, true]) {
                const game = createGame({ opening, endWhenSealed })
                for (let seed = 0; seed < 4; seed += 1) {
                    const finished = playToEnd(game, start(game), seed)
                    expect(finished.result).toBe(GameResult.Win)
                    expect(finished.winningPlayerIds).toHaveLength(1)
                    expect(finished.turnManager.series.length).toBeLessThanOrEqual(3)
                    const hydrated = new HydratedAmazonsGameState(finished)
                    const loser = hydrated.opponentOf(finished.winningPlayerIds[0])
                    if (!endWhenSealed) {
                        expect(hydrated.canMove(loser)).toBe(false)
                        expect(hydrated.endReason()).toBe(EndReason.Blocked)
                    }
                    assert(
                        AmazonsGameStateValidator.Check(finished),
                        'A finished game is canonical'
                    )
                }
            }
        }
    })

    it('ends every random game of every setup', () => {
        for (const setup of Object.values(Setup)) {
            const game = createGame({ setup })
            for (let seed = 0; seed < 3; seed += 1) {
                expect(playToEnd(game, start(game), seed).winningPlayerIds).toHaveLength(1)
            }
        }
    })

    it('plays the same game from the same seed', () => {
        const game = createGame()
        const outcome = () => {
            const initial = engine.startGame(game, { masterSeed: MASTER_SEED }).initialState
            const finished = playToEnd(game, initial, 3)
            return {
                board: finished.board,
                players: finished.players,
                winners: finished.winningPlayerIds,
                actions: finished.actionCount
            }
        }
        expect(outcome()).toEqual(outcome())
    })
})

// A wall of arrows along rank 6, but for J6, parts White's half from Black's; J4 steps up to J5
// and shoots J6 to seal it. `whiteArrows` and `blackArrows` take room from either side.
function nearlySealed(game: AmazonsGame, whiteArrows: string[], blackArrows: string[]) {
    return position(
        game,
        ['D1', 'G1', 'A4', 'J4'],
        ['A7', 'J7', 'D10', 'G10'],
        [...row(6, ['J6']), ...whiteArrows, ...blackArrows]
    )
}

describe('Ending when sealed off', () => {
    it('ends the game once no region holds both sides, the side with more room winning', () => {
        const game = createGame({ endWhenSealed: true })
        const processed = engine.executeCanonicalAction({
            game,
            state: turn(game, nearlySealed(game, [], []), W, 'J4', 'J5'),
            action: shootAction(game, W, 'J6')
        })
        const finished = processed.updatedState
        expect(finished.winningPlayerIds).toEqual([W])
        expect(finished.machineState).toBe(MachineState.EndOfGame)
        const shot = processed.processedActions[0]
        assert(isShootArrow(shot), 'The last action is the shot')
        expect(shot.metadata?.ending).toEqual({
            reason: EndReason.Sealed,
            winnerId: W,
            white: 46,
            black: 36
        })
        expect(new HydratedAmazonsGameState(finished).endReason()).toBe(EndReason.Sealed)
        expect(AmazonsRuntime.scoring?.finalScores(finished)).toEqual({ [W]: 1, [B]: 0 })
    })

    it('gives it to the side to move when that side has more room', () => {
        const game = createGame({ endWhenSealed: true })
        const state = nearlySealed(game, [...row(2), 'A3', 'B3'], [])
        const finished = turn(game, state, W, 'J4', 'J5', 'J6')
        expect(new HydratedAmazonsBoard(finished.board).territory()).toMatchObject({
            [Color.White]: 34,
            [Color.Black]: 36,
            sealed: true
        })
        expect(finished.winningPlayerIds).toEqual([B])
    })

    it('gives a tie to the side that just moved, as the side to move runs out first', () => {
        const game = createGame({ endWhenSealed: true })
        const state = nearlySealed(game, row(2), [])
        const finished = turn(game, state, W, 'J4', 'J5', 'J6')
        const territory = new HydratedAmazonsBoard(finished.board).territory()
        expect(territory[Color.White]).toBe(territory[Color.Black])
        expect(finished.winningPlayerIds).toEqual([W])
    })

    it('is sealed off, not a block, when the sealing turn leaves the mover no room', () => {
        // White's last free amazon steps into the corner's one empty square and shoots back
        // where she came from, walling White in with no room and Black free to move.
        const game = createGame({ endWhenSealed: true })
        const state = position(
            game,
            ['A1', 'B1', 'A2', 'C3'],
            ['A7', 'J7', 'D10', 'G10'],
            ['C1', 'C2', 'A3', 'B3']
        )
        const processed = engine.executeCanonicalAction({
            game,
            state: turn(game, state, W, 'C3', 'B2'),
            action: shootAction(game, W, 'C3')
        })
        const finished = processed.updatedState
        expect(finished.winningPlayerIds).toEqual([B])
        const shot = processed.processedActions[0]
        assert(isShootArrow(shot), 'The last action is the shot')
        expect(shot.metadata?.ending).toMatchObject({ reason: EndReason.Sealed, white: 0 })
        expect(new HydratedAmazonsGameState(finished).endReason()).toBe(EndReason.Sealed)
    })

    it('plays on when the option is off', () => {
        const game = createGame({ endWhenSealed: false })
        const state = turn(game, nearlySealed(game, [], []), W, 'J4', 'J5', 'J6')
        expect(state.machineState).toBe(MachineState.MovingAmazon)
        expect(new HydratedAmazonsBoard(state.board).territory().sealed).toBe(true)
    })
})

describe('Territory', () => {
    it('counts empty squares only one side can reach, and those both can', () => {
        const game = createGame()
        const board = new HydratedAmazonsBoard(start(game).board)
        expect(board.territory()).toEqual({
            [Color.White]: 0,
            [Color.Black]: 0,
            contested: 92,
            sealed: false
        })
        const walled = new HydratedAmazonsBoard(nearlySealed(game, [], []).board)
        expect(walled.territory()).toEqual({
            [Color.White]: 0,
            [Color.Black]: 0,
            contested: 83,
            sealed: false
        })
    })

    it("gives each amazon the room of her region, regions joined by a king's step", () => {
        const game = createGame()
        const board = new HydratedAmazonsBoard(
            position(
                game,
                ['A1', 'G1', 'A4', 'J4'],
                ['A7', 'J7', 'D10', 'G10'],
                ['A3', 'B3', 'B2', 'C2', 'C1']
            ).board
        )
        expect(board.roomOf(0)).toBe(2)
        expect(board.regionOf(sq('A1')).owner).toBe(Color.White)
        expect(board.roomOf(1)).toBe(85)
        expect(board.regionOf(sq('G1')).owner).toBeUndefined()
        expect(board.territory()).toMatchObject({ [Color.White]: 2, contested: 85 })
        // A diagonal line of arrows does not shut a corner off: A2 slips past at B3.
        const cracked = new HydratedAmazonsBoard(
            position(game, ['A1', 'G1', 'A4', 'J4'], ['A7', 'J7', 'D10', 'G10'], ['A3', 'B2', 'C1'])
                .board
        )
        expect(cracked.roomOf(0)).toBe(89)
    })

    it('counts no one for a region with no amazon', () => {
        const game = createGame()
        const board = new HydratedAmazonsBoard(
            position(
                game,
                ['D1', 'G1', 'A4', 'J4'],
                ['A7', 'J7', 'D10', 'G10'],
                ['H10', 'H9', 'I9', 'J9']
            ).board
        )
        expect(board.regionOf(sq('J10')).amazonIds).toEqual([])
        expect(board.territory()).toMatchObject({ contested: 100 - 8 - 4 - 2 })
    })
})

describe('The game state', () => {
    it('comes back the same through dehydrating and hydrating again', () => {
        for (const opening of Object.values(Opening)) {
            const game = createGame({ opening })
            const finished = playToEnd(game, start(game), 3)
            const stored: AmazonsGameState = JSON.parse(JSON.stringify(finished))
            const hydrated = new HydratedAmazonsGameState(stored)
            const again = new HydratedAmazonsGameState(hydrated.dehydrate())
            expect(again.dehydrate()).toEqual(stored)
            expect(again.board.territory()).toEqual(hydrated.board.territory())
        }
    })

    it('gives each player White or Black, and no other colour', () => {
        const state = start(createGame())
        expect(AmazonsGameStateValidator.Check(state)).toBe(true)
        const red = {
            ...state,
            players: [{ ...state.players[0], color: Color.Red }, state.players[1]]
        }
        expect(AmazonsGameStateValidator.Check(red)).toBe(false)
    })

    it('holds eight amazons with distinct ids and at most 92 arrows', () => {
        const state = start(createGame())
        expect(
            AmazonsGameStateValidator.Check({
                ...state,
                board: { ...state.board, amazons: state.board.amazons.slice(1) }
            })
        ).toBe(false)
        expect(
            AmazonsGameStateValidator.Check({
                ...state,
                board: { ...state.board, arrows: [{ id: 0, square: 10.5, facing: 0 }] }
            })
        ).toBe(false)
    })
})

describe('Choosing White', () => {
    const owner = { ownerId: 'u-black', userIds: { [W]: 'u-white', [B]: 'u-black' } }
    const whiteOf = (game: AmazonsGame, masterSeed?: string) => {
        const state = engine.startGame(game, masterSeed ? { masterSeed } : undefined).initialState
        return state.players.find((player) => player.color === Color.White)?.playerId
    }

    it('gives White to the creator or the opponent when asked', () => {
        expect(whiteOf(createGame({ whitePlayer: WhitePlayer.Creator }, owner))).toBe(B)
        expect(whiteOf(createGame({ whitePlayer: WhitePlayer.Opponent }, owner))).toBe(W)
    })

    it('draws White at random otherwise, and when the creator does not play', () => {
        const unseated = { ownerId: 'nobody', userIds: { [W]: 'u-white', [B]: 'u-black' } }
        for (const game of [
            createGame({ whitePlayer: WhitePlayer.Random }, owner),
            createGame({ whitePlayer: WhitePlayer.Creator }, unseated),
            createGame({ whitePlayer: WhitePlayer.Opponent }, unseated)
        ]) {
            const whites = new Set(
                Array.from({ length: 8 }, (_, seed) =>
                    whiteOf(game, `${seed + 1}`.padStart(32, '0'))
                )
            )
            expect(whites).toEqual(new Set([W, B]))
        }
    })
})

describe('Config readers', () => {
    it('default a missing value, read a known one and throw on an unknown one', () => {
        expect(setupFromConfig({})).toBe(Setup.Default)
        expect(setupFromConfig({ setup: Setup.Cross })).toBe(Setup.Cross)
        expect(() => setupFromConfig({ setup: 'Square' })).toThrow()
        expect(openingFromConfig({})).toBe(Opening.PieRule)
        expect(openingFromConfig({ opening: Opening.NoFirstShot })).toBe(Opening.NoFirstShot)
        expect(() => openingFromConfig({ opening: 'Swap' })).toThrow()
        expect(whitePlayerFromConfig({})).toBe(WhitePlayer.Random)
        expect(whitePlayerFromConfig({ whitePlayer: WhitePlayer.Creator })).toBe(
            WhitePlayer.Creator
        )
        expect(() => whitePlayerFromConfig({ whitePlayer: 'Mallory' })).toThrow()
        expect(endWhenSealedFromConfig({})).toBe(false)
        expect(endWhenSealedFromConfig({ endWhenSealed: true })).toBe(true)
        expect(() => endWhenSealedFromConfig({ endWhenSealed: 'yes' })).toThrow()
    })
})

describe('Progress', () => {
    it('counts arrows shot, and is final once the board is sealed', () => {
        const game = createGame()
        const progression = AmazonsRuntime.progression
        assert(progression !== undefined, 'Amazons reports its progress')
        expect(progression.progress(start(game))).toEqual({ fraction: 0, label: '0 arrows shot' })
        const sealed = turn(game, nearlySealed(game, [], []), W, 'J4', 'J5', 'J6')
        expect(progression.progress(sealed)).toMatchObject({ label: '10 arrows shot', final: true })
    })
})
