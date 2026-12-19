import { describe, expect, it } from 'vitest'
import { assert, Color, GameResult, type GameAction } from '@tabletop/common'
import { TakRuntime } from './runtime.js'
import { FirstPlayer, firstPlayerFromConfig, komiFromConfig, sizeFromConfig } from './config.js'
import { MachineState } from './states.js'
import { ActionType } from './actions.js'
import {
    EndedBy,
    HydratedTakGameState,
    TakGameStateValidator,
    type TakGameState
} from '../model/gameState.js'
import { moveNotation, spaceFromName, spaceName } from '../model/notation.js'
import { PlacedAs, type Stack } from '../model/board.js'
import { Direction, spacesOf, type BoardSize } from '../model/geometry.js'
import { PIECE_SETS, pieceColor, pieceIdsOf, pieceKind, PieceKind } from '../model/pieces.js'
import { isMoveStack, type MoveStack } from '../actions/moveStack.js'
import { isPlacePiece, type PlacePiece } from '../actions/placePiece.js'
import {
    actionBase as base,
    createGame as createTestGame,
    engine,
    execute,
    legalActions,
    MASTER_SEED,
    playToEnd,
    type TakConfig,
    type TakGame
} from './tests/playthrough.js'

const W = 'white'
const B = 'black'

function createGame(
    config: TakConfig = {},
    owner?: { ownerId: string; userIds: Record<string, string> }
) {
    return createTestGame(config, [W, B], owner)
}

function start(game: TakGame): TakGameState {
    return engine.startGame(game, { startingPositions: { playerIds: [W, B] } }).initialState
}

function startUnassigned(game: TakGame): TakGameState {
    return engine.startGame(game).initialState
}

function processed(game: TakGame, state: TakGameState, action: GameAction) {
    return engine.executeCanonicalAction({ game, state, action }).processedActions[0]
}

const s = spaceFromName

function placeAction(
    game: TakGame,
    playerId: string,
    name: string,
    as: PlacedAs = PlacedAs.Flat
): PlacePiece {
    return { ...base(game, playerId), type: ActionType.PlacePiece, coords: s(name), as }
}

// A move in PTN: e.g. '3C3>12'.
function moveAction(game: TakGame, playerId: string, ptn: string): MoveStack {
    const match = /^(\d?)([A-G]\d)([<>+-])(\d*)$/.exec(ptn)
    assert(match !== null, `PTN move ${ptn}`)
    const carried = match[1] === '' ? 1 : Number(match[1])
    const drops = match[4] === '' ? [carried] : match[4].split('').map(Number)
    const direction = Object.values(Direction).find((known) => known === match[3])
    assert(direction !== undefined, 'A direction')
    return {
        ...base(game, playerId),
        type: ActionType.MoveStack,
        from: s(match[2]),
        direction,
        drops
    }
}

const place = (game: TakGame, state: TakGameState, playerId: string, name: string, as?: PlacedAs) =>
    execute(game, state, placeAction(game, playerId, name, as))

const move = (game: TakGame, state: TakGameState, playerId: string, ptn: string) =>
    execute(game, state, moveAction(game, playerId, ptn))

// Stacks in TPS style, bottom to top: 1 a white stone, 2 a black one, and a final S for a wall or C
// for a capstone on top. White is to move, the opening over.
function position(game: TakGame, stacks: Record<string, string>): TakGameState {
    const state = start(game)
    const size = state.board.size
    const next = {
        [Color.White]: { stone: 0, capstone: 0 },
        [Color.Black]: { stone: 0, capstone: 0 }
    }
    const take = (color: Color.White | Color.Black, kind: PieceKind) => {
        const key = kind === PieceKind.Stone ? 'stone' : 'capstone'
        const id = pieceIdsOf(size, color, kind)[next[color][key]]
        next[color][key] += 1
        assert(id !== undefined, 'Enough pieces for the position')
        return id
    }
    state.board.stacks = Object.entries(stacks).map(([name, spec]): Stack => {
        const top = spec.at(-1)
        const digits = top === 'S' || top === 'C' ? spec.slice(0, -1) : spec
        const pieces = digits.split('').map((digit, index) => {
            const color = digit === '1' ? Color.White : Color.Black
            const capstone = top === 'C' && index === digits.length - 1
            return take(color, capstone ? PieceKind.Capstone : PieceKind.Stone)
        })
        return { coords: s(name), pieces, ...(top === 'S' ? { wall: true as const } : {}) }
    })
    return state
}

function stackAt(state: TakGameState, name: string): string {
    const hydrated = new HydratedTakGameState(state)
    const size = hydrated.board.size
    const ids = hydrated.board.stackAt(s(name))
    const digits = ids.map((id) => (pieceColor(size, id) === Color.White ? '1' : '2')).join('')
    const top = ids.at(-1)
    if (top !== undefined && pieceKind(size, top) === PieceKind.Capstone) return `${digits}C`
    return hydrated.board.isWallAt(s(name)) ? `${digits}S` : digits
}

describe('board and notation', () => {
    it.each([5, 6, 7] as const)('names a %i board A1 bottom left in PTN', (size) => {
        const spaces = spacesOf(size)
        expect(spaces).toHaveLength(size * size)
        expect(spaceName(spaces[0])).toBe('A1')
        expect(spaceName(spaces.at(-1) ?? spaces[0])).toBe(`${'ABCDEFG'[size - 1]}${size}`)
        for (const coords of spaces) expect(spaceFromName(spaceName(coords))).toEqual(coords)
    })

    it('writes stack moves in PTN', () => {
        expect(moveNotation(s('C3'), { direction: Direction.Right, drops: [1, 2] })).toBe('3C3>12')
        expect(moveNotation(s('A1'), { direction: Direction.Up, drops: [1] })).toBe('A1+')
        expect(moveNotation(s('B2'), { direction: Direction.Left, drops: [2] })).toBe('2B2<')
    })

    it('gives each size its set: 21+1, 30+1 and 40+2', () => {
        expect(PIECE_SETS[5]).toEqual({ stones: 21, capstones: 1 })
        expect(PIECE_SETS[6]).toEqual({ stones: 30, capstones: 1 })
        expect(PIECE_SETS[7]).toEqual({ stones: 40, capstones: 2 })
        for (const size of [5, 6, 7] as const) {
            const state = start(createGame({ size: String(size) }))
            expect(state.board.size).toBe(size)
            const hydrated = new HydratedTakGameState(state)
            expect(hydrated.board.reserve(Color.White)).toEqual(PIECE_SETS[size])
            expect(hydrated.board.reserve(Color.Black)).toEqual(PIECE_SETS[size])
        }
    })
})

describe('the opening', () => {
    it('has each player place one of the other’s stones, flat, first', () => {
        const game = createGame()
        let state = start(game)
        expect(state.activePlayerIds).toEqual([W])
        expect(engine.getValidActionTypesForPlayer(game, state, W)).toEqual([ActionType.PlacePiece])
        expect(() => place(game, state, W, 'A1', PlacedAs.Wall)).toThrow()
        expect(() => place(game, state, W, 'A1', PlacedAs.Capstone)).toThrow()
        state = place(game, state, W, 'A1')
        expect(stackAt(state, 'A1')).toBe('2')
        expect(state.activePlayerIds).toEqual([B])
        expect(() => move(game, state, B, 'A1+')).toThrow()
        expect(() => place(game, state, B, 'F6', PlacedAs.Wall)).toThrow()
        state = place(game, state, B, 'F6')
        expect(stackAt(state, 'F6')).toBe('1')
        state = place(game, state, W, 'C3', PlacedAs.Wall)
        expect(stackAt(state, 'C3')).toBe('1S')
        state = place(game, state, B, 'D3', PlacedAs.Capstone)
        expect(stackAt(state, 'D3')).toBe('2C')
    })

    it('records the placed piece by id', () => {
        const game = createGame()
        const state = start(game)
        const action = processed(game, state, placeAction(game, W, 'B2'))
        assert(isPlacePiece(action), 'A placement')
        expect(action.metadata?.pieceId).toBe(pieceIdsOf(6, Color.Black, PieceKind.Stone)[0])
    })
})

describe('placing', () => {
    it('places only on empty spaces and only the capstones there are', () => {
        const game = createGame({ size: '5' })
        let state = position(game, { A1: '2', E5: '1' })
        expect(() => place(game, state, W, 'A1')).toThrow()
        state = place(game, state, W, 'C3', PlacedAs.Capstone)
        state = place(game, state, B, 'B3')
        expect(() => place(game, state, W, 'C1', PlacedAs.Capstone)).toThrow()
    })

    it('gives 7×7 two capstones each', () => {
        const game = createGame({ size: '7' })
        let state = position(game, { A1: '2', G7: '1' })
        state = place(game, state, W, 'C3', PlacedAs.Capstone)
        state = place(game, state, B, 'B3')
        state = place(game, state, W, 'D4', PlacedAs.Capstone)
        state = place(game, state, B, 'B4')
        expect(() => place(game, state, W, 'E4', PlacedAs.Capstone)).toThrow()
    })
})

describe('moving stacks', () => {
    it('moves only stacks the mover controls', () => {
        const game = createGame()
        const state = position(game, { C3: '12', D3: '21' })
        expect(() => move(game, state, W, 'C3>')).toThrow()
        expect(stackAt(move(game, state, W, 'D3<'), 'C3')).toBe('121')
    })

    it('drops pieces from the bottom of the carried ones, at least one per space', () => {
        const game = createGame()
        const state = position(game, { A3: '12121', B3: '2', F6: '1' })
        const next = move(game, state, W, '4A3>121')
        expect(stackAt(next, 'A3')).toBe('1')
        expect(stackAt(next, 'B3')).toBe('22')
        expect(stackAt(next, 'C3')).toBe('12')
        expect(stackAt(next, 'D3')).toBe('1')
        expect(() => move(game, state, W, '4A3>1201')).toThrow()
        // Six carried from a stack of five.
        expect(() => move(game, state, W, '6A3>33')).toThrow()
    })

    it('carries no more than the board’s width', () => {
        const game = createGame({ size: '5' })
        const state = position(game, { A1: '2121212', E5: '1' })
        expect(() => move(game, state, B, '6A1+')).toThrow()
        expect(() => move(game, state, W, '6A1+')).toThrow()
        const tall = position(game, { A1: '1212121', E5: '2' })
        expect(() => move(game, tall, W, '6A1+')).toThrow()
        expect(stackAt(move(game, tall, W, '5A1+1112'), 'A1')).toBe('12')
    })

    it('never leaves the board', () => {
        const game = createGame()
        const state = position(game, { A1: '11', F6: '2' })
        expect(() => move(game, state, W, 'A1<')).toThrow()
        expect(() => move(game, state, W, '2A1-')).toThrow()
    })

    it('cannot cover a wall or a capstone', () => {
        const game = createGame()
        const state = position(game, { B2: '1', C2: '2S', B3: '2C', F6: '1' })
        expect(() => move(game, state, W, 'B2>')).toThrow()
        expect(() => move(game, state, W, 'B2+')).toThrow()
    })

    it('flattens a wall with a capstone moving onto it alone, of either colour', () => {
        const game = createGame()
        const state = position(game, { B2: '1C', C2: '2S', B3: '1S', F6: '2' })
        const flatOther = processed(game, state, moveAction(game, W, 'B2>'))
        assert(isMoveStack(flatOther), 'A move')
        expect(flatOther.metadata?.flattened).toBe(true)
        expect(stackAt(move(game, state, W, 'B2>'), 'C2')).toBe('21C')
        expect(stackAt(move(game, state, W, 'B2+'), 'B3')).toBe('11C')
    })

    it('flattens a wall only as the last step, with the capstone alone', () => {
        const game = createGame()
        const state = position(game, { A2: '221C', C2: '2S', F6: '2' })
        expect(stackAt(move(game, state, W, '3A2>21'), 'C2')).toBe('21C')
        expect(stackAt(move(game, state, W, '2A2>11'), 'C2')).toBe('21C')
        expect(() => move(game, state, W, '3A2>12')).toThrow()
        const capOnly = position(game, { B2: '1C', C2: '2S', F6: '2' })
        expect(stackAt(move(game, capOnly, W, 'B2>'), 'C2')).toBe('21C')
        const plain = processed(game, capOnly, moveAction(game, W, 'B2+'))
        assert(isMoveStack(plain), 'A move')
        expect(plain.metadata?.flattened).toBeUndefined()
    })

    it('stops at a wall in the way of a longer move', () => {
        const game = createGame()
        const state = position(game, { A2: '22C', C2: '1S', D2: '1', F6: '2' })
        expect(() => move(game, state, B, '3A2>111')).toThrow()
    })

    it('keeps a moved wall standing on top', () => {
        const game = createGame()
        const state = position(game, { B2: '21S', F6: '2' })
        const next = move(game, state, W, '2B2+11')
        expect(stackAt(next, 'B3')).toBe('2')
        expect(stackAt(next, 'B4')).toBe('1S')
        expect(stackAt(move(game, state, W, 'B2>'), 'C2')).toBe('1S')
        expect(stackAt(move(game, state, W, 'B2>'), 'B2')).toBe('2')
    })

    it('lists every legal move from a stack once', () => {
        const game = createGame({ size: '5' })
        const state = new HydratedTakGameState(position(game, { C3: '111', E5: '2' }))
        const moves = [...state.board.movesFrom(s('C3'))].map((m) => moveNotation(s('C3'), m))
        expect(new Set(moves).size).toBe(moves.length)
        // Up and right reach two more spaces, down and left two: 1 + 2 + 3 ways for 1, 2, 3 carried
        // in each, less the 3-carried drops that need three spaces (1+1+1).
        expect(moves).toHaveLength(4 * (1 + 2 + 3))
        for (const notation of moves) {
            expect(() =>
                move(game, position(game, { C3: '111', E5: '2' }), W, notation)
            ).not.toThrow()
        }
    })
})

describe('roads', () => {
    it('wins with a row of flat stones joining opposite sides', () => {
        const game = createGame({ size: '5' })
        let state = position(game, { A3: '1', B3: '1', C3: '1', D3: '1', A1: '2', B1: '2' })
        state = place(game, state, W, 'E3')
        expect(state.machineState).toBe(MachineState.EndOfGame)
        expect(state.endedBy).toBe(EndedBy.Road)
        expect(state.winningPlayerIds).toEqual([W])
        expect(state.result).toBe(GameResult.Win)
        expect(TakRuntime.scoring?.finalScores(state)).toEqual({ [W]: 1, [B]: 0 })
        assert(TakGameStateValidator.Check(state), 'A canonical finished state')
    })

    it('counts a capstone but not a wall, and never diagonals', () => {
        const game = createGame({ size: '5' })
        const base = { A3: '1', B3: '1', C3: '1C', D3: '1', A1: '2', B1: '2' }
        expect(place(game, position(game, base), W, 'E3').machineState).toBe(MachineState.EndOfGame)
        const walled = { ...base, D3: '1S' }
        expect(place(game, position(game, walled), W, 'E3').machineState).toBe(
            MachineState.TakingTurn
        )
        const diagonal = { A1: '1', B2: '1', C3: '1', D4: '1', A5: '2', B5: '2' }
        expect(place(game, position(game, diagonal), W, 'E5').machineState).toBe(
            MachineState.TakingTurn
        )
    })

    it('bends and joins bottom to top as well', () => {
        const game = createGame({ size: '5' })
        const state = position(game, {
            B1: '2',
            B2: '2',
            C2: '2',
            C3: '2',
            C4: '2',
            A3: '1',
            E1: '1'
        })
        const next = place(game, state, W, 'E2')
        const after = place(game, next, B, 'C5')
        expect(after.winningPlayerIds).toEqual([B])
        expect(new HydratedTakGameState(after).board.roadOf(Color.Black)).toHaveLength(6)
    })

    it('gives the mover the win when one move makes both roads', () => {
        const game = createGame({ size: '5' })
        // Row 1 is all White but A1 and row 2 all Black but A2, whose stack has White on top of
        // Black: moving the top down to A1 completes both rows.
        const state = position(game, {
            A2: '21',
            B2: '2',
            C2: '2',
            D2: '2',
            E2: '2',
            B1: '1',
            C1: '1',
            D1: '1',
            E1: '1'
        })
        const next = move(game, state, W, 'A2-')
        const hydrated = new HydratedTakGameState(next)
        expect(hydrated.board.hasRoad(Color.White)).toBe(true)
        expect(hydrated.board.hasRoad(Color.Black)).toBe(true)
        expect(next.winningPlayerIds).toEqual([W])
    })

    it('loses for a mover who makes only the other’s road', () => {
        const game = createGame({ size: '5' })
        const state = position(game, { A2: '21', B2: '2', C2: '2', D2: '2', E2: '2', E5: '1' })
        const next = move(game, state, W, 'A2-')
        expect(next.endedBy).toBe(EndedBy.Road)
        expect(next.winningPlayerIds).toEqual([B])
    })

    it('scores the board’s area plus the winner’s unplayed pieces', () => {
        const game = createGame({ size: '5' })
        let state = position(game, { A3: '1', B3: '1', C3: '1', D3: '1', A1: '2', B1: '2' })
        state = place(game, state, W, 'E3')
        expect(new HydratedTakGameState(state).takScore(W)).toBe(25 + 21 + 1 - 5)
    })
})

describe('flat wins', () => {
    function fullBoard(game: TakGame, whiteFlats: number, size: BoardSize): TakGameState {
        // Fill all but E5... with alternating walls so neither has a road, then leave one space.
        const stacks: Record<string, string> = {}
        const spaces = spacesOf(size)
        let white = 0
        spaces.slice(0, -1).forEach((coords) => {
            const name = spaceName(coords)
            if (white < whiteFlats && coords.row % 2 === 0 && coords.col < size - 1) {
                stacks[name] = '1'
                white += 1
            } else {
                stacks[name] = coords.col === size - 1 ? '2S' : '2'
            }
        })
        return position(game, stacks)
    }

    it('counts flats on top when the board fills, with komi for Black', () => {
        const game = createGame({ size: '5', komi: '0' })
        const before = fullBoard(game, 8, 5)
        const hydrated = new HydratedTakGameState(before)
        expect(hydrated.board.hasRoad(Color.White)).toBe(false)
        expect(hydrated.board.hasRoad(Color.Black)).toBe(false)
        const blackFlats = hydrated.board.flatCount(Color.Black)
        const after = place(game, before, W, 'E5', PlacedAs.Wall)
        expect(after.endedBy).toBe(EndedBy.Flats)
        expect(after.winningPlayerIds).toEqual(8 > blackFlats ? [W] : [B])
    })

    it('draws on equal flats after a whole komi, and a half komi breaks the tie', () => {
        // 5×5 in a checkerboard, so nothing connects: 12 white flats on the even squares, 12 black
        // stones on the odd ones with 2 of them walls, and E5 left for White's last move.
        const stacks: Record<string, string> = {}
        let walls = 0
        spacesOf(5)
            .slice(0, -1)
            .forEach((coords) => {
                const name = spaceName(coords)
                if ((coords.col + coords.row) % 2 === 0) {
                    stacks[name] = '1'
                } else {
                    stacks[name] = walls < 2 ? '2S' : '2'
                    walls += 1
                }
            })
        for (const [komi, winners] of [
            ['2', [W, B]],
            ['2.5', [B]],
            ['1.5', [W]]
        ] as const) {
            const game = createGame({ size: '5', komi })
            const before = position(game, stacks)
            const hydrated = new HydratedTakGameState(before)
            expect(hydrated.board.hasRoad(Color.White)).toBe(false)
            expect(hydrated.board.hasRoad(Color.Black)).toBe(false)
            const after = place(game, before, W, 'E5', PlacedAs.Wall)
            expect(new HydratedTakGameState(after).board.flatCount(Color.White)).toBe(
                hydrated.board.flatCount(Color.White)
            )
            expect(
                hydrated.board.flatCount(Color.White) - hydrated.board.flatCount(Color.Black)
            ).toBe(2)
            expect(after.winningPlayerIds).toEqual(winners)
            expect(after.result).toBe(winners.length === 2 ? GameResult.Draw : GameResult.Win)
            if (winners.length === 2) {
                expect(TakRuntime.scoring?.finalScores(after)).toEqual({ [W]: 1, [B]: 1 })
            }
        }
    })

    it('ends when a player places their last piece', () => {
        const game = createGame({ size: '5', komi: '0' })
        const state = position(game, { A1: '2', E5: '1' })
        // Put all but one of White's pieces into one tall stack under a black top.
        const hydrated = new HydratedTakGameState(state)
        const whiteIds = [
            ...pieceIdsOf(5, Color.White, PieceKind.Stone),
            ...pieceIdsOf(5, Color.White, PieceKind.Capstone)
        ]
        const blackStones = pieceIdsOf(5, Color.Black, PieceKind.Stone)
        hydrated.board.stacks = [
            { coords: s('A1'), pieces: [...whiteIds.slice(0, 20), blackStones[0]] },
            { coords: s('E5'), pieces: [blackStones[1]] }
        ]
        const before = hydrated.dehydrate()
        expect(hydrated.board.reserveCount(Color.White)).toBe(2)
        const once = place(game, before, W, 'C3')
        expect(once.machineState).toBe(MachineState.TakingTurn)
        const twice = place(game, place(game, once, B, 'D4'), W, 'C4', PlacedAs.Capstone)
        expect(twice.machineState).toBe(MachineState.EndOfGame)
        expect(twice.endedBy).toBe(EndedBy.Flats)
        // White: C3; Black: A1, E5, D4.
        expect(twice.winningPlayerIds).toEqual([B])
    })
})

describe('Tak warnings', () => {
    it('sees a road one placement or one move away', () => {
        const game = createGame({ size: '5' })
        const byPlacement = new HydratedTakGameState(
            position(game, { A3: '1', B3: '1', C3: '1', D3: '1', A1: '2' })
        )
        expect(byPlacement.threatensRoad(Color.White)).toBe(true)
        expect(byPlacement.threatensRoad(Color.Black)).toBe(false)
        const byMove = new HydratedTakGameState(
            position(game, { A3: '1', B3: '1', C3: '1', D3: '1', E3: '2', E4: '1', A1: '2' })
        )
        expect(byMove.threatensRoad(Color.White)).toBe(true)
        const blocked = new HydratedTakGameState(
            position(game, { A3: '1', B3: '1', C3: '1', D3: '1', E3: '2S', E1: '2' })
        )
        expect(blocked.threatensRoad(Color.White)).toBe(false)
    })
})

describe('setup options', () => {
    it('gives White to the game creator or the opponent when chosen', () => {
        const owner = { ownerId: 'u-black', userIds: { [W]: 'u-white', [B]: 'u-black' } }
        const creatorWhite = startUnassigned(
            createGame({ whitePlayer: FirstPlayer.Creator }, owner)
        )
        const whiteOf = (state: TakGameState) =>
            state.players.find((player) => player.color === Color.White)?.playerId
        expect(whiteOf(creatorWhite)).toBe(B)
        expect(creatorWhite.activePlayerIds).toEqual([B])
        const opponentWhite = startUnassigned(
            createGame({ whitePlayer: FirstPlayer.Opponent }, owner)
        )
        expect(whiteOf(opponentWhite)).toBe(W)
    })

    it('draws White by lot when Random, and when the creator does not play', () => {
        const whiteOf = (state: TakGameState) =>
            state.players.find((player) => player.color === Color.White)?.playerId
        const outsider = { ownerId: 'u-host', userIds: { [W]: 'u-white', [B]: 'u-black' } }
        for (const [config, owner] of [
            [{ whitePlayer: FirstPlayer.Random }, undefined],
            [{ whitePlayer: FirstPlayer.Creator }, outsider],
            [{ whitePlayer: FirstPlayer.Opponent }, outsider]
        ] as const) {
            const whites = new Set(
                [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
                    const state = startUnassigned({ ...createGame(config, owner), seed })
                    expect(state.activePlayerIds).toEqual([whiteOf(state)])
                    return whiteOf(state)
                })
            )
            expect(whites).toEqual(new Set([W, B]))
        }
    })

    it('reads a missing option as its default and rejects an unknown one', () => {
        expect(sizeFromConfig({})).toBe(6)
        expect(sizeFromConfig({ size: '7' })).toBe(7)
        expect(komiFromConfig({})).toBe(2)
        expect(komiFromConfig({ komi: '0.5' })).toBe(0.5)
        expect(komiFromConfig({ komi: '4' })).toBe(4)
        expect(firstPlayerFromConfig({})).toBe(FirstPlayer.Random)
        expect(() => sizeFromConfig({ size: '8' })).toThrow()
        expect(() => komiFromConfig({ komi: '4.5' })).toThrow()
        expect(() => firstPlayerFromConfig({ whitePlayer: 'Bogus' })).toThrow()
    })
})

describe('random playouts', () => {
    it.each(
        ['5', '6', '7'].flatMap((size) =>
            Array.from({ length: 12 }, (_, seed) => [size, seed] as const)
        )
    )('size %s seed %i plays to a result', (size, seed) => {
        const game = { ...createGame({ size }), seed: seed + 1 }
        const state = playToEnd(game, start(game), seed)
        expect(state.winningPlayerIds.length).toBeGreaterThan(0)
        assert(TakGameStateValidator.Check(state), 'A canonical finished state')
        const hydrated = new HydratedTakGameState(state)
        if (state.endedBy === EndedBy.Flats) {
            expect(hydrated.board.isFull() || hydrated.isOutOfPieces()).toBe(true)
        } else {
            const roads = state.winningPlayerIds.map((id) =>
                hydrated.board.hasRoad(hydrated.colorOf(id))
            )
            expect(roads).toEqual([true])
        }
        // Nothing reads past turns, so the series keeps only each player's latest.
        expect(state.turnManager.series.length).toBeLessThanOrEqual(2)
    })

    it('deals and plays the same game from the same seed', () => {
        const game = createGame()
        const play = () => {
            const { initialState } = engine.startGame(game, { masterSeed: MASTER_SEED })
            return playToEnd(game, initialState, 3)
        }
        const [first, second] = [play(), play()]
        expect(first.board).toEqual(second.board)
        expect(first.winningPlayerIds).toEqual(second.winningPlayerIds)
        expect(first.actionCount).toBe(second.actionCount)
    })
})

describe('submitted coordinates and moves', () => {
    it('places no piece between or beyond spaces', () => {
        const game = createGame()
        const state = start(game)
        for (const coords of [
            { col: 0.5, row: 0 },
            { col: -1, row: 0 },
            { col: 6, row: 2 },
            { col: 2, row: 1e9 }
        ]) {
            const action = { ...placeAction(game, W, 'C3'), coords }
            expect(() => execute(game, state, action)).toThrow()
        }
    })

    it('refuses malformed drops', () => {
        const game = createGame()
        const state = position(game, { C3: '111', F6: '2' })
        for (const drops of [[], [0, 1], [1.5], [-1, 2], [1, 1, 1, 1, 1, 1, 1]]) {
            const action = { ...moveAction(game, W, '3C3>111'), drops }
            expect(() => execute(game, state, action)).toThrow()
        }
        const fraction = { ...moveAction(game, W, 'C3>'), from: { col: 2.5, row: 2 } }
        expect(() => execute(game, state, fraction)).toThrow()
    })

    it('finds legal actions for every position of a playout', () => {
        const game = createGame({ size: '5' })
        let state = start(game)
        for (let step = 0; step < 30 && state.machineState !== MachineState.EndOfGame; step++) {
            const actions = legalActions(game, state)
            expect(actions.length).toBeGreaterThan(0)
            state = execute(game, state, actions[(step * 7919) % actions.length])
        }
    })
})
