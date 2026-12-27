import { describe, expect, it } from 'vitest'
import { assert, Color, GameResult, type GameAction } from '@tabletop/common'
import { PonteRuntime } from './runtime.js'
import { PonteInfo } from './info.js'
import { FirstPlayer, firstPlayerFromConfig, pieRuleFromConfig } from './config.js'
import { MachineState } from './states.js'
import { ActionType } from './actions.js'
import {
    HydratedPonteGameState,
    PonteGameStateValidator,
    type PonteGameState
} from '../model/gameState.js'
import { BoardSize, squaresPerSide } from '../model/boardSize.js'
import { gridOf } from '../model/squares.js'
import { DARK, LIGHT, type TileColor } from '../model/tile.js'
import { bridgeSpan } from '../model/layout.js'
import { isPlaceTile, type PlaceTile } from '../actions/placeTile.js'
import { isBuildBridge, type BuildBridge } from '../actions/buildBridge.js'
import { isPass, type Pass } from '../actions/pass.js'
import type { SwapColors } from '../actions/swapColors.js'
import {
    actionBase as base,
    createGame as createTestGame,
    engine,
    execute,
    legalActions,
    MASTER_SEED,
    onBoard,
    playToEnd,
    type PonteConfig,
    type PonteGame
} from './tests/playthrough.js'

const L = 'light'
const D = 'dark'

function createGame(
    config: PonteConfig = {},
    owner?: { ownerId: string; userIds: Record<string, string> }
) {
    return createTestGame(config, [L, D], owner)
}

function start(game: PonteGame): PonteGameState {
    return engine.startGame(game, { startingPositions: { playerIds: [L, D] } }).initialState
}

function placeAction(game: PonteGame, playerId: string, square: string): PlaceTile {
    return { ...base(game, playerId), type: ActionType.PlaceTile, square }
}
function bridgeAction(game: PonteGame, playerId: string, from: string, to: string): BuildBridge {
    return { ...base(game, playerId), type: ActionType.BuildBridge, from, to }
}
function passAction(game: PonteGame, playerId: string): Pass {
    return { ...base(game, playerId), type: ActionType.Pass }
}
function swapAction(game: PonteGame, playerId: string): SwapColors {
    return { ...base(game, playerId), type: ActionType.SwapColors }
}

const place = (game: PonteGame, state: PonteGameState, playerId: string, square: string) =>
    execute(game, state, placeAction(game, playerId, square))
const bridge = (
    game: PonteGame,
    state: PonteGameState,
    playerId: string,
    from: string,
    to: string
) => execute(game, state, bridgeAction(game, playerId, from, to))
const pass = (game: PonteGame, state: PonteGameState, playerId: string) =>
    execute(game, state, passAction(game, playerId))
const swap = (game: PonteGame, state: PonteGameState, playerId: string) =>
    execute(game, state, swapAction(game, playerId))

function processed(game: PonteGame, state: PonteGameState, action: GameAction) {
    return engine.executeCanonicalAction({ game, state, action })
}

function colorOf(state: PonteGameState, playerId: string) {
    return state.players.find((player) => player.playerId === playerId)?.color
}

type Setup = {
    light?: string[]
    dark?: string[]
    bridges?: [string, string][]
    // Fill every square not named with dark tiles, leaving these squares empty. Dark can then
    // place only where light tiles surround a square, and light's checks see only its own tiles.
    fillExcept?: string[]
    // The player to move (seat one) plays dark when set, light otherwise.
    moverPlaysDark?: boolean
}

// A position with seat one to move.
function position(game: PonteGame, setup: Setup): PonteGameState {
    const state = start(game)
    if (setup.moverPlaysDark) {
        state.players = state.players.map((player) => ({
            ...player,
            color: player.playerId === L ? Color.Red : Color.White
        }))
    }
    const tiles: { square: string; color: TileColor }[] = [
        ...(setup.light ?? []).map((square) => ({ square, color: LIGHT })),
        ...(setup.dark ?? []).map((square) => ({ square, color: DARK }))
    ]
    if (setup.fillExcept) {
        const named = new Set([...setup.fillExcept, ...tiles.map((tile) => tile.square)])
        for (const square of gridOf(state.board.size).squares) {
            if (!named.has(square)) tiles.push({ square, color: DARK })
        }
    }
    state.board.tiles = tiles.map((tile, id) => ({ id, ...tile }))
    state.board.bridges = (setup.bridges ?? []).map((ends, id) => ({ id, ends }))
    return state
}

// The four squares beside a square: light tiles there leave it to dark alone.
const ring = (square: string) => {
    const grid = gridOf(BoardSize.Ten)
    const { column, row } = grid.squareOf(square)
    return [
        [column - 1, row],
        [column + 1, row],
        [column, row - 1],
        [column, row + 1]
    ].map(([c, r]) => grid.squares[c + r * 10])
}

const board = (state: PonteGameState) => new HydratedPonteGameState(state).board

describe('The boards', () => {
    it('are 10 × 10 for every new game, whatever the config asks', () => {
        expect(start(createGame()).board).toEqual({ size: BoardSize.Ten, tiles: [], bridges: [] })
        const asked = createGame({ size: BoardSize.Eight } as PonteConfig)
        expect(start(asked).board.size).toBe(BoardSize.Ten)
        expect(PonteInfo.configurator?.options.map((option) => option.id)).not.toContain('size')
    })

    it('still hold 8 or 12 squares to a side for games begun on those boards', () => {
        expect(Object.values(BoardSize).map(squaresPerSide)).toEqual([8, 10, 12])
        for (const size of Object.values(BoardSize)) {
            expect(gridOf(size).squares).toHaveLength(squaresPerSide(size) ** 2)
            const state = onBoard(start(createGame()), size)
            assert(PonteGameStateValidator.Check(state), 'A game on any board is canonical')
        }
    })

    it('name squares as BoardSpace does: column letter, then row from the near side', () => {
        const grid = gridOf(BoardSize.Ten)
        expect(grid.squares.slice(0, 3)).toEqual(['A1', 'B1', 'C1'])
        expect(grid.squares.at(-1)).toBe('J10')
        expect(grid.squareOf('C2')).toEqual({ column: 2, row: 1 })
    })

    it('finds nothing off the board', () => {
        const hydrated = board(start(createGame()))
        expect(hydrated.canPlace('J10', LIGHT)).toBe(true)
        for (const square of ['K1', 'A11', 'A0', 'a1', '', 'A1 ', 'A1.5', 'constructor']) {
            expect(hydrated.canPlace(square, LIGHT)).toBe(false)
            expect(hydrated.canBridge(square, 'A3')).toBe(false)
            expect(hydrated.bridgeEnds(square)).toEqual([])
        }
    })
})

describe('A turn', () => {
    it('is two tiles of your colour; light opens, dark follows', () => {
        const game = createGame({ pieRule: false })
        let state = start(game)
        expect(state.activePlayerIds).toEqual([L])
        expect(colorOf(state, L)).toBe(Color.White)
        expect(colorOf(state, D)).toBe(Color.Red)
        state = place(game, state, L, 'E5')
        expect(state.machineState).toBe(MachineState.PlacingSecondTile)
        expect(state.activePlayerIds).toEqual([L])
        state = place(game, state, L, 'G7')
        expect(state.machineState).toBe(MachineState.Building)
        expect(state.activePlayerIds).toEqual([D])
        state = place(game, state, D, 'E6')
        state = place(game, state, D, 'F6')
        expect(state.activePlayerIds).toEqual([L])
        expect(state.board.tiles).toEqual([
            { id: 0, square: 'E5', color: Color.White },
            { id: 1, square: 'G7', color: Color.White },
            { id: 2, square: 'E6', color: Color.Red },
            { id: 3, square: 'F6', color: Color.Red }
        ])
    })

    it('rejects a taken square and anything that is not a square', () => {
        const game = createGame()
        const state = place(game, start(game), L, 'E5')
        for (const square of [
            'E5',
            'K1',
            'A11',
            'A0',
            'e6',
            '',
            'constructor',
            '__proto__',
            'E6 '
        ]) {
            expect(() => place(game, state, L, square)).toThrow()
        }
    })

    it('only lets the first tile go where it leaves room for the second', () => {
        // C1–C3 is a light sandbank of three. B1 would make it an island, which A1 would push to
        // five and D4 would touch at a corner, so B1 cannot open a turn; A1 and D4 can.
        const game = createGame()
        const state = position(game, { light: ['C1', 'C2', 'C3'], fillExcept: ['A1', 'B1', 'D4'] })
        const hydrated = board(state)
        expect(hydrated.placements(LIGHT).toSorted()).toEqual(['A1', 'B1', 'D4'])
        expect(hydrated.firstPlacements(LIGHT).toSorted()).toEqual(['A1', 'D4'])
        expect(() => place(game, state, L, 'B1')).toThrow()
        const opened = place(game, state, L, 'D4')
        expect(board(opened).placements(LIGHT)).toEqual(['A1'])
    })
})

describe('Islands and sandbanks', () => {
    const game = createGame()
    const fits = (setup: Setup, square: string) =>
        board(position(game, setup)).canPlace(square, LIGHT)

    it('never let a group of one colour grow past four tiles', () => {
        expect(fits({ light: ['A1', 'B1', 'D1', 'E1'] }, 'C1')).toBe(false)
        expect(fits({ light: ['A1', 'B1', 'D1'] }, 'C1')).toBe(true)
    })

    it('make an island of exactly four tiles in any shape', () => {
        const state = position(game, { light: ['A4', 'B4', 'B5'] })
        const after = processed(game, place(game, state, L, 'H9'), placeAction(game, L, 'C5'))
        const action = after.processedActions[0]
        assert(isPlaceTile(action), 'A tile was placed')
        expect(action.metadata?.formsIsland).toBe(true)
        expect(action.metadata?.second).toBe(true)
        expect(action.metadata?.gained).toBe(1)
    })

    it('keep an island from touching another group of its colour, even at a corner', () => {
        const island = ['A1', 'B1', 'C1', 'D1']
        // A sandbank may not start at the island's corner, nor beside it.
        expect(fits({ light: island }, 'E2')).toBe(false)
        expect(fits({ light: island }, 'F2')).toBe(true)
        // Nor may an island be finished where it would meet another group at a corner.
        expect(fits({ light: ['A4', 'B4', 'C4', 'E5'] }, 'D4')).toBe(false)
        expect(fits({ light: ['A4', 'B4', 'C4', 'F5'] }, 'D4')).toBe(true)
    })

    it('let sandbanks meet at corners', () => {
        expect(fits({ light: ['A1', 'B1'] }, 'C2')).toBe(true)
        expect(fits({ light: ['A1', 'B1', 'C2'] }, 'D3')).toBe(true)
    })

    it('let tiles of different colours touch freely', () => {
        expect(
            fits({ light: ['A1', 'B1', 'C1'], dark: ['A2', 'B2', 'C2', 'D2', 'E1'] }, 'D1')
        ).toBe(true)
        const dark = board(position(game, { light: ['A1', 'B1', 'C1', 'D1'] }))
        expect(dark.canPlace('E2', DARK)).toBe(true)
        expect(dark.canPlace('A2', DARK)).toBe(true)
    })
})

describe('Bridges', () => {
    const game = createGame()
    const canBridge = (setup: Setup, from: string, to: string) =>
        board(position(game, setup)).canBridge(from, to)

    it('join two tiles with one square between, straight, diagonal or a knight’s move apart', () => {
        const light = ['E5', 'E7', 'G7', 'F7', 'C3', 'G4', 'C6']
        expect(canBridge({ light }, 'E5', 'E7')).toBe(true)
        expect(canBridge({ light }, 'E5', 'G7')).toBe(true)
        expect(canBridge({ light }, 'E5', 'F7')).toBe(true)
        expect(canBridge({ light }, 'E5', 'C6')).toBe(true)
        expect(canBridge({ light }, 'E5', 'G4')).toBe(true)
        expect(canBridge({ light: ['E5', 'E6'] }, 'E5', 'E6')).toBe(false)
        expect(canBridge({ light: ['E5', 'E8'] }, 'E5', 'E8')).toBe(false)
        expect(canBridge({ light: ['E5', 'H8'] }, 'E5', 'H8')).toBe(false)
    })

    it('span one or two squares, which must hold no tile of either colour', () => {
        const at = (name: string) => gridOf(BoardSize.Ten).squareOf(name)
        expect(bridgeSpan(at('E5'), at('E7'))).toEqual([at('E6')])
        expect(bridgeSpan(at('E5'), at('G7'))).toEqual([at('F6')])
        expect(bridgeSpan(at('E5'), at('F7'))).toEqual([at('E6'), at('F6')])
        expect(bridgeSpan(at('E5'), at('G4'))).toEqual([at('F5'), at('F4')])
        expect(canBridge({ light: ['E5', 'E7'], dark: ['E6'] }, 'E5', 'E7')).toBe(false)
        expect(canBridge({ light: ['E5', 'F7'], dark: ['F6'] }, 'E5', 'F7')).toBe(false)
        expect(canBridge({ light: ['E5', 'F7'], dark: ['E6'] }, 'E5', 'F7')).toBe(false)
        expect(canBridge({ light: ['E5', 'F7'], dark: ['D6', 'G6'] }, 'E5', 'F7')).toBe(true)
    })

    it('stand only on two tiles of the builder’s own colour', () => {
        const state = position(game, { light: ['E5'], dark: ['E7', 'G7', 'G5'] })
        expect(() => bridge(game, state, L, 'E5', 'E7')).toThrow()
        expect(() => bridge(game, state, L, 'G7', 'G5')).toThrow()
        const darkToMove = position(game, {
            light: ['E5', 'E7'],
            dark: ['G7', 'G5'],
            moverPlaysDark: true
        })
        expect(() => bridge(game, darkToMove, L, 'E5', 'E7')).toThrow()
        expect(bridge(game, darkToMove, L, 'G7', 'G5').board.bridges).toEqual([
            { id: 0, ends: ['G7', 'G5'] }
        ])
    })

    it('carry one bridge end per tile', () => {
        const setup = { light: ['E5', 'E7', 'G5'], bridges: [['E5', 'E7']] as [string, string][] }
        expect(canBridge(setup, 'E5', 'G5')).toBe(false)
        expect(canBridge({ light: setup.light }, 'E5', 'G5')).toBe(true)
    })

    it('never cross or touch another bridge, but may share the water under them', () => {
        const crossing = {
            light: ['C3', 'E5', 'E3', 'C5'],
            bridges: [['C3', 'E5']] as [string, string][]
        }
        expect(canBridge(crossing, 'E3', 'C5')).toBe(false)
        // Side by side knight's moves both span D4.
        const parallel = {
            light: ['C3', 'D5', 'D3', 'E5'],
            bridges: [['C3', 'D5']] as [string, string][]
        }
        expect(canBridge(parallel, 'D3', 'E5')).toBe(true)
        // A knight's move over the end of a straight bridge's span touches it.
        const touching = {
            light: ['C3', 'C5', 'B4', 'D5'],
            bridges: [['C3', 'C5']] as [string, string][]
        }
        expect(canBridge(touching, 'B4', 'D5')).toBe(false)
    })

    it('block the squares they span for tiles of either colour', () => {
        let state = position(game, { light: ['E5', 'E7', 'F7'] })
        state = bridge(game, state, L, 'E5', 'F7')
        expect(board(state).blockedSquares().toSorted()).toEqual(['E6', 'F6'])
        expect(() => place(game, state, D, 'E6')).toThrow()
        expect(board(state).canPlace('F6', LIGHT)).toBe(false)
        expect(board(state).canPlace('F6', DARK)).toBe(false)
        expect(board(state).canBridge('E7', 'E5')).toBe(false)
    })

    it('end the turn and record the points the bridge gained', () => {
        const state = position(game, { light: ['A1', 'B1', 'C1', 'D1', 'A3', 'B3', 'C3', 'D3'] })
        const result = processed(game, state, bridgeAction(game, L, 'A1', 'A3'))
        const action = result.processedActions[0]
        assert(isBuildBridge(action), 'A bridge was built')
        // Two islands apart score 1 + 1; joined they score 3.
        expect(action.metadata).toEqual({ color: LIGHT, gained: 1 })
        expect(result.updatedState.activePlayerIds).toEqual([D])
    })
})

describe('Scoring', () => {
    const game = createGame()
    const standing = (setup: Setup, playerId = L) =>
        new HydratedPonteGameState(position(game, setup)).standing(playerId)
    const islandA = ['A1', 'B1', 'C1', 'D1']
    const islandB = ['A3', 'B3', 'C3', 'D3']
    const islandC = ['F1', 'G1', 'H1', 'I1']
    const islandD = ['F3', 'G3', 'H3', 'I3']

    it('gives a lone island 1 point and sandbanks none', () => {
        expect(standing({ light: [...islandA, 'A5', 'B5'] })).toEqual({
            points: 1,
            islands: 1,
            bridges: 0
        })
        expect(standing({ light: [...islandA, ...islandB] }).points).toBe(2)
    })

    it('scores each bridged network 1, 3, 6, 10, … by its islands', () => {
        const light = [...islandA, ...islandB, ...islandC, ...islandD]
        const two: [string, string][] = [['A1', 'A3']]
        expect(standing({ light, bridges: two }).points).toBe(3 + 1 + 1)
        const three: [string, string][] = [...two, ['D1', 'F1']]
        expect(standing({ light, bridges: three }).points).toBe(6 + 1)
        expect(standing({ light, bridges: [...three, ['I1', 'I3']] })).toEqual({
            points: 10,
            islands: 4,
            bridges: 3
        })
    })

    it('links islands through sandbanks, which score nothing themselves', () => {
        const light = [...islandA, 'A5', ...['A7', 'B7', 'C7', 'D7']]
        const bridges: [string, string][] = [
            ['A1', 'A3'],
            ['A5', 'A7']
        ]
        expect(standing({ light: [...light, 'A3'], bridges }).points).toBe(1 + 1)
        const linked: [string, string][] = [
            ['B1', 'B3'],
            ['B3', 'B5']
        ]
        expect(
            standing({ light: [...islandA, 'B3', 'B5', 'B6', 'B7', 'B8'], bridges: linked }).points
        ).toBe(3)
    })

    it('decides on points, then islands, then bridges, then calls a draw', () => {
        const leaders = (setup: Setup) =>
            new HydratedPonteGameState(position(game, setup)).leaders()
        const darkIsland = ['A8', 'B8', 'C8', 'D8']
        const darkIsland2 = ['A10', 'B10', 'C10', 'D10']
        // Points: two bridged islands beat two lone ones.
        expect(
            leaders({
                light: [...islandA, ...islandB],
                dark: [...darkIsland, ...darkIsland2],
                bridges: [['A8', 'A10']]
            })
        ).toEqual([D])
        // Islands: three lone islands beat two bridged ones, both 3 points.
        expect(
            leaders({
                light: [...islandA, ...islandB, ...islandC],
                dark: [...darkIsland, ...darkIsland2],
                bridges: [['A8', 'A10']]
            })
        ).toEqual([L])
        // Bridges: an island bridged to a sandbank beats a lone island.
        expect(
            leaders({ light: [...islandA, 'A3'], dark: darkIsland, bridges: [['A1', 'A3']] })
        ).toEqual([L])
        expect(leaders({ light: islandA, dark: darkIsland })).toEqual([L, D])
    })
})

describe('Passing and the end', () => {
    const game = createGame()
    // Dark's two last places, each ringed by light tiles so only dark may fill it.
    const darkRoom = { light: [...ring('B2'), ...ring('G7')], empty: ['B2', 'G7'] }

    it('is allowed only to a player who cannot place two tiles', () => {
        expect(() => pass(game, start(game), L)).toThrow()
        // One tile fits on A1 or B1 alone, but either one stops the other.
        const state = position(game, { light: ['C1', 'D1', 'E1'], fillExcept: ['A1', 'B1'] })
        expect(board(state).placements(LIGHT).toSorted()).toEqual(['A1', 'B1'])
        expect(board(state).firstPlacements(LIGHT)).toEqual([])
        expect(legalActions(game, state).map((action) => action.type)).toEqual([ActionType.Pass])
        expect(() => place(game, state, L, 'A1')).toThrow()
    })

    it('by light leaves dark one more turn, then the game ends', () => {
        // Light could bridge B1–B3 over B2 or place one tile on E5, but passes.
        const state = position(game, {
            light: darkRoom.light,
            fillExcept: [...darkRoom.empty, 'E5']
        })
        expect(legalActions(game, state).map((action) => action.type)).toContain(
            ActionType.BuildBridge
        )
        expect(legalActions(game, state).map((action) => action.type)).not.toContain(
            ActionType.PlaceTile
        )
        let after = pass(game, state, L)
        expect(after.lightPassed).toBe(true)
        expect(after.activePlayerIds).toEqual([D])
        after = place(game, after, D, 'B2')
        expect(after.machineState).toBe(MachineState.PlacingSecondTile)
        after = place(game, after, D, 'G7')
        expect(after.machineState).toBe(MachineState.EndOfGame)
        expect(after.lightPassed).toBe(false)
        expect(after.activePlayerIds).toEqual([])
    })

    it('by dark ends the game at once', () => {
        // Dark to move, with room for one tile on B2.
        const state = position(game, {
            light: ring('B2'),
            fillExcept: ['B2'],
            moverPlaysDark: true
        })
        expect(board(state).placements(DARK)).toEqual(['B2'])
        const ended = pass(game, state, L)
        expect(ended.machineState).toBe(MachineState.EndOfGame)
        // Neither colour has an island or a bridge: a draw.
        expect(ended.result).toBe(GameResult.Draw)
        expect(ended.winningPlayerIds.toSorted()).toEqual([D, L])
        expect(PonteRuntime.scoring?.finalScores(ended)).toEqual({ [L]: 0, [D]: 0 })
    })

    it('happens at once for players with no move, and is recorded', () => {
        // Dark fills the board's last two places; neither player can then move.
        const state = position(game, {
            light: darkRoom.light,
            fillExcept: darkRoom.empty,
            moverPlaysDark: true
        })
        const opened = place(game, state, L, 'B2')
        const result = processed(game, opened, placeAction(game, L, 'G7'))
        const action = result.processedActions[0]
        assert(isPlaceTile(action), 'The second tile was placed')
        // Light (seat two) passes, then dark.
        expect(action.metadata?.passedPlayerIds).toEqual([D, L])
        expect(result.updatedState.machineState).toBe(MachineState.EndOfGame)
    })

    it('by light for want of a move leaves dark its last turn', () => {
        // After dark's tiles only E5 is empty: light could place one tile there but not two, and
        // has no bridge; dark may bridge over it, straight between its own tiles.
        const state = position(game, {
            light: darkRoom.light,
            fillExcept: [...darkRoom.empty, 'E5'],
            moverPlaysDark: true
        })
        const opened = place(game, state, L, 'B2')
        const result = processed(game, opened, placeAction(game, L, 'G7'))
        const action = result.processedActions[0]
        assert(isPlaceTile(action), 'The second tile was placed')
        expect(action.metadata?.passedPlayerIds).toEqual([D])
        const lastTurn = result.updatedState
        expect(lastTurn.lightPassed).toBe(true)
        expect(lastTurn.activePlayerIds).toEqual([L])
        const ended = bridge(game, lastTurn, L, 'D5', 'F5')
        expect(ended.machineState).toBe(MachineState.EndOfGame)
        expect(ended.result).toBe(GameResult.Win)
        // Dark's one bridge breaks the tie.
        expect(ended.winningPlayerIds).toEqual([L])
    })

    it('is recorded on a voluntary pass too', () => {
        // E5 is ringed by light on all eight sides: light may bridge over it, dark may place one
        // tile there but not two. Light passes, and dark has no move.
        const eight = ['D4', 'E4', 'F4', 'D5', 'F5', 'D6', 'E6', 'F6']
        const state = position(game, { light: eight, fillExcept: ['E5'] })
        const result = processed(game, state, passAction(game, L))
        const action = result.processedActions[0]
        assert(isPass(action), 'Light passed')
        expect(action.metadata?.passedPlayerIds).toEqual([D])
        expect(result.updatedState.machineState).toBe(MachineState.EndOfGame)
    })
})

describe('The pie rule', () => {
    it('lets the second player take light, opening and all; dark plays next', () => {
        const game = createGame({ pieRule: true })
        let state = place(game, start(game), L, 'E5')
        state = place(game, state, L, 'G7')
        expect(legalActions(game, state).some((a) => a.type === ActionType.SwapColors)).toBe(true)
        state = swap(game, state, D)
        expect(colorOf(state, D)).toBe(Color.White)
        expect(colorOf(state, L)).toBe(Color.Red)
        expect(state.board.tiles.map((tile) => tile.color)).toEqual([Color.White, Color.White])
        expect(state.activePlayerIds).toEqual([L])
        state = place(game, state, L, 'E6')
        expect(state.board.tiles[2].color).toBe(Color.Red)
    })

    it('is open only on that one turn, and not when the option is off', () => {
        const game = createGame({ pieRule: true })
        const opening = start(game)
        expect(() => swap(game, opening, L)).toThrow()
        const half = place(game, opening, L, 'E5')
        expect(() => swap(game, half, L)).toThrow()
        const answer = place(game, half, L, 'G7')
        const swapped = swap(game, answer, D)
        expect(() => swap(game, swapped, L)).toThrow()
        const darkFirst = place(game, answer, D, 'B2')
        expect(() => swap(game, darkFirst, D)).toThrow()
        const off = createGame({ pieRule: false })
        const offAnswer = place(off, place(off, start(off), L, 'E5'), L, 'G7')
        expect(() => swap(off, offAnswer, D)).toThrow()
    })
})

describe('Choosing who goes first', () => {
    const owner = { ownerId: 'u-dark', userIds: { [L]: 'u-light', [D]: 'u-dark' } }
    const firstOf = (game: PonteGame, masterSeed?: string) =>
        engine
            .startGame(game, masterSeed ? { masterSeed } : undefined)
            .initialState.players.find((player) => player.color === Color.White)?.playerId

    it('gives the opening to the creator or the opponent when asked', () => {
        expect(firstOf(createGame({ firstPlayer: FirstPlayer.Creator }, owner))).toBe(D)
        expect(firstOf(createGame({ firstPlayer: FirstPlayer.Opponent }, owner))).toBe(L)
    })

    it('draws it at random otherwise, and when the creator does not play', () => {
        const unseated = { ownerId: 'nobody', userIds: { [L]: 'u-light', [D]: 'u-dark' } }
        for (const game of [
            createGame({ firstPlayer: FirstPlayer.Random }, owner),
            createGame({ firstPlayer: FirstPlayer.Creator }, unseated),
            createGame({ firstPlayer: FirstPlayer.Opponent }, unseated)
        ]) {
            const firsts = new Set(
                Array.from({ length: 8 }, (_, seed) =>
                    firstOf(game, `${seed + 1}`.padStart(32, '0'))
                )
            )
            expect(firsts).toEqual(new Set([L, D]))
        }
    })
})

describe('Random games', () => {
    // Games begun on the 8 × 8 and 12 × 12 boards once offered must still finish.
    it('all end with a result, on every board, with and without the pie rule', () => {
        for (const size of Object.values(BoardSize)) {
            for (const pieRule of [true, false]) {
                const game = createGame({ pieRule })
                for (let seed = 0; seed < 4; seed += 1) {
                    const finished = playToEnd(game, onBoard(start(game), size), seed)
                    expect(finished.machineState).toBe(MachineState.EndOfGame)
                    expect([GameResult.Win, GameResult.Draw]).toContain(finished.result)
                    expect(finished.winningPlayerIds.length).toBe(
                        finished.result === GameResult.Win ? 1 : 2
                    )
                    expect(finished.turnManager.series.length).toBeLessThanOrEqual(3)
                    assert(PonteGameStateValidator.Check(finished), 'A finished game is canonical')
                }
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

describe('Config readers', () => {
    it('default a missing value, read a known one and throw on an unknown one', () => {
        expect(pieRuleFromConfig({})).toBe(true)
        expect(pieRuleFromConfig({ pieRule: false })).toBe(false)
        expect(() => pieRuleFromConfig({ pieRule: 'yes' })).toThrow()
        expect(firstPlayerFromConfig({})).toBe(FirstPlayer.Random)
        expect(firstPlayerFromConfig({ firstPlayer: FirstPlayer.Creator })).toBe(
            FirstPlayer.Creator
        )
        expect(() => firstPlayerFromConfig({ firstPlayer: 'Mallory' })).toThrow()
    })
})
