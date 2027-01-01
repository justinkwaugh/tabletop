import { describe, expect, it } from 'vitest'
import { assert, Color, GameResult } from '@tabletop/common'
import {
    FirstPlayer,
    firstPlayerFromConfig,
    layoutFromConfig,
    lineupFromConfig,
    setupFromConfig
} from './config.js'
import { MachineState } from './states.js'
import { ActionType } from './actions.js'
import {
    HydratedKingsValleyGameState,
    KingsValleyGameStateValidator,
    type KingsValleyGameState
} from '../model/gameState.js'
import { HydratedKingsValleyBoard } from '../model/board.js'
import { CellShape, geometryOf, type Cell } from '../model/layouts.js'
import { EndReason } from '../model/ending.js'
import { startingPieces } from '../model/setups.js'
import { Layout, Lineup, Setup } from '../model/variants.js'
import { isMovePiece, type MovePiece } from '../actions/movePiece.js'
import { isPushPillar, type PushPillar } from '../actions/pushPillar.js'
import {
    actionBase as base,
    createGame as createTestGame,
    engine,
    execute,
    legalActions,
    MASTER_SEED,
    playToEnd,
    type KingsValleyConfig,
    type KingsValleyGame
} from './tests/playthrough.js'

const L = 'light'
const D = 'dark'

function createGame(
    config: KingsValleyConfig = {},
    owner?: { ownerId: string; userIds: Record<string, string> }
) {
    return createTestGame(config, [L, D], owner)
}

function start(game: KingsValleyGame): KingsValleyGameState {
    return engine.startGame(game, { startingPositions: { playerIds: [L, D] } }).initialState
}

function layoutOf(game: KingsValleyGame): Layout {
    return layoutFromConfig(game.config)
}

function cellNamed(game: KingsValleyGame, name: string): Cell {
    return geometryOf(layoutOf(game)).cellNamed(name)
}

function names(layout: Layout, cells: readonly Cell[]): string[] {
    return cells.map((cell) => geometryOf(layout).name(cell))
}

function position(
    game: KingsValleyGame,
    light: string[],
    dark: string[],
    { toMove = L, moves = 2, pillars }: { toMove?: string; moves?: number; pillars?: string[] } = {}
): KingsValleyGameState {
    const state = start(game)
    const perSide = state.board.pieces.length / 2
    assert(light.length === perSide && dark.length === perSide, 'Every piece is placed')
    state.board.pieces = [...light, ...dark].map((name, id) => ({
        id,
        cell: cellNamed(game, name)
    }))
    if (pillars !== undefined) {
        state.board.pillars = pillars.map((name, id) => ({ id, cell: cellNamed(game, name) }))
    }
    state.turnManager.turnCounts = { [L]: Math.ceil(moves / 2), [D]: Math.floor(moves / 2) }
    state.turnManager.series = [{ type: 'turn', playerId: toMove, start: 0 }]
    state.activePlayerIds = [toMove]
    assert(KingsValleyGameStateValidator.Check(state), 'The position is canonical')
    return state
}

function idAt(game: KingsValleyGame, state: KingsValleyGameState, name: string): number {
    const cell = cellNamed(game, name)
    const piece = state.board.pieces.find((candidate) => candidate.cell === cell)
    assert(piece !== undefined, `A piece stands on ${name}`)
    return piece.id
}

function moveAction(
    game: KingsValleyGame,
    state: KingsValleyGameState,
    playerId: string,
    from: string,
    to: string
): MovePiece {
    return {
        ...base(game, playerId),
        type: ActionType.MovePiece,
        pieceId: idAt(game, state, from),
        to: cellNamed(game, to)
    }
}

function move(
    game: KingsValleyGame,
    state: KingsValleyGameState,
    playerId: string,
    from: string,
    to: string
) {
    return execute(game, state, moveAction(game, state, playerId, from, to))
}

function pushAction(
    game: KingsValleyGame,
    state: KingsValleyGameState,
    playerId: string,
    from: string,
    to: string
): PushPillar {
    const cell = cellNamed(game, from)
    const pillar = state.board.pillars.find((candidate) => candidate.cell === cell)
    assert(pillar !== undefined, `A pillar stands on ${from}`)
    return {
        ...base(game, playerId),
        type: ActionType.PushPillar,
        pillarId: pillar.id,
        to: cellNamed(game, to)
    }
}

function push(
    game: KingsValleyGame,
    state: KingsValleyGameState,
    playerId: string,
    from: string,
    to: string
) {
    return execute(game, state, pushAction(game, state, playerId, from, to))
}

function stops(game: KingsValleyGame, state: KingsValleyGameState, from: string): string[] {
    const board = new HydratedKingsValleyBoard(state.board)
    return names(
        board.layout,
        board.slides(idAt(game, state, from)).map((slide) => slide.to)
    ).toSorted()
}

function pushes(game: KingsValleyGame, state: KingsValleyGameState, from: string): string[] {
    const hydrated = new HydratedKingsValleyGameState(state)
    const pillar = hydrated.board.pillarAt(cellNamed(game, from))
    assert(pillar !== undefined, `A pillar stands on ${from}`)
    const [playerId] = state.activePlayerIds
    return names(layoutOf(game), hydrated.pushesFor(playerId).get(pillar.id) ?? []).toSorted()
}

function moonsOf(state: KingsValleyGameState, playerId: string) {
    return new HydratedKingsValleyGameState(state).moonsOf(playerId)
}

describe('Configuration', () => {
    it('reads each option, defaulting a missing one and refusing an unknown one', () => {
        expect(layoutFromConfig({})).toBe(Layout.Classic)
        expect(layoutFromConfig({ board: Layout.Hex })).toBe(Layout.Hex)
        expect(() => layoutFromConfig({ board: 'Round' })).toThrow()
        expect(setupFromConfig({})).toBe(Setup.Standard)
        expect(setupFromConfig({ setup: Setup.RetrieveTheKing })).toBe(Setup.RetrieveTheKing)
        expect(() => setupFromConfig({ setup: 'Shuffled' })).toThrow()
        expect(lineupFromConfig({ board: Layout.Hex })).toBe(Lineup.Row)
        expect(lineupFromConfig({ board: Layout.Hex, lineup: Lineup.Corners })).toBe(Lineup.Corners)
        expect(() => lineupFromConfig({ board: Layout.Hex, lineup: 'Circle' })).toThrow()
        // The square boards always start in a row.
        expect(lineupFromConfig({ board: Layout.Classic, lineup: Lineup.Corners })).toBe(Lineup.Row)
        expect(firstPlayerFromConfig({})).toBe(FirstPlayer.Random)
        expect(firstPlayerFromConfig({ firstPlayer: FirstPlayer.Opponent })).toBe(
            FirstPlayer.Opponent
        )
        expect(() => firstPlayerFromConfig({ firstPlayer: 'Oldest' })).toThrow()
    })
})

describe('The boards', () => {
    it('lays out the classic 5×5 board with the valley at C3', () => {
        const geometry = geometryOf(Layout.Classic)
        expect(geometry.shape).toBe(CellShape.Square)
        expect(geometry.cells).toHaveLength(25)
        expect(geometry.directions).toBe(8)
        expect(geometry.name(geometry.valley)).toBe('C3')
        expect(names(Layout.Classic, geometry.homes.white)).toEqual(['A1', 'B1', 'C1', 'D1', 'E1'])
        expect(names(Layout.Classic, geometry.homes.black)).toEqual(['A5', 'B5', 'C5', 'D5', 'E5'])
        expect(geometry.fixedPillars.size).toBe(0)
    })

    it('lays out the Labyrinth on 7×7 with pillar stones fixed on B3, F3, B5 and F5', () => {
        const geometry = geometryOf(Layout.Labyrinth)
        expect(geometry.cells).toHaveLength(49)
        expect(geometry.name(geometry.valley)).toBe('D4')
        expect(names(Layout.Labyrinth, [...geometry.fixedPillars]).toSorted()).toEqual([
            'B3',
            'B5',
            'F3',
            'F5'
        ])
        expect(geometry.homes.white).toHaveLength(7)
    })

    it('starts the Moon Labyrinth with pillar stones on B2, F2, B6 and F6 and three moons each', () => {
        const game = createGame({ board: Layout.MoonLabyrinth })
        const state = start(game)
        expect(geometryOf(Layout.MoonLabyrinth).fixedPillars.size).toBe(0)
        expect(
            names(
                Layout.MoonLabyrinth,
                state.board.pillars.map((pillar) => pillar.cell)
            )
        ).toEqual(['B2', 'F2', 'B6', 'F6'])
        expect(moonsOf(state, L)).toBe(3)
        expect(moonsOf(state, D)).toBe(3)
        expect(moonsOf(start(createGame({ board: Layout.Labyrinth })), L)).toBe(0)
    })

    it('lays out King’s Valley Hex as a rhombus of 25 hexagons, six ways from each', () => {
        const geometry = geometryOf(Layout.Hex)
        expect(geometry.shape).toBe(CellShape.Hex)
        expect(geometry.cells).toHaveLength(25)
        expect(geometry.directions).toBe(6)
        expect(geometry.name(geometry.valley)).toBe('C3')
        const around = Array.from({ length: 6 }, (_, k) =>
            geometry.neighbor(geometry.valley, k)
        ).filter((cell) => cell !== undefined)
        expect(names(Layout.Hex, around).toSorted()).toEqual(['B2', 'B3', 'C2', 'C4', 'D3', 'D4'])
        const centre = geometry.cells[geometry.valley]
        for (const cell of around) {
            const place = geometry.cells[cell]
            expect(Math.hypot(place.x - centre.x, place.y - centre.y)).toBeCloseTo(1)
        }
    })

    it('places every cell on the plan once, the valley at its centre', () => {
        for (const layout of Object.values(Layout)) {
            const geometry = geometryOf(layout)
            const places = new Set(
                geometry.cells.map(({ x, y }) => `${x.toFixed(3)},${y.toFixed(3)}`)
            )
            expect(places.size).toBe(geometry.cells.length)
            expect(geometry.cells[geometry.valley]).toEqual({ x: 0, y: 0 })
        }
    })

    it('counts the steps between cells, six ways on the hex board', () => {
        const square = geometryOf(Layout.Classic)
        expect(square.steps(square.cellNamed('C1'), square.valley)).toBe(2)
        expect(square.steps(square.cellNamed('A1'), square.valley)).toBe(2)
        const hex = geometryOf(Layout.Hex)
        expect(hex.steps(hex.cellNamed('C1'), hex.valley)).toBe(2)
        expect(hex.steps(hex.cellNamed('A1'), hex.valley)).toBe(2)
        expect(hex.steps(hex.cellNamed('E1'), hex.valley)).toBe(4)
    })

    it('names cells A1 upwards and refuses names off the board', () => {
        const geometry = geometryOf(Layout.Classic)
        expect(geometry.cellNamed('E5')).toBe(24)
        for (const name of ['F1', 'A6', 'A0', '']) {
            expect(() => geometry.cellNamed(name)).toThrow()
        }
    })
})

describe('Setting up', () => {
    it('puts each king in the middle of its first row, soldiers on the rest', () => {
        for (const layout of [Layout.Classic, Layout.Hex]) {
            const pieces = startingPieces(layout, Setup.Standard, Lineup.Row)
            expect(
                names(
                    layout,
                    pieces.map((piece) => piece.cell)
                )
            ).toEqual(['C1', 'A1', 'B1', 'D1', 'E1', 'C5', 'A5', 'B5', 'D5', 'E5'])
        }
    })

    it('lines the hex board up in its wide corners, two soldiers flanking each king', () => {
        const pieces = startingPieces(Layout.Hex, Setup.Standard, Lineup.Corners)
        expect(
            names(
                Layout.Hex,
                pieces.map((piece) => piece.cell)
            )
        ).toEqual(['A1', 'A3', 'A2', 'B1', 'C1', 'E5', 'E3', 'E4', 'D5', 'C5'])
        // The square boards have no wide corners, so they keep their rows.
        expect(startingPieces(Layout.Classic, Setup.Standard, Lineup.Corners)).toEqual(
            startingPieces(Layout.Classic, Setup.Standard, Lineup.Row)
        )
    })

    it('trades the kings to retrieve them, in either lineup', () => {
        for (const layout of Object.values(Layout)) {
            for (const lineup of Object.values(Lineup)) {
                const board = (setup: Setup) =>
                    new HydratedKingsValleyBoard({
                        layout,
                        pieces: startingPieces(layout, setup, lineup),
                        pillars: []
                    })
                const standard = board(Setup.Standard)
                const retrieve = board(Setup.RetrieveTheKing)
                expect(retrieve.kingOf(Color.White).cell).toBe(standard.kingOf(Color.Black).cell)
                expect(retrieve.kingOf(Color.Black).cell).toBe(standard.kingOf(Color.White).cell)
            }
        }
        expect(
            names(
                Layout.Hex,
                startingPieces(Layout.Hex, Setup.RetrieveTheKing, Lineup.Corners).map(
                    (piece) => piece.cell
                )
            )
        ).toEqual(['E5', 'A3', 'A2', 'B1', 'C1', 'A1', 'E3', 'E4', 'D5', 'C5'])
    })

    it('gives the light side to the first player, as configured', () => {
        const owner = { ownerId: 'u1', userIds: { [L]: 'u1', [D]: 'u2' } }
        for (const [choice, first] of [
            [FirstPlayer.Creator, L],
            [FirstPlayer.Opponent, D]
        ] as const) {
            const game = createGame({ firstPlayer: choice }, owner)
            const state = new HydratedKingsValleyGameState(engine.startGame(game).initialState)
            expect(state.activePlayerIds).toEqual([first])
            expect(state.sideOf(first)).toBe(Color.White)
        }
    })

    it('draws the first player at random', () => {
        const firsts = new Set<string>()
        for (let seed = 1; seed <= 8; seed += 1) {
            const game = { ...createGame({ firstPlayer: FirstPlayer.Random }), seed }
            firsts.add(engine.startGame(game).initialState.activePlayerIds[0])
        }
        expect(firsts).toEqual(new Set([L, D]))
    })

    it('deals and plays the same game from the same seed', () => {
        const game = createGame({ board: Layout.MoonLabyrinth })
        const play = () =>
            playToEnd(game, engine.startGame(game, { masterSeed: MASTER_SEED }).initialState, 3)
        const [first, second] = [play(), play()]
        expect(second.board).toEqual(first.board)
        expect(second.players).toEqual(first.players)
        expect(second.actionCount).toBe(first.actionCount)
        expect(second.winningPlayerIds).toEqual(first.winningPlayerIds)
    })
})

describe('Sliding', () => {
    it('slides each piece as far as it goes, never stopping short', () => {
        const game = createGame()
        const state = start(game)
        expect(stops(game, state, 'A1')).toEqual(['A4', 'D4'])
        expect(stops(game, state, 'B1')).toEqual(['A2', 'B4', 'E4'])
        expect(() => move(game, state, L, 'A1', 'A3')).toThrow()
        const next = move(game, state, L, 'A1', 'A4')
        expect(next.activePlayerIds).toEqual([D])
        expect(new HydratedKingsValleyBoard(next.board).pieceAt(cellNamed(game, 'A4'))?.id).toBe(1)
    })

    it('lets a soldier cross the valley but never stop in it', () => {
        const game = createGame()
        // A soldier on A1 slides up the diagonal across C3: with E5 empty it stops there.
        const across = position(
            game,
            ['C1', 'A1', 'B1', 'D1', 'E1'],
            ['C5', 'A5', 'B5', 'D5', 'A3']
        )
        expect(stops(game, across, 'A1')).toContain('E5')
        // With D4 taken, its slide would end on C3, so it may not go that way at all.
        const blocked = position(
            game,
            ['C1', 'A1', 'B1', 'D1', 'E1'],
            ['C5', 'A5', 'B5', 'D4', 'A3']
        )
        expect(stops(game, blocked, 'A1')).toEqual(['A2'])
        expect(() => move(game, blocked, L, 'A1', 'C3')).toThrow()
    })

    it('stops at the Labyrinth’s pillar stones', () => {
        const game = createGame({ board: Layout.Labyrinth })
        const state = start(game)
        expect(stops(game, state, 'B1')).toContain('B2')
    })

    it('slides six ways on King’s Valley Hex, along one diagonal only', () => {
        const game = createGame({ board: Layout.Hex })
        const state = start(game)
        expect(stops(game, state, 'A1')).toEqual(['A4', 'D4'])
        expect(stops(game, state, 'E1')).toEqual(['E4'])
        // The king runs up its file across the valley to C4, under the dark king.
        expect(stops(game, state, 'C1')).toEqual(['C4', 'E3'])
        // Lined up in the corners, a flanking soldier runs up its file to the far edge, or beside
        // the long line until a dark soldier stops it.
        const corners = createGame({ board: Layout.Hex, lineup: Lineup.Corners })
        expect(stops(corners, start(corners), 'B1')).toEqual(['B5', 'D3'])
        const classic = createGame()
        expect(stops(classic, start(classic), 'E1')).toEqual(['B4', 'E4'])
    })

    it('makes the first player move a soldier first; then any piece may move', () => {
        for (const board of Object.values(Layout)) {
            const game = createGame({ board })
            const state = start(game)
            const kingMoves = legalActions(game, state).filter(
                (action) => isMovePiece(action) && action.pieceId === 0
            )
            expect(kingMoves).toEqual([])
        }
        const game = createGame()
        const state = start(game)
        expect(() => move(game, state, L, 'C1', 'C4')).toThrow()
        const afterSoldier = move(game, state, L, 'A1', 'A4')
        // The second player's first move may be the king, which crosses the valley to C2.
        const darkKing = move(game, afterSoldier, D, 'C5', 'C2')
        expect(darkKing.activePlayerIds).toEqual([L])
    })

    it('refuses a move of a piece that is not the mover’s, or to a cell off the board', () => {
        const game = createGame()
        const state = start(game)
        expect(() => move(game, state, L, 'A5', 'A2')).toThrow()
        const offBoard = { ...moveAction(game, state, L, 'A1', 'A4'), to: 25 }
        expect(() => execute(game, state, offBoard)).toThrow()
        const fractional = { ...moveAction(game, state, L, 'A1', 'A4'), to: 15.5 }
        expect(() => execute(game, state, fractional)).toThrow()
        const noPiece = { ...moveAction(game, state, L, 'A1', 'A4'), pieceId: 12 }
        expect(() => execute(game, state, noPiece)).toThrow()
    })
})

describe('The Moon Labyrinth', () => {
    const game = createGame({ board: Layout.MoonLabyrinth })

    it('stops slides at the moving pillar stones', () => {
        const state = start(game)
        // B1 cannot go up its file, nor A1 up the diagonal, past the pillar on B2.
        expect(stops(game, state, 'B1')).toEqual(['A2', 'G6'])
        expect(stops(game, state, 'A1')).toEqual(['A6'])
    })

    it('spends a moon token to push a pillar a step along a row or file', () => {
        const state = start(game)
        expect(pushes(game, state, 'B2')).toEqual(['A2', 'B3', 'C2'])
        const pushed = push(game, state, L, 'B2', 'B3')
        expect(moonsOf(pushed, L)).toBe(2)
        expect(moonsOf(pushed, D)).toBe(3)
        expect(pushed.activePlayerIds).toEqual([D])
        expect(stops(game, pushed, 'B1')).toContain('B2')
        expect(() => push(game, state, L, 'B2', 'C3')).toThrow()
    })

    it('may not push a pillar straight back, or into the valley', () => {
        const pushed = push(game, start(game), L, 'B2', 'B3')
        expect(pushes(game, pushed, 'B3')).toEqual(['A3', 'B4', 'C3'])
        expect(() => push(game, pushed, D, 'B3', 'B2')).toThrow()
        // A move in between frees it to go back.
        const moved = move(game, pushed, D, 'A7', 'A2')
        expect(pushes(game, moved, 'B3')).toContain('B2')
        const nearValley = position(
            game,
            ['D1', 'A1', 'B1', 'C1', 'E1', 'F1', 'G1'],
            ['D7', 'A7', 'B7', 'C7', 'E7', 'F7', 'G7'],
            { pillars: ['D3', 'F2', 'B6', 'F6'] }
        )
        expect(pushes(game, nearValley, 'D3')).toEqual(['C3', 'D2', 'E3'])
    })

    it('offers no pushes once a player’s moons are spent', () => {
        const state = start(game)
        state.players = state.players.map((player) =>
            player.playerId === L ? { ...player, moons: 0 } : player
        )
        expect(legalActions(game, state).some(isPushPillar)).toBe(false)
        expect(() => push(game, state, L, 'B2', 'B3')).toThrow()
    })

    it('ends the game when a push traps the next king', () => {
        // The dark king in the A7 corner beside soldiers on A6 and B7; a pillar pushed from C6
        // to B6 shuts it in.
        const state = position(
            game,
            ['D1', 'A1', 'B1', 'C1', 'E1', 'F1', 'G1'],
            ['A7', 'A6', 'B7', 'C7', 'E7', 'F7', 'G7'],
            { pillars: ['C6', 'F2', 'B2', 'F6'] }
        )
        const won = push(game, state, L, 'C6', 'B6')
        expect(won.machineState).toBe(MachineState.EndOfGame)
        expect(won.winningPlayerIds).toEqual([L])
    })
})

describe('Winning', () => {
    it('wins when the king comes to rest in the valley', () => {
        const game = createGame()
        // The light king on C1 slides up to C3, stopped by the soldier on C4.
        const state = position(game, ['C1', 'A1', 'B1', 'D1', 'C4'], ['C5', 'A5', 'B5', 'D5', 'E5'])
        const won = move(game, state, L, 'C1', 'C3')
        expect(won.machineState).toBe(MachineState.EndOfGame)
        expect(won.result).toBe(GameResult.Win)
        expect(won.winningPlayerIds).toEqual([L])
        expect(won.activePlayerIds).toEqual([])
    })

    it("records the ending on the move's metadata", () => {
        const game = createGame()
        const state = position(game, ['C1', 'A1', 'B1', 'D1', 'C4'], ['C5', 'A5', 'B5', 'D5', 'E5'])
        const { processedActions } = engine.executeCanonicalAction({
            game,
            state,
            action: moveAction(game, state, L, 'C1', 'C3')
        })
        const [processed] = processedActions
        assert(isMovePiece(processed), 'The move was processed')
        expect(processed.metadata).toEqual({
            from: cellNamed(game, 'C1'),
            ending: { reason: EndReason.Valley, winnerId: L }
        })
    })

    it("wins by trapping the opponent's king", () => {
        const game = createGame()
        // The dark king in the A5 corner: A4 and B4 are taken, and the soldier on E5 slides
        // along the row to B5.
        const state = position(
            game,
            ['C1', 'A4', 'B4', 'D1', 'E5'],
            ['A5', 'E2', 'E3', 'D3', 'A2'],
            { moves: 4 }
        )
        const { processedActions, updatedState } = engine.executeCanonicalAction({
            game,
            state,
            action: moveAction(game, state, L, 'E5', 'B5')
        })
        expect(updatedState.machineState).toBe(MachineState.EndOfGame)
        expect(updatedState.winningPlayerIds).toEqual([L])
        const [processed] = processedActions
        assert(isMovePiece(processed), 'The move was processed')
        expect(processed.metadata).toEqual({
            from: cellNamed(game, 'E5'),
            ending: { reason: EndReason.Trapped, winnerId: L }
        })
    })

    it('loses with a king you trapped yourself only if it is still trapped on your turn', () => {
        const game = createGame()
        // The light king on A1 with soldiers on B1 and B2; moving the A3 soldier to A2 shuts it in.
        const setup = position(
            game,
            ['A1', 'B1', 'B2', 'A3', 'E1'],
            ['C5', 'A5', 'B5', 'D5', 'E5'],
            { moves: 4 }
        )
        const shut = move(game, setup, L, 'A3', 'A2')
        expect(shut.machineState).toBe(MachineState.Moving)
        expect(shut.activePlayerIds).toEqual([D])
        const lost = move(game, shut, D, 'E5', 'E2')
        expect(lost.machineState).toBe(MachineState.EndOfGame)
        expect(lost.winningPlayerIds).toEqual([D])
        expect(new HydratedKingsValleyGameState(lost).endingAfterMove(D)).toEqual({
            reason: EndReason.Trapped,
            winnerId: D
        })
    })

    it('ends every seeded playout on every board with a winner, keeping only the latest turns', () => {
        for (const board of Object.values(Layout)) {
            for (const setup of Object.values(Setup)) {
                for (const lineup of Object.values(Lineup)) {
                    for (let seed = 1; seed <= 10; seed += 1) {
                        const game = createGame({ board, setup, lineup })
                        const finished = playToEnd(game, start(game), seed)
                        expect(finished.winningPlayerIds).toHaveLength(1)
                        expect(KingsValleyGameStateValidator.Check(finished)).toBe(true)
                        expect(finished.turnManager.series.length).toBeLessThanOrEqual(3)
                    }
                }
            }
        }
    })
})

describe('Undo', () => {
    it('takes a move back exactly', () => {
        const game = createGame()
        const state = start(game)
        const { updatedState, processedActions } = engine.executeCanonicalAction({
            game,
            state,
            action: moveAction(game, state, L, 'A1', 'A4')
        })
        const [processed] = processedActions
        expect(engine.undoProcessedAction({ state: updatedState, action: processed })).toEqual(
            state
        )
    })

    it('takes a push back with its moon token', () => {
        const game = createGame({ board: Layout.MoonLabyrinth })
        const state = start(game)
        const { updatedState, processedActions } = engine.executeCanonicalAction({
            game,
            state,
            action: pushAction(game, state, L, 'B2', 'B3')
        })
        const [processed] = processedActions
        expect(engine.undoProcessedAction({ state: updatedState, action: processed })).toEqual(
            state
        )
    })
})
