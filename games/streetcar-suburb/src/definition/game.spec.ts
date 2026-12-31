import { describe, expect, it } from 'vitest'
import { assert, GameResult, type GameAction } from '@tabletop/common'
import { StreetcarRuntime } from './runtime.js'
import { FirstPlayer, firstPlayerFromConfig, penaltyFromConfig } from './config.js'
import { MachineState } from './states.js'
import { ActionType } from './actions.js'
import {
    HydratedStreetcarGameState,
    StreetcarGameStateValidator,
    type StreetcarGameState
} from '../model/gameState.js'
import { CELL_COUNT, EDGE_COUNT, TOWN, Direction, type EdgeId } from '../model/geometry.js'
import {
    buildingFor,
    HOUSE_COLORS,
    HouseColor,
    houseColor,
    HOUSES_PER_COLOR,
    type Building,
    type House
} from '../model/board.js'
import { LinePenalty } from '../model/penalty.js'
import { isRemoveHouse, type RemoveHouse } from '../actions/removeHouse.js'
import type { DrawLine } from '../actions/drawLine.js'
import {
    actionBase as base,
    createGame as createTestGame,
    engine,
    execute,
    legalActions,
    MASTER_SEED,
    playToEnd,
    type StreetcarConfig,
    type StreetcarGame
} from './tests/playthrough.js'

const R = 'red'
const P = 'purple'
const { Blue, Yellow, Black, White } = HouseColor

function createGame(
    config: StreetcarConfig = {},
    owner?: { ownerId: string; userIds: Record<string, string> }
) {
    return createTestGame(config, [R, P], owner)
}

function start(game: StreetcarGame): StreetcarGameState {
    return engine.startGame(game, { startingPositions: { playerIds: [R, P] } }).initialState
}

const cell = (name: string) => TOWN.cellNamed(name)
const edge = (name: string) => TOWN.edgeNamed(name)
function between(a: string, b: string): EdgeId {
    const shared = TOWN.edgesOf(cell(a)).find((side) => TOWN.edgesOf(cell(b)).includes(side))
    assert(shared !== undefined, `${a} and ${b} share no edge`)
    return shared
}

function drawAction(game: StreetcarGame, playerId: string, line: EdgeId): DrawLine {
    return { ...base(game, playerId), type: ActionType.DrawLine, edge: line }
}
function removeAction(game: StreetcarGame, playerId: string, at: string): RemoveHouse {
    return { ...base(game, playerId), type: ActionType.RemoveHouse, cell: cell(at) }
}
const draw = (game: StreetcarGame, state: StreetcarGameState, playerId: string, line: EdgeId) =>
    execute(game, state, drawAction(game, playerId, line))
const remove = (game: StreetcarGame, state: StreetcarGameState, playerId: string, at: string) =>
    execute(game, state, removeAction(game, playerId, at))

function processed(game: StreetcarGame, state: StreetcarGameState, action: GameAction) {
    return engine.executeCanonicalAction({ game, state, action })
}

// Red's opening turn, far up in the top right corner: two edges of H8 that meet at a corner.
function afterOpening(game: StreetcarGame): StreetcarGameState {
    const state = draw(game, start(game), R, edge('H8E'))
    return draw(game, state, R, edge('H8NE'))
}

type Position = {
    // Every space's house, by name; spaces left out are empty.
    houses?: Record<string, HouseColor>
    // Every space not named in `empty` or `buildings` holds a house of this colour.
    fill?: HouseColor
    empty?: string[]
    buildings?: Record<string, [HouseColor, number]>
    lines?: Partial<Record<string, EdgeId[]>>
    taken?: Partial<Record<string, HouseColor[]>>
    // The lines the player to act has drawn so far this turn.
    drawn?: EdgeId[]
}

function housesOf(entries: [string, HouseColor][]): House[] {
    const used = new Map<HouseColor, number>()
    return entries.map(([name, color]) => {
        const count = used.get(color) ?? 0
        used.set(color, count + 1)
        const id = HOUSE_COLORS.indexOf(color) * HOUSES_PER_COLOR + (count % HOUSES_PER_COLOR)
        return { id, cell: cell(name) }
    })
}

function idOf(color: HouseColor, count: number): number {
    return HOUSE_COLORS.indexOf(color) * HOUSES_PER_COLOR + (count % HOUSES_PER_COLOR)
}

// Rewrites the board and the players' lines and houses, keeping whose turn it is.
function position(state: StreetcarGameState, setup: Position): StreetcarGameState {
    const next = structuredClone(state)
    const buildings: Building[] = Object.entries(setup.buildings ?? {}).map(
        ([name, [color, height]], id) => ({ id, cell: cell(name), color, height })
    )
    const built = new Set(Object.keys(setup.buildings ?? {}))
    const empty = new Set(setup.empty ?? [])
    const fill = setup.fill
    const houses =
        setup.houses !== undefined
            ? housesOf(Object.entries(setup.houses))
            : fill !== undefined
              ? housesOf(
                    TOWN.cells
                        .map((place) => place.name)
                        .filter((name) => !built.has(name) && !empty.has(name))
                        .map((name): [string, HouseColor] => [name, fill])
                )
              : next.board.houses
    next.board = { houses, buildings }
    for (const player of next.players) {
        player.lines = setup.lines?.[player.playerId] ?? player.lines
        const taken = setup.taken?.[player.playerId]
        if (taken !== undefined) player.taken = taken.map((color, count) => idOf(color, count))
    }
    next.drawn = setup.drawn ?? next.drawn
    assert(StreetcarGameStateValidator.Check(next), 'The position must be canonical')
    return next
}

// Houses of one colour everywhere, with a few spaces recoloured.
function town(fill: HouseColor, colors: Record<string, HouseColor>, empty: string[] = []) {
    return Object.fromEntries(
        TOWN.cells
            .map((place) => place.name)
            .filter((name) => !empty.includes(name))
            .map((name) => [name, colors[name] ?? fill])
    )
}

const hydrated = (state: StreetcarGameState) => new HydratedStreetcarGameState(state)

describe('Streetcar Suburb board', () => {
    it('has the designer’s 52 spaces in rows of 8, 7, 6, 5, 5, 6, 7 and 8', () => {
        expect(TOWN.cells).toHaveLength(CELL_COUNT)
        const rows = 'ABCDEFGH'
            .split('')
            .map((letter) => TOWN.cells.filter((place) => place.name.startsWith(letter)).length)
        expect(rows).toEqual([8, 7, 6, 5, 5, 6, 7, 8])
    })

    it('looks the same turned half round', () => {
        const key = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`
        const places = new Set(TOWN.cells.map(({ at }) => key(at.x, at.y)))
        for (const { at } of TOWN.cells) expect(places.has(key(-at.x, -at.y))).toBe(true)
    })

    it('names spaces as Abstract Play does and edges by a space they bound', () => {
        expect(TOWN.neighboursOf(cell('A1')).map((other) => TOWN.cellName(other))).toEqual(
            expect.arrayContaining(['A2', 'B1'])
        )
        expect(TOWN.neighboursOf(cell('D4'))).toHaveLength(6)
        expect(TOWN.edgeName(between('D4', 'D5'))).toBe('D4E')
        expect(TOWN.edgeName(between('D4', 'D3'))).toBe('D3E')
        expect(TOWN.edgeName(edge('A1SW'))).toBe('A1SW')
        expect(TOWN.sides[edge('A1SW')].named.direction).toBe(Direction.SW)
    })

    it('has an edge for every side of every space, shared where two spaces meet', () => {
        const sides = TOWN.cells.length * 6
        const shared = TOWN.sides.filter((side) => side.cells.length === 2).length
        expect(EDGE_COUNT).toBe(sides - shared)
        for (const side of TOWN.sides) expect(side.cells.length).toBeGreaterThanOrEqual(1)
    })

    // Stored games hold spaces and streets by number, so neither numbering may ever change.
    it('numbers the spaces and the streets as stored games have them', () => {
        const spaces = [
            'A1 A2 A3 A4 A5 A6 A7 A8',
            'B1 B2 B3 B4 B5 B6 B7',
            'C2 C3 C4 C5 C6 C7',
            'D2 D3 D4 D5 D6',
            'E3 E4 E5 E6 E7',
            'F2 F3 F4 F5 F6 F7',
            'G2 G3 G4 G5 G6 G7 G8',
            'H1 H2 H3 H4 H5 H6 H7 H8'
        ]
        const streets = [
            'A1NE A1NW A1W A1SW A1SE A1E A2NE A2NW A2SW A2SE A2E A3NE A3NW A3SW A3SE A3E A4NE',
            'A4NW A4SW A4SE A4E A5NE A5NW A5SW A5SE A5E A6NE A6NW A6SW A6SE A6E A7NE A7NW A7SW',
            'A7SE A7E A8NE A8NW A8SW A8SE A8E',
            'B1NE B1NW B1W B1E B2NE B2NW B2E B3NE B3NW B3E B4NE B4NW B4E B5NE B5NW B5E B6NE B6NW',
            'B6E B7NE B7NW B7E',
            'C2NE C2NW C2W C2E C3NE C3NW C3E C4NE C4NW C4E C5NE C5NW C5E C6NE C6NW C6E C7NE C7NW',
            'C7E',
            'D2NE D2NW D2W D2E D3NE D3NW D3E D4NE D4NW D4E D5NE D5NW D5E D6NE D6NW D6E',
            'E3NE E3NW E3W E3E E4NE E4NW E4E E5NE E5NW E5E E6NE E6NW E6E E7NE E7NW E7SE E7E',
            'F2NE F2NW F2W F2SW F2E F3NE F3NW F3E F4NE F4NW F4E F5NE F5NW F5E F6NE F6NW F6E F7NE',
            'F7NW F7SE F7E',
            'G2NE G2NW G2W G2SW G2E G3NE G3NW G3E G4NE G4NW G4E G5NE G5NW G5E G6NE G6NW G6E G7NE',
            'G7NW G7E G8NE G8NW G8SE G8E',
            'H1NE H1NW H1W H1SW H1E H2NE H2NW H2E H3NE H3NW H3E H4NE H4NW H4E H5NE H5NW H5E H6NE',
            'H6NW H6E H7NE H7NW H7E H8NE H8NW H8SE H8E'
        ]
        expect(TOWN.cells.map((place) => place.name).join(' ')).toBe(spaces.join(' '))
        expect(TOWN.sides.map((side) => side.name).join(' ')).toBe(streets.join(' '))
    })
})

describe('Streetcar Suburb setup', () => {
    it('reads its options, defaulting a missing one and refusing an unknown one', () => {
        expect(penaltyFromConfig({})).toBe(LinePenalty.Standard)
        expect(penaltyFromConfig({ penalty: LinePenalty.Higher })).toBe(LinePenalty.Higher)
        expect(() => penaltyFromConfig({ penalty: 'none' })).toThrow(/Unknown line penalty/)
        expect(firstPlayerFromConfig({})).toBe(FirstPlayer.Random)
        expect(firstPlayerFromConfig({ firstPlayer: FirstPlayer.Opponent })).toBe(
            FirstPlayer.Opponent
        )
        expect(() => firstPlayerFromConfig({ firstPlayer: 'Last' })).toThrow(/Unknown choice/)
    })

    it('puts a house on every space, thirteen of each colour, at random', () => {
        const state = start(createGame())
        assert(StreetcarGameStateValidator.Check(state), 'The start must be canonical')
        expect(state.board.houses).toHaveLength(CELL_COUNT)
        expect(new Set(state.board.houses.map((house) => house.cell)).size).toBe(CELL_COUNT)
        for (const color of HOUSE_COLORS) {
            const count = state.board.houses.filter((house) => houseColor(house.id) === color)
            expect(count).toHaveLength(HOUSES_PER_COLOR)
        }
        expect(state.board.buildings).toEqual([])
        const other = engine.startGame(
            { ...createGame(), seed: 11 },
            { startingPositions: { playerIds: [R, P] } }
        ).initialState
        expect(other.board.houses).not.toEqual(state.board.houses)
    })

    it('deals and plays the same game from the same seed', () => {
        const game = createGame()
        const play = () => {
            const { board, players, result, winningPlayerIds } = playToEnd(
                game,
                engine.startGame(game, { masterSeed: MASTER_SEED }).initialState,
                3
            )
            return { board, players, result, winningPlayerIds }
        }
        expect(play()).toEqual(play())
    })

    it('stores the chosen penalty', () => {
        expect(start(createGame()).penalty).toBe(LinePenalty.Standard)
        for (const penalty of Object.values(LinePenalty)) {
            expect(start(createGame({ penalty })).penalty).toBe(penalty)
        }
    })

    it('draws the first player at random, so either may draw red', () => {
        const firsts = new Set<string>()
        for (let seed = 1; seed <= 8; seed += 1) {
            const game = { ...createGame(), seed }
            firsts.add(engine.startGame(game).initialState.turnManager.turnOrder[0])
        }
        expect(firsts).toEqual(new Set([R, P]))
    })

    it('draws at random between Creator and Opponent when the creator is not seated', () => {
        for (const firstPlayer of [FirstPlayer.Creator, FirstPlayer.Opponent]) {
            const firsts = new Set<string>()
            for (let seed = 1; seed <= 8; seed += 1) {
                const game = { ...createGame({ firstPlayer }), seed }
                firsts.add(engine.startGame(game).initialState.turnManager.turnOrder[0])
            }
            expect(firsts).toEqual(new Set([R, P]))
        }
    })

    it('lets the creator or the opponent go first', () => {
        const owner = { ownerId: 'u2', userIds: { [R]: 'u1', [P]: 'u2' } }
        const creator = engine.startGame(createGame({ firstPlayer: FirstPlayer.Creator }, owner))
        expect(creator.initialState.turnManager.turnOrder).toEqual([P, R])
        const opponent = engine.startGame(createGame({ firstPlayer: FirstPlayer.Opponent }, owner))
        expect(opponent.initialState.turnManager.turnOrder).toEqual([R, P])
        const red = creator.initialState.players.find((player) => player.playerId === P)
        expect(red?.color).toBe('red')
    })
})

describe('Streetcar Suburb turns', () => {
    it('opens with lines only: the first player may not remove a house', () => {
        const game = createGame()
        const state = start(game)
        expect(
            legalActions(game, state).every((action) => action.type === ActionType.DrawLine)
        ).toBe(true)
        expect(() => remove(game, state, R, 'D4')).toThrow()
        const opened = afterOpening(game)
        expect(opened.activePlayerIds).toEqual([P])
        expect(hydrated(opened).getPlayerState(R).lines).toEqual([edge('H8E'), edge('H8NE')])
        expect(opened.drawn).toEqual([])
    })

    it('needs the second line of a turn to share a corner with the first', () => {
        const game = createGame()
        const state = draw(game, start(game), R, between('D4', 'D5'))
        expect(() => draw(game, state, R, between('A1', 'A2'))).toThrow()
        const next = draw(game, state, R, between('D4', 'E5'))
        expect(next.activePlayerIds).toEqual([P])
    })

    it('needs a second line whenever one can extend the first', () => {
        const game = createGame()
        const state = draw(game, start(game), R, between('D4', 'D5'))
        expect(state.activePlayerIds).toEqual([R])
        expect(
            legalActions(game, state).every((action) => action.type === ActionType.DrawLine)
        ).toBe(true)
    })

    it('ends the lines at one when nothing can extend the first', () => {
        const game = createGame()
        // Purple's lines touch every corner next to A1's lower edges but A1SW's own.
        const corner = TOWN.edgeCorners(edge('A1SW'))
        const blocking = TOWN.edgesTouching(edge('A1SW')).flatMap((touching) =>
            TOWN.edgesTouching(touching).filter(
                (beyond) =>
                    beyond !== edge('A1SW') &&
                    !TOWN.edgeCorners(beyond).some((at) => corner.includes(at))
            )
        )
        const blocked = position(start(game), { lines: { [P]: blocking } })
        expect(hydrated(blocked).canDraw(R, edge('A1SW'))).toBe(true)
        const next = draw(game, blocked, R, edge('A1SW'))
        expect(next.activePlayerIds).toEqual([P])
        expect(hydrated(next).getPlayerState(R).lines).toEqual([edge('A1SW')])
    })

    it('lets a player with no edge left to draw just remove a house', () => {
        const game = createGame()
        const opened = afterOpening(game)
        const everything = TOWN.sides.map((_, id) => id).filter((id) => id !== edge('H8E'))
        const full = position(opened, { lines: { [R]: everything, [P]: [] } })
        expect(
            legalActions(game, full).every((action) => action.type === ActionType.RemoveHouse)
        ).toBe(true)
        const next = remove(game, full, P, 'D4')
        expect(next.activePlayerIds).toEqual([R])
    })

    it('keeps the two colours apart: no line may touch a corner of the other’s', () => {
        const game = createGame()
        const opened = afterOpening(game)
        const theirs = TOWN.edgesTouching(edge('H8E'))
        for (const touching of theirs) {
            expect(() => draw(game, opened, P, touching)).toThrow()
        }
        expect(() => draw(game, opened, P, edge('H8E'))).toThrow()
        expect(hydrated(opened).canDraw(P, between('A1', 'A2'))).toBe(true)
    })

    it('lets lines run along the edge of the board and start apart from earlier ones', () => {
        const game = createGame()
        const opened = afterOpening(game)
        let state = draw(game, opened, P, edge('A1SW'))
        state = draw(game, state, P, edge('A1SE'))
        state = remove(game, state, P, 'D4')
        state = draw(game, state, R, edge('A8SE'))
        expect(state.activePlayerIds).toEqual([R])
        expect(hydrated(state).linesCount(R)).toBe(2)
    })

    it('takes the house and the lines in either order', () => {
        const game = createGame()
        const opened = afterOpening(game)
        const houseFirst = remove(game, opened, P, 'D4')
        expect(houseFirst.activePlayerIds).toEqual([P])
        expect(legalActions(game, houseFirst).every((a) => a.type === ActionType.DrawLine)).toBe(
            true
        )
        let state = draw(game, houseFirst, P, between('A1', 'A2'))
        state = draw(game, state, P, edge('A1SE'))
        expect(state.activePlayerIds).toEqual([R])
        let linesFirst = draw(game, opened, P, between('A1', 'A2'))
        linesFirst = draw(game, linesFirst, P, edge('A1SE'))
        expect(linesFirst.activePlayerIds).toEqual([P])
        expect(legalActions(game, linesFirst).every((a) => a.type === ActionType.RemoveHouse)).toBe(
            true
        )
        expect(remove(game, linesFirst, P, 'D4').activePlayerIds).toEqual([R])
    })

    it('takes only one house a turn and keeps it for the player', () => {
        const game = createGame()
        const opened = afterOpening(game)
        const houseId = opened.board.houses.find((house) => house.cell === cell('D4'))?.id
        const state = remove(game, opened, P, 'D4')
        expect(() => remove(game, state, P, 'D5')).toThrow()
        expect(hydrated(state).getPlayerState(P).taken).toEqual([houseId])
        expect(hydrated(state).board.houseAt(cell('D4'))).toBeUndefined()
    })

    it('refuses edges and spaces off the board, fractional or far', () => {
        const game = createGame()
        const opened = afterOpening(game)
        for (const bad of [0.5, -1, EDGE_COUNT, 1e9]) {
            expect(() => draw(game, opened, P, bad)).toThrow()
        }
        for (const bad of [0.5, -1, CELL_COUNT, 1e9]) {
            const action = { ...removeAction(game, P, 'D4'), cell: bad }
            expect(() => execute(game, opened, action)).toThrow()
        }
    })

    it('keeps only each player’s latest turn', () => {
        const game = createGame()
        const finished = playToEnd(game, start(game), 1)
        expect(finished.turnManager.seriesKeeps).toBe('latest')
        expect(finished.turnManager.series.length).toBeLessThanOrEqual(3)
    })
})

describe('Streetcar Suburb buildings', () => {
    it('sizes a building by the three houses round it', () => {
        expect(buildingFor([Blue, Blue, Blue])).toEqual({ color: Blue, height: 3 })
        expect(buildingFor([Yellow, Black, Yellow])).toEqual({ color: Yellow, height: 2 })
        expect(buildingFor([Blue, Yellow, Black])).toEqual({ color: White, height: 1 })
        expect(buildingFor([White, Yellow, Black])).toEqual({ color: Blue, height: 1 })
    })

    it('builds on every empty space left with exactly three houses, the one emptied too', () => {
        const game = createGame()
        // B1 is empty with four houses round it; taking A2 leaves A2 and B1 each with three.
        const before = position(afterOpening(game), {
            houses: town(White, { A1: Blue, A3: Blue, B2: Blue, C2: Yellow }, ['B1'])
        })
        const processedRemoval = processed(game, before, removeAction(game, P, 'A2'))
        const after = processedRemoval.updatedState
        const built = after.board.buildings.map(({ cell: at, color, height }) => [
            TOWN.cellName(at),
            color,
            height
        ])
        expect(built).toEqual([
            ['A2', Blue, 3],
            ['B1', Blue, 2]
        ])
        const [action] = processedRemoval.processedActions
        assert(isRemoveHouse(action), 'The action is a removal')
        expect(action.metadata?.built.map((building) => building.id)).toEqual([0, 1])
        expect(houseColor(action.metadata?.houseId ?? 0)).toBe(White)
    })

    it('builds one cube of the missing colour round three different colours', () => {
        const game = createGame()
        const before = position(afterOpening(game), {
            houses: town(White, { A1: Blue, A3: Black, B2: Yellow, C2: Black }, ['B1'])
        })
        const after = remove(game, before, P, 'A2')
        expect(after.board.buildings.map(({ color, height }) => [color, height])).toEqual([
            [White, 1],
            [White, 1]
        ])
    })

    it('builds nowhere with four or more houses round, and no more once fewer than three', () => {
        const game = createGame()
        const before = position(afterOpening(game), { houses: town(Blue, {}) })
        const after = remove(game, before, P, 'A2')
        expect(after.board.buildings).toEqual([])
        // A1 keeps two houses round it: too few, ever.
        const corner = position(afterOpening(game), { houses: town(Blue, {}, ['A1']) })
        expect(remove(game, corner, P, 'D4').board.buildings).toEqual([])
    })

    it('locks the houses next to a building', () => {
        const game = createGame()
        const before = position(afterOpening(game), { fill: Blue, buildings: { D4: [Blue, 3] } })
        const state = hydrated(before)
        for (const around of TOWN.neighboursOf(cell('D4'))) {
            expect(state.board.isLocked(around)).toBe(true)
            expect(() => remove(game, before, P, TOWN.cellName(around))).toThrow()
        }
        expect(state.board.isRemovable(cell('A1'))).toBe(true)
        expect(() => remove(game, before, P, 'D4')).toThrow()
    })

    it('has no supply limit: more than sixteen cubes of a colour may stand', () => {
        const game = createGame()
        const towers = Object.fromEntries(
            ['D4', 'F4', 'G6', 'B6', 'E6'].map((name): [string, [HouseColor, number]] => [
                name,
                [Blue, 3]
            ])
        )
        const before = position(afterOpening(game), {
            fill: Blue,
            empty: ['B1'],
            buildings: towers
        })
        // Taking A2 leaves A2 and B1 each with three blue houses round them.
        const after = remove(game, before, P, 'A2')
        const blue = after.board.buildings
            .filter((building) => building.color === Blue)
            .reduce((sum, building) => sum + building.height, 0)
        expect(blue).toBe(21)
    })
})

describe('Streetcar Suburb end and scoring', () => {
    it('ends only once the turn is done, after the last removable house goes', () => {
        const game = createGame()
        const lastHouse = position(afterOpening(game), { houses: { A1: Blue } })
        const taken = remove(game, lastHouse, P, 'A1')
        expect(taken.machineState).toBe(MachineState.Developing)
        expect(taken.activePlayerIds).toEqual([P])
        let state = draw(game, taken, P, edge('A1SW'))
        state = draw(game, state, P, edge('A1SE'))
        expect(state.machineState).toBe(MachineState.EndOfGame)
        expect(state.activePlayerIds).toEqual([])
        expect(state.drawn).toEqual([])
        expect(state.removed).toBe(false)
    })

    it('ends when every house left is next to a building', () => {
        const game = createGame()
        const locked = position(afterOpening(game), {
            houses: { A1: Blue, A2: Blue, H1: Yellow },
            buildings: { B1: [Black, 1] }
        })
        let state = draw(game, locked, P, edge('A8SE'))
        state = draw(game, state, P, edge('A8SW'))
        expect(state.machineState).toBe(MachineState.Developing)
        state = remove(game, state, P, 'H1')
        expect(state.machineState).toBe(MachineState.EndOfGame)
    })

    it('scores houses times the cubes of their colour the lines reach, less the penalty', () => {
        const game = createGame()
        // A building reached only at a corner, and one reached by two lines, counts once.
        const corner = TOWN.cornersOf(cell('D4'))[3]
        const cornerOnly = TOWN.corners[corner].edges.find(
            (side) => !TOWN.edgesOf(cell('D4')).includes(side)
        )
        assert(cornerOnly !== undefined, 'One edge at each inner corner is not D4’s')
        const state = position(afterOpening(game), {
            houses: {},
            buildings: { D4: [Yellow, 3], H1: [Blue, 2], A8: [Black, 1] },
            lines: { [R]: [cornerOnly, between('D4', 'D5'), edge('H1W')], [P]: [] },
            taken: { [R]: [Yellow, Yellow, Blue, Black] }
        })
        const score = hydrated(state).score(R)
        expect(score.colors.map((color) => [color.color, color.houses, color.cubes])).toEqual([
            [Blue, 1, 2],
            [Yellow, 2, 3],
            [Black, 1, 0],
            [White, 0, 0]
        ])
        expect(score.lines).toBe(3)
        expect(score.penalty).toBe(30)
        expect(score.total).toBe(2 + 6 - 30)
        expect(score.best).toBe(6)
    })

    it('counts lines joined at a corner as one line', () => {
        const game = createGame()
        const state = position(afterOpening(game), {
            lines: { [R]: [between('D4', 'D5'), between('D4', 'E5'), edge('A1SW')] }
        })
        expect(hydrated(state).linesCount(R)).toBe(2)
        expect(hydrated(state).score(R).penalty).toBe(20)
    })

    it.each([
        [LinePenalty.Lower, 5],
        [LinePenalty.Higher, 15]
    ])('charges the %s penalty of %d a line', (penalty, points) => {
        const game = createGame({ penalty })
        const state = position(afterOpening(game), {
            lines: { [R]: [edge('A1SW'), edge('H1W')] }
        })
        expect(hydrated(state).score(R).penalty).toBe(2 * points)
    })

    // Red reaches five yellow cubes with two yellow houses: 10 in one colour. Purple reaches five
    // blue and five black with one of each: 5 and 5. Both lose 10 for one line.
    function tiebreak(game: StreetcarGame, redYellow: number): StreetcarGameState {
        return position(afterOpening(game), {
            houses: { A1: White },
            buildings: {
                B2: [Yellow, 3],
                B3: [Yellow, 2],
                G3: [Blue, 3],
                G4: [Blue, 2],
                H3: [Black, 3],
                H4: [Black, 2]
            },
            lines: {
                [R]: [between('B2', 'B3')],
                [P]: [between('G3', 'G4'), between('G4', 'H3'), between('H3', 'H4')]
            },
            taken: {
                [R]: Array.from({ length: redYellow }, () => Yellow),
                [P]: [Blue, Black]
            },
            drawn: [between('G4', 'H3'), between('H3', 'H4')]
        })
    }

    // Purple has drawn this turn's lines and takes the last house.
    function finish(game: StreetcarGame, state: StreetcarGameState): StreetcarGameState {
        const finished = remove(game, state, P, 'A1')
        expect(finished.machineState).toBe(MachineState.EndOfGame)
        return finished
    }

    it('breaks a tie on points by the most points in one colour', () => {
        const game = createGame()
        const start = tiebreak(game, 2)
        const before = hydrated(start)
        expect(before.score(R).total).toBe(0)
        expect(before.score(P).total).toBe(0)
        const finished = finish(game, start)
        const after = hydrated(finished)
        expect(after.score(R).total).toBe(after.score(P).total)
        expect(finished.result).toBe(GameResult.Win)
        expect(finished.winningPlayerIds).toEqual([R])
        expect(after.decidedByTiebreak()).toBe(true)
        expect(StreetcarRuntime.scoring?.finalScores(finished)).toEqual({
            [R]: after.score(R).total,
            [P]: after.score(P).total
        })
    })

    it('calls the game a draw when the tiebreak ties too', () => {
        const game = createGame()
        const state = position(afterOpening(game), {
            houses: { A1: White },
            lines: { [R]: [edge('H8E')], [P]: [edge('A8SE'), edge('A8SW')] },
            drawn: [edge('A8SE'), edge('A8SW')]
        })
        const finished = remove(game, state, P, 'A1')
        expect(finished.result).toBe(GameResult.Draw)
        expect(finished.winningPlayerIds).toEqual([R, P])
        expect(StreetcarRuntime.scoring?.finalScores(finished)).toEqual({ [R]: -10, [P]: -10 })
    })

    it('gives the win to the higher total', () => {
        const game = createGame()
        const finished = finish(game, tiebreak(game, 3))
        expect(finished.result).toBe(GameResult.Win)
        expect(finished.winningPlayerIds).toEqual([R])
        expect(hydrated(finished).decidedByTiebreak()).toBe(false)
    })
})

describe('Streetcar Suburb playouts', () => {
    it.each(Object.values(LinePenalty))('plays %s-penalty games to a result', (penalty) => {
        for (let seed = 0; seed < 12; seed += 1) {
            const game = { ...createGame({ penalty }), seed: seed + 100 }
            const finished = playToEnd(game, start(game), seed)
            assert(StreetcarGameStateValidator.Check(finished), 'Finished states are canonical')
            expect(finished.machineState).toBe(MachineState.EndOfGame)
            expect([GameResult.Win, GameResult.Draw]).toContain(finished.result)
            expect(hydrated(finished).noHousingLimitsLeft()).toBe(true)
        }
    })
})
