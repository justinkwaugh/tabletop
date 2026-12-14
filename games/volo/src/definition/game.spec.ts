import { describe, expect, it } from 'vitest'
import {
    assert,
    GameResult,
    sameCoordinates,
    type AxialCoordinates,
    type GameAction
} from '@tabletop/common'
import { FirstPlayer, firstPlayerFromConfig } from './config.js'
import { MachineState } from './states.js'
import { ActionType } from './actions.js'
import { EndReason, HydratedVoloGameState, VoloGameStateValidator } from '../model/gameState.js'
import type { VoloGameState } from '../model/gameState.js'
import { POINTS, isPoint } from '../model/geometry.js'
import { BIRDS_PER_COLOR, BirdColor, birdColor, birdIdsOf } from '../model/birds.js'
import { VoloRuntime } from './runtime.js'
import { isAddBird, type AddBird } from '../actions/addBird.js'
import type { Fly } from '../actions/fly.js'
import { isKeepRegion, type KeepRegion } from '../actions/keepRegion.js'
import type { Pass } from '../actions/pass.js'
import {
    actionBase as base,
    createGame,
    engine,
    execute,
    MASTER_SEED,
    playToEnd,
    type VoloGame
} from './tests/playthrough.js'

const A = 'alice'
const B = 'bob'
const N = 0
const NE = 1
const SE = 2
const NW = 5

type Coords = [number, number]
const at = ([q, r]: Coords): AxialCoordinates => ({ q, r })

function start(game: VoloGame): VoloGameState {
    return engine.startGame(game, {
        masterSeed: MASTER_SEED,
        startingPositions: { playerIds: [A, B] }
    }).initialState
}

// The started game with only the given birds in the sky and `toMove` to act. Alice has yellow.
function position(
    game: VoloGame,
    yellow: Coords[],
    blue: Coords[],
    toMove: string = A
): VoloGameState {
    const state = structuredClone(start(game))
    const ids = (color: BirdColor, points: Coords[]) =>
        points.map((coords, index) => ({ id: birdIdsOf(color)[index], coords: at(coords) }))
    state.board.birds = [...ids(BirdColor.Yellow, yellow), ...ids(BirdColor.Blue, blue)]
    state.turnManager.series = [{ type: 'turn', playerId: toMove, start: 0 }]
    state.activePlayerIds = [toMove]
    assert(VoloGameStateValidator.Check(state), 'A test position must be canonical')
    return state
}

function addAction(game: VoloGame, playerId: string, coords: AxialCoordinates): AddBird {
    return { ...base(game, playerId), type: ActionType.AddBird, coords }
}

function flyAction(
    game: VoloGame,
    playerId: string,
    line: AxialCoordinates[],
    direction: number,
    distance: number
): Fly {
    return { ...base(game, playerId), type: ActionType.Fly, line, direction, distance }
}

function keepAction(game: VoloGame, playerId: string, coords: AxialCoordinates): KeepRegion {
    return { ...base(game, playerId), type: ActionType.KeepRegion, coords }
}

function passAction(game: VoloGame, playerId: string): Pass {
    return { ...base(game, playerId), type: ActionType.Pass }
}

function add(game: VoloGame, state: VoloGameState, playerId: string, coords: Coords) {
    return execute(game, state, addAction(game, playerId, at(coords)))
}

function fly(
    game: VoloGame,
    state: VoloGameState,
    playerId: string,
    line: Coords[],
    direction: number,
    distance: number
) {
    return execute(game, state, flyAction(game, playerId, line.map(at), direction, distance))
}

function keep(game: VoloGame, state: VoloGameState, playerId: string, coords: Coords) {
    return execute(game, state, keepAction(game, playerId, at(coords)))
}

function pass(game: VoloGame, state: VoloGameState, playerId: string) {
    return execute(game, state, passAction(game, playerId))
}

function rejects(game: VoloGame, state: VoloGameState, action: GameAction) {
    expect(() => execute(game, state, action)).toThrow()
}

const hydrate = (state: VoloGameState) => new HydratedVoloGameState(state)

function flightsOfLine(state: VoloGameState, color: BirdColor, line: Coords[]) {
    const key = (points: AxialCoordinates[]) =>
        points
            .map((coords) => `${coords.q},${coords.r}`)
            .toSorted()
            .join(' ')
    const wanted = key(line.map(at))
    return [...hydrate(state).board.flightsOf(color)].filter(
        (flight) => key(flight.line) === wanted
    )
}

// Positions read off the figures of the rules (spielstein.com, version of 31 August 2010).
const FIGURE_SINGLE = {
    yellow: [
        [-6, 2],
        [-3, 1],
        [-3, 2],
        [-3, 5],
        [-2, -2],
        [0, -5],
        [2, -5],
        [4, -2]
    ] satisfies Coords[],
    blue: [
        [-5, 0],
        [-4, 0],
        [-2, 5],
        [-1, 4],
        [0, 3],
        [1, -1]
    ] satisfies Coords[]
}

const FIGURE_LINE = {
    yellow: [
        [-3, 5],
        [-1, -2],
        [3, -5],
        [3, -2],
        [4, -3],
        [5, -4],
        [5, 0]
    ] satisfies Coords[],
    blue: [
        [-5, 1],
        [-4, 1],
        [-3, 1],
        [-2, -3],
        [0, 5],
        [3, 0],
        [5, -5]
    ] satisfies Coords[]
}

const FIGURE_REARRANGE = {
    yellow: [
        [-6, 3],
        [-1, -2],
        [0, -2],
        [1, -3],
        [2, -3],
        [4, -6],
        [4, -2]
    ] satisfies Coords[],
    blue: [
        [-6, 1],
        [-1, 1],
        [0, 5],
        [5, -5],
        [5, -4]
    ] satisfies Coords[]
}

const FIGURE_REGIONS = {
    yellow: [
        [-5, 0],
        [-5, 5],
        [-5, 6],
        [-4, 0],
        [-4, 4],
        [-3, 0],
        [-3, 1],
        [-2, -3],
        [-2, -2],
        [-2, -1],
        [-2, 1],
        [-1, -4],
        [-1, -1],
        [-1, 0],
        [0, -5],
        [0, -2],
        [3, -4],
        [3, -3],
        [4, -5],
        [5, -6]
    ] satisfies Coords[],
    blue: [
        [-4, -2],
        [-4, -1],
        [-4, 5],
        [-3, -1],
        [-3, 4],
        [-2, -4],
        [-2, 0],
        [-2, 2],
        [-2, 5],
        [-1, 3],
        [-1, 4],
        [0, 2],
        [1, -5],
        [1, -3],
        [1, 0],
        [1, 1],
        [2, -3],
        [2, -2],
        [3, -2],
        [4, -3],
        [5, -3]
    ] satisfies Coords[]
}

const FIGURE_DRAW = {
    yellow: [
        [-6, 4],
        [-5, 4],
        [-4, 3],
        [-3, 2],
        [-2, 2],
        [-2, 3],
        [-2, 4],
        [-1, -2],
        [-1, 4],
        [0, -2],
        [0, -1],
        [0, 1],
        [0, 3],
        [1, 0],
        [1, 1],
        [1, 2],
        [2, 0],
        [3, 0],
        [4, -1],
        [5, -2],
        [6, -3]
    ] satisfies Coords[],
    blue: [
        [-6, 3],
        [-5, 3],
        [-4, 2],
        [-3, 1],
        [-2, -2],
        [-2, -1],
        [-2, 0],
        [-2, 1],
        [-1, -3],
        [-1, -1],
        [-1, 3],
        [0, -3],
        [0, 2],
        [1, -3],
        [1, -2],
        [1, -1],
        [2, -1],
        [3, -1],
        [4, -2],
        [5, -3],
        [6, -4]
    ] satisfies Coords[]
}

const FIGURE_WIN_BLUE: Coords[] = [
    [-4, 2],
    [-4, 3],
    [-3, 1],
    [-3, 3],
    [-2, -2],
    [-2, -1],
    [-2, 0],
    [-2, 3],
    [-1, -3],
    [-1, 0],
    [-1, 3],
    [0, -5],
    [0, -4],
    [0, 2],
    [1, -4],
    [1, -3],
    [1, 2],
    [2, -5]
]

// A blue bird walled in at the top by yellow, with the gap at (-1,-5) for a yellow flight from
// (-3,-3) to close.
const POCKET_WALL: Coords[] = [
    [1, -6],
    [1, -5],
    [0, -4],
    [-1, -4]
]

describe('the sky', () => {
    it('has 120 points: a hexagon of seven a side without its corners and centre', () => {
        expect(POINTS).toHaveLength(120)
        expect(isPoint({ q: 0, r: 0 })).toBe(false)
        expect(isPoint({ q: 0, r: -6 })).toBe(false)
        expect(isPoint({ q: -6, r: 6 })).toBe(false)
        expect(isPoint({ q: 1, r: -6 })).toBe(true)
    })

    it('has no points at fractional or far-off coordinates', () => {
        expect(isPoint({ q: 0.5, r: -1 })).toBe(false)
        expect(isPoint({ q: 1e9, r: 0 })).toBe(false)
    })

    it('starts with three birds each inside the missing corners, yellow at the top, and yellow first', () => {
        const state = hydrate(start(createGame()))
        const ofColor = (color: BirdColor) =>
            state.board.birds
                .filter((bird) => birdColor(bird.id) === color)
                .map((bird) => [bird.coords.q, bird.coords.r])
        expect(ofColor(BirdColor.Yellow)).toEqual([
            [0, -5],
            [5, 0],
            [-5, 5]
        ])
        expect(ofColor(BirdColor.Blue)).toEqual([
            [5, -5],
            [0, 5],
            [-5, 0]
        ])
        expect(state.activePlayerIds).toEqual([A])
        expect(state.birdsOf(A)).toBe(BirdColor.Yellow)
        expect(state.supplyOf(A)).toBe(BIRDS_PER_COLOR - 3)
    })
})

describe('adding a bird', () => {
    it('adds the next bird from the supply anywhere not next to a friendly bird', () => {
        const game = createGame()
        const state = add(game, start(game), A, [0, -3])
        const hydrated = hydrate(state)
        expect(hydrated.board.birdAt(at([0, -3]))).toBe(3)
        expect(hydrated.supplyOf(A)).toBe(BIRDS_PER_COLOR - 4)
        expect(state.activePlayerIds).toEqual([B])
    })

    it('may go next to an opponent bird but never next to a friendly one', () => {
        const game = createGame()
        const state = start(game)
        expect(() => add(game, state, A, [4, -4])).not.toThrow()
        rejects(game, state, addAction(game, A, at([0, -4])))
    })

    it('rejects an occupied point, a fractional point and a point off the sky', () => {
        const game = createGame()
        const state = start(game)
        for (const coords of [at([0, 5]), { q: 0.5, r: -2.5 }, at([0, -6]), at([0, 0])]) {
            rejects(game, state, addAction(game, A, coords))
        }
    })

    it('never goes into a region the opponent controls', () => {
        const game = createGame()
        // Blue walls off the point (0,-5) at the top; yellow has no open path to it.
        const state = position(game, [[0, 5]], [...POCKET_WALL, [-1, -5]], A)
        const placements = hydrate(state).placementsFor(A)
        expect(placements).not.toContainEqual(at([0, -5]))
        rejects(game, state, addAction(game, A, at([0, -5])))
    })

    it('stops when the supply is empty', () => {
        const game = createGame()
        const free = POINTS.filter((coords) => coords.q >= 0).slice(0, BIRDS_PER_COLOR)
        const state = position(
            game,
            free.map((coords): Coords => [coords.q, coords.r]),
            [[-5, 0]],
            A
        )
        expect(hydrate(state).supplyOf(A)).toBe(0)
        expect(hydrate(state).placementsFor(A)).toEqual([])
    })
})

describe('flying', () => {
    it('gives the figure’s single bird its 8 flights, passing friendly birds on the way', () => {
        const state = position(createGame(), FIGURE_SINGLE.yellow, FIGURE_SINGLE.blue)
        expect(flightsOfLine(state, BirdColor.Yellow, [[-2, -2]])).toHaveLength(8)
    })

    it('gives the figure’s line of three its 5 flights, side by side or in file', () => {
        const state = position(createGame(), FIGURE_LINE.yellow, FIGURE_LINE.blue)
        const line: Coords[] = [
            [3, -2],
            [4, -3],
            [5, -4]
        ]
        const flights = flightsOfLine(state, BirdColor.Yellow, line)
        expect(flights).toHaveLength(5)
        // 2 or 3 points to the upper left, side by side.
        expect(
            flights
                .filter((flight) => flight.direction === 5)
                .map((flight) => flight.distance)
                .toSorted()
        ).toEqual([2, 3])
    })

    it('lets the figure’s flock of four rearrange in its one legal flight', () => {
        const state = position(createGame(), FIGURE_REARRANGE.yellow, FIGURE_REARRANGE.blue)
        const flock = ['-1,-2', '0,-2', '1,-3', '2,-3']
        const flights = [...hydrate(state).board.flightsOf(BirdColor.Yellow)].filter((flight) =>
            flight.line.every((coords) => flock.includes(`${coords.q},${coords.r}`))
        )
        expect(flights).toHaveLength(1)
        expect(flights[0]).toMatchObject({ direction: SE, distance: 3 })
    })

    it('flies only over vacant points: birds of either colour and the centre block it', () => {
        const game = createGame()
        // Yellow at (0,3) could join (0,-3) flying north, but the hole at the centre is in the way.
        const state = position(
            game,
            [
                [0, 3],
                [0, -3],
                [3, -3]
            ],
            [[-4, 4]]
        )
        expect(flightsOfLine(state, BirdColor.Yellow, [[0, 3]])).toEqual([])
        rejects(game, state, flyAction(game, A, [at([0, 3])], N, 4))
    })

    it('must stop next to another flock, never alone', () => {
        const game = createGame()
        const state = position(
            game,
            [
                [0, -5],
                [0, 3]
            ],
            [[-5, 0]]
        )
        expect(() => fly(game, state, A, [[0, -5]], NE, 1)).toThrow()
    })

    it('never splits a flock, even when the flying birds join another', () => {
        const game = createGame()
        // A flock of three in a column; its end bird could reach (3,-3) but would leave the others.
        const state = position(
            game,
            [
                [0, -3],
                [0, -2],
                [0, -1],
                [3, -2]
            ],
            [[-5, 0]]
        )
        expect(() => fly(game, state, A, [[0, -3]], SE, 3)).toThrow()
        // The whole column may fly side by side to join it.
        expect(() =>
            fly(
                game,
                state,
                A,
                [
                    [0, -3],
                    [0, -2],
                    [0, -1]
                ],
                SE,
                2
            )
        ).not.toThrow()
    })

    it('records the way each flown bird flew, and no heading for a bird that has not flown', () => {
        const game = createGame()
        const state = position(
            game,
            [
                [0, -3],
                [0, -2],
                [0, -1],
                [3, -2]
            ],
            [[-5, 0]]
        )
        const line: Coords[] = [
            [0, -3],
            [0, -2],
            [0, -1]
        ]
        const before = hydrate(state).board
        const flown = new Set(line.map(([q, r]) => before.birdAt({ q, r })))
        const after = fly(game, state, A, line, SE, 2)
        expect(after.board.birds).toHaveLength(5)
        for (const bird of after.board.birds) {
            expect(bird.heading).toBe(flown.has(bird.id) ? SE : undefined)
        }
    })

    it('rejects a line that is not the player’s or not straight', () => {
        const game = createGame()
        const state = position(
            game,
            [
                [0, -3],
                [1, -3],
                [3, -2]
            ],
            [[-5, 0]]
        )
        expect(() => fly(game, state, A, [[-5, 0]], SE, 1)).toThrow()
        expect(() =>
            fly(
                game,
                state,
                A,
                [
                    [0, -3],
                    [3, -2]
                ],
                SE,
                1
            )
        ).toThrow()
    })
})

describe('regions', () => {
    it('finds the three blue regions of the rules’ figure', () => {
        const state = position(createGame(), FIGURE_REGIONS.yellow, FIGURE_REGIONS.blue)
        const regions = hydrate(state).board.regionsOf(BirdColor.Blue)
        expect(regions.map((region) => region.length).toSorted((a, b) => a - b)).toEqual([1, 4, 16])
    })

    it('has the mover keep one region and clears the opponent’s birds from the others', () => {
        const game = createGame()
        let state = position(
            game,
            [...POCKET_WALL, [-3, -3], [5, 0]],
            [
                [0, -5],
                [0, 5],
                [-5, 0]
            ]
        )
        state = fly(game, state, A, [[-3, -3]], NE, 2)
        expect(state.machineState).toBe(MachineState.ClearingRegions)
        expect(state.activePlayerIds).toEqual([A])
        rejects(game, state, keepAction(game, A, at([5, 0])))
        state = keep(game, state, A, [0, 5])
        const hydrated = hydrate(state)
        expect(hydrated.board.birdAt(at([0, -5]))).toBeUndefined()
        expect(hydrated.supplyOf(B)).toBe(BIRDS_PER_COLOR - 2)
        expect(state.machineState).toBe(MachineState.TakingTurn)
        expect(state.activePlayerIds).toEqual([B])
    })

    it('records the cleared birds with where they stood', () => {
        const game = createGame()
        let state = position(
            game,
            [...POCKET_WALL, [-3, -3], [5, 0]],
            [
                [0, -5],
                [0, 5],
                [-5, 0]
            ]
        )
        state = fly(game, state, A, [[-3, -3]], NE, 2)
        const result = engine.executeCanonicalAction({
            game,
            state,
            action: keepAction(game, A, at([0, 5]))
        })
        const [kept] = result.processedActions
        assert(isKeepRegion(kept), 'The action processed is the kept region')
        expect(kept.metadata).toEqual({
            removed: [{ id: birdIdsOf(BirdColor.Blue)[0], coords: at([0, -5]) }]
        })
    })

    it('records the way a cleared bird faced, once it has flown', () => {
        const game = createGame()
        let state = position(
            game,
            [...POCKET_WALL, [-3, -3], [5, 0]],
            [
                [0, -5],
                [0, 5],
                [-5, 0]
            ]
        )
        state = fly(game, state, A, [[-3, -3]], NE, 2)
        const cleared = state.board.birds.find((bird) => sameCoordinates(bird.coords, at([0, -5])))
        assert(cleared, 'A blue bird stands where it is cleared from')
        cleared.heading = 4
        const result = engine.executeCanonicalAction({
            game,
            state,
            action: keepAction(game, A, at([0, 5]))
        })
        const [kept] = result.processedActions
        assert(isKeepRegion(kept), 'The action processed is the kept region')
        expect(kept.metadata?.removed).toEqual([
            { id: birdIdsOf(BirdColor.Blue)[0], coords: at([0, -5]), heading: 4 }
        ])
    })

    it('makes the opponent the winner when the kept region leaves them one flock', () => {
        const game = createGame()
        let state = position(
            game,
            [...POCKET_WALL, [-3, -3], [5, 0]],
            [
                [0, -5],
                [0, 5],
                [-5, 0]
            ]
        )
        state = fly(game, state, A, [[-3, -3]], NE, 2)
        state = keep(game, state, A, [0, -5])
        expect(state.machineState).toBe(MachineState.EndOfGame)
        expect(state.winningPlayerIds).toEqual([B])
        expect(state.endReason).toBe(EndReason.OpponentFlock)
        expect(VoloRuntime.scoring?.finalScores(state)).toEqual({ [A]: 0, [B]: 1 })
    })
})

describe('winning', () => {
    it('wins when all the mover’s birds form one flock', () => {
        const game = createGame()
        let state = position(
            game,
            [
                [0, -3],
                [0, -2],
                [3, -3]
            ],
            [[-5, 0]]
        )
        state = fly(game, state, A, [[3, -3]], NW, 2)
        expect(state.machineState).toBe(MachineState.EndOfGame)
        expect(state.result).toBe(GameResult.Win)
        expect(state.winningPlayerIds).toEqual([A])
        expect(state.endReason).toBe(EndReason.Flock)
        expect(VoloRuntime.scoring?.finalScores(state)).toEqual({ [A]: 1, [B]: 0 })
    })

    it('wins at once, clearing nothing, when the winning flight also splits the opponent', () => {
        const game = createGame()
        let state = position(
            game,
            [...POCKET_WALL, [-3, -3]],
            [
                [0, -5],
                [0, 5],
                [-5, 0]
            ]
        )
        state = fly(game, state, A, [[-3, -3]], NE, 2)
        expect(state.machineState).toBe(MachineState.EndOfGame)
        expect(state.winningPlayerIds).toEqual([A])
        expect(hydrate(state).board.birdAt(at([0, -5]))).toBeDefined()
    })

    it('counts the rules’ final figure as a single blue flock', () => {
        const state = position(createGame(), [[5, 0]], FIGURE_WIN_BLUE)
        expect(hydrate(state).hasOneFlock(B)).toBe(true)
    })
})

describe('passing', () => {
    it('lets both players pass in the rules’ draw figure, and two passes draw the game', () => {
        const game = createGame()
        let state = position(game, FIGURE_DRAW.yellow, FIGURE_DRAW.blue)
        const hydrated = hydrate(state)
        expect(hydrated.hasFlight(A)).toBe(false)
        expect(hydrated.hasFlight(B)).toBe(false)
        expect(hydrated.canPass(A)).toBe(true)
        expect(hydrated.canPass(B)).toBe(true)
        state = pass(game, state, A)
        expect(state.activePlayerIds).toEqual([B])
        state = pass(game, state, B)
        expect(state.machineState).toBe(MachineState.EndOfGame)
        expect(state.result).toBe(GameResult.Draw)
        expect(state.endReason).toBe(EndReason.Passes)
        expect(VoloRuntime.scoring?.finalScores(state)).toEqual({ [A]: 1, [B]: 1 })
    })

    it('allows no pass while a flight or a placement outside your own regions is open', () => {
        const game = createGame()
        const state = start(game)
        expect(hydrate(state).canPass(A)).toBe(false)
        rejects(game, state, passAction(game, A))
    })

    it('skips a player who cannot act and records the pass on the action before it', () => {
        const game = createGame()
        // Blue's two birds are shut in a bent corridor (0,-3) (1,-3) (1,-2) (2,-2): every vacant
        // point is next to one of them and no straight flight joins them.
        const corridor: Coords[] = [
            [0, -3],
            [1, -3],
            [1, -2],
            [2, -2]
        ]
        const inCorridor = (coords: AxialCoordinates) =>
            corridor.some(([q, r]) => q === coords.q && r === coords.r)
        const wall = POINTS.filter(
            (coords) =>
                !inCorridor(coords) &&
                corridor.some(
                    ([q, r]) =>
                        Math.max(
                            Math.abs(coords.q - q),
                            Math.abs(coords.r - r),
                            Math.abs(coords.q + coords.r - q - r)
                        ) === 1
                )
        ).map((coords): Coords => [coords.q, coords.r])
        const state = position(game, wall, [corridor[0], corridor[3]])
        expect(hydrate(state).canAct(B)).toBe(false)
        const result = engine.executeCanonicalAction({
            game,
            state,
            action: addAction(game, A, at([0, 5]))
        })
        const [added] = result.processedActions
        assert(isAddBird(added), 'The action processed is the added bird')
        expect(added.metadata).toMatchObject({ passedPlayerId: B })
        expect(result.updatedState.activePlayerIds).toEqual([A])
        expect(result.updatedState.passedLastTurn).toBe(true)
    })

    it('records no pass when the opponent can act', () => {
        const game = createGame()
        const result = engine.executeCanonicalAction({
            game,
            state: start(game),
            action: addAction(game, A, at([0, -3]))
        })
        const [added] = result.processedActions
        assert(isAddBird(added), 'The action processed is the added bird')
        expect(added.metadata).toEqual({ birdId: 3 })
    })
})

describe('choice of first player', () => {
    const owner = 'owner-user'
    const userIds = { [A]: owner, [B]: 'other-user' }

    it('gives the yellow birds and first move to the creator or the opponent when chosen', () => {
        for (const [choice, first] of [
            [FirstPlayer.Creator, A],
            [FirstPlayer.Opponent, B]
        ] as const) {
            const game = createGame([A, B], { firstPlayer: choice, ownerId: owner, userIds })
            const { initialState } = engine.startGame(game, { masterSeed: MASTER_SEED })
            expect(initialState.activePlayerIds).toEqual([first])
            expect(hydrate(initialState).birdsOf(first)).toBe(BirdColor.Yellow)
        }
    })

    it('draws the first player by lot when Random, and when the creator does not play', () => {
        const firsts = (options: Parameters<typeof createGame>[1]) =>
            new Set(
                [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
                    const game = createGame([A, B], options)
                    const { initialState } = engine.startGame(game, {
                        masterSeed: `${seed}`.repeat(32).slice(0, 32)
                    })
                    return initialState.activePlayerIds[0]
                })
            )
        expect(firsts({ firstPlayer: FirstPlayer.Random, ownerId: owner, userIds })).toEqual(
            new Set([A, B])
        )
        expect(firsts({ firstPlayer: FirstPlayer.Creator, ownerId: 'nobody', userIds })).toEqual(
            new Set([A, B])
        )
    })
})

describe('configuration', () => {
    it('reads a missing first player as Random and rejects an unknown one', () => {
        expect(firstPlayerFromConfig({})).toBe(FirstPlayer.Random)
        expect(firstPlayerFromConfig({ firstPlayer: FirstPlayer.Opponent })).toBe(
            FirstPlayer.Opponent
        )
        expect(() => firstPlayerFromConfig({ firstPlayer: 'Nobody' })).toThrow()
    })
})

describe('random playouts', () => {
    it.each(Array.from({ length: 12 }, (_, index) => index))(
        'game %i ends with a result in a canonical state',
        (seed) => {
            const game = createGame()
            const finished = playToEnd(game, start(game), seed)
            assert(VoloGameStateValidator.Check(finished), 'The finished state must be canonical')
            expect(finished.machineState).toBe(MachineState.EndOfGame)
            expect(finished.winningPlayerIds.length).toBeGreaterThan(0)
            expect(finished.turnManager.series.length).toBeLessThanOrEqual(3)
            expect(finished.activePlayerIds).toEqual([])
        }
    )

    it('plays the same game from the same master seed', () => {
        const game = createGame()
        const play = () => {
            const finished = playToEnd(game, start(game), 3)
            return {
                board: finished.board,
                actionCount: finished.actionCount,
                winningPlayerIds: finished.winningPlayerIds,
                endReason: finished.endReason
            }
        }
        expect(play()).toEqual(play())
    })

    it('ends by every route the rules give', () => {
        const game = createGame()
        const reasons = new Set(
            Array.from({ length: 40 }, (_, seed) => playToEnd(game, start(game), seed).endReason)
        )
        expect(reasons).toEqual(new Set([EndReason.Flock, EndReason.OpponentFlock]))
    })
})
