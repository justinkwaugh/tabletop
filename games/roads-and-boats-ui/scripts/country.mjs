// A well-built country on the map Mississippi, for the scenarios that need one.
import {
    MachineState,
    Phase,
    Subject,
    addStacks,
    addTransporter,
    goodsOf,
    playersToAct,
    raiseBuilding
} from '@tabletop/roads-and-boats'
import { SEATS, Table } from '@tabletop/roads-and-boats/testing'

const [RED, BLUE, YELLOW] = SEATS

const TOWNS = {
    // Red, down the river from the north-west.
    '-1,5': {
        home: RED,
        building: 'woodcutter',
        goods: { trunks: 3 },
        crew: [[RED, 'donkey', { trunks: 2 }]]
    },
    '-1,4': { building: 'woodcutter', goods: { trunks: 1 } },
    '0,4': {
        building: 'sawmill',
        goods: { boards: 6, trunks: 1 },
        crew: [[RED, 'donkey', { boards: 1 }]],
        far: { goods: { goose: 2 } }
    },
    '0,3': {
        building: 'quarry',
        goods: { stone: 4, boards: 1 },
        crew: [[RED, 'wagon', { stone: 2 }]]
    },
    '0,5': {
        building: 'clayPit',
        goods: { clay: 2 },
        boats: [[RED, 'raft', { clay: 2 }]]
    },
    '1,3': { building: 'coalBurner', goods: { fuel: 2, trunks: 2 } },
    '1,4': {
        building: 'mint',
        goods: { coins: 1, fuel: 1, gold: 2 },
        crew: [
            [RED, 'wagon', { gold: 2, fuel: 1 }],
            [YELLOW, 'wagon', { gold: 1 }]
        ]
    },
    '2,3': {
        building: 'mine',
        ore: { gold: 2, iron: 3 },
        goods: { gold: 1, iron: 2 },
        crew: [[RED, 'truck', { gold: 3, iron: 1 }]]
    },
    '1,5': {
        building: 'truckFactory',
        goods: { iron: 1, fuel: 1 }
    },
    '-1,6': { building: 'mine', ore: { gold: 1, iron: 0 }, goods: { gold: 1 } },
    // Blue, in the north.
    '1,0': {
        building: 'quarry',
        goods: { stone: 3 },
        crew: [[BLUE, 'wagon', { stone: 3 }]]
    },
    '2,0': { building: 'quarry', goods: { stone: 2 } },
    '1,1': {
        home: BLUE,
        building: 'sawmill',
        goods: { boards: 3 },
        crew: [[BLUE, 'donkey', { trunks: 1 }]]
    },
    '0,1': { goods: { goose: 4 }, crew: [[BLUE, 'donkey', { goose: 1 }]] },
    '-1,1': {
        building: 'woodcutter',
        goods: { trunks: 4 },
        crew: [[BLUE, 'wagon', { trunks: 3 }]]
    },
    '0,2': { building: 'papermill', goods: { paper: 2, trunks: 1 } },
    '1,2': { building: 'rowboatFactory', boats: [[BLUE, 'rowboat', { boards: 3, coins: 1 }]] },
    '4,0': { building: 'mine', ore: { gold: 0, iron: 2 }, goods: { iron: 2 } },
    '3,0': {
        building: 'stockExchange',
        goods: { paper: 1, coins: 2 },
        crew: [[BLUE, 'truck', { coins: 2, paper: 1, stock: 1 }]]
    },
    // Yellow, in the south.
    '0,6': {
        building: 'woodcutter',
        goods: { trunks: 2 },
        crew: [[YELLOW, 'donkey', { trunks: 2 }]]
    },
    '1,6': { building: 'sawmill', goods: { boards: 4 }, crew: [[YELLOW, 'wagon', { boards: 2 }]] },
    '1,7': {
        home: YELLOW,
        building: 'stoneFactory',
        goods: { clay: 1, stone: 2 },
        crew: [[YELLOW, 'donkey', {}]]
    },
    '2,6': { building: 'quarry', goods: { stone: 2 } },
    '0,7': { building: 'raftFactory', boats: [[YELLOW, 'raft', { boards: 2, stone: 1 }]] },
    '2,7': { goods: { goose: 3 }, crew: [[YELLOW, 'donkey', { goose: 1 }]] },
    '0,8': {
        building: 'mine',
        ore: { gold: 3, iron: 3 },
        goods: { gold: 1, iron: 1 },
        crew: []
    }
}

// A tile, a side, and which of the two banks where a river crosses that side.
const ROADS = [
    ['-1,5', 5],
    ['-1,4', 0],
    ['0,3', 2, 0],
    ['0,3', 0],
    ['1,3', 0],
    ['1,3', 1],
    ['1,4', 0],
    ['1,4', 1],
    ['0,4', 0],
    ['1,0', 0],
    ['1,0', 2],
    ['-1,1', 0],
    ['0,1', 0],
    ['2,0', 0],
    ['3,0', 0],
    ['1,1', 2],
    ['1,6', 3],
    ['1,6', 1, 0],
    ['1,6', 0],
    ['1,7', 0],
    ['0,7', 1],
    ['0,8', 5]
]
const BRIDGES = ['0,4', '1,1', '1,6']
const WALLS = [
    ['1,5', 0, BLUE, 2],
    ['2,3', 1, RED, 1],
    ['1,4', 0, RED, 3]
]
const RESEARCH = {
    [RED]: [Subject.Trucks, Subject.SpecializedMines],
    [BLUE]: [Subject.Rowboats, Subject.Trucks, Subject.OilRigs],
    [YELLOW]: [Subject.NewShafts]
}
// Past the irrigation mark, as towns stand on land that was desert.
const LAID = [
    'n r b n y r n b r n y b n r r n b y n r b n y',
    'n r b n r y n b r n y b n r y n b n r n y b n'
].flatMap((bricks) => bricks.split(' '))
const LAYERS = { r: RED, b: BLUE, y: YELLOW }

function settle(
    state,
    land,
    tile,
    { home, building, second, school, ore, goods = {}, crew = [], boats = [], far }
) {
    const [near, other] = land.banks(tile)
    if (home) state.getPlayerState(home).home = near
    if (building) {
        const raised = raiseBuilding(state, building, near, { school })
        if (ore) raised.ore = ore
    }
    if (second) raiseBuilding(state, second, near, {})
    state.drop(near, goodsOf(goods))
    const add = ([playerId, kind, cargo, dock], place) => {
        const made = addTransporter(state, playerId, kind, { place, dock })
        addStacks(made.cargo, goodsOf(cargo))
        return made
    }
    for (const one of crew) add(one, near)
    for (const one of boats)
        add(one, one[3] === undefined ? (land.waters(tile).at(0)?.id ?? near) : near)
    if (far) {
        state.drop(other, goodsOf(far.goods))
    }
}

export function wayOver(land, [tile, side, bank = 0]) {
    const lane = land.lanes(tile).filter((candidate) => candidate.side === side)[bank]
    if (!lane) throw Error(`No way over side ${side} of ${tile}`)
    return lane.id
}

// A position in the middle of a turn, with everything where it is said to be.
export function settled({
    map,
    order,
    temple = order.toReversed(),
    towns,
    roads,
    bridges,
    walls = [],
    research,
    laid,
    turn,
    config = {},
    phase = Phase.Movement,
    acceptsOrder = true,
    online = false,
    change = () => {}
}) {
    const table = new Table(order.length, 11, { map, ...config }, order, !online)
    table.arranged = true
    table.edit((state) => {
        state.machineState = MachineState.Working
        state.lots = []
        state.transporters = []
        state.ground = {}
        state.turn = turn
        state.temple = [...temple]
        state.wonder = laid.map((layer) => LAYERS[layer] ?? null)
        for (const player of state.players) {
            player.startTurn(phase)
            player.acceptsOrder = acceptsOrder
            player.research = research[player.playerId]
            player.transportersMade = 5
        }
        const land = state.land()
        for (const [tile, town] of Object.entries(towns)) {
            if (town) settle(state, land, tile, town)
        }
        state.roads = roads.map((road) => wayOver(land, road))
        state.bridges = bridges.map((site) =>
            land.has(site) ? land.bridgeSites(site)[0].id : site
        )
        state.walls = walls.map(([tile, side, ownerId, strength]) => ({
            edge: land.lanes(tile).find((lane) => lane.side === side).edge,
            ownerId,
            strength
        }))
        change(state, land)
        state.activePlayerIds = playersToAct(state)
    })
    return table
}

export function country({ config, towns, order = [RED, BLUE, YELLOW], ...rest } = {}) {
    return settled({
        map: 'mississippi',
        order,
        temple: [YELLOW, BLUE, RED],
        towns: { ...TOWNS, ...towns },
        roads: ROADS,
        bridges: BRIDGES,
        walls: WALLS,
        research: RESEARCH,
        laid: LAID,
        turn: 19,
        config,
        ...rest
    })
}

export { BLUE, RED, YELLOW, TOWNS }
