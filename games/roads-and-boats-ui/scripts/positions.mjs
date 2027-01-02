// One position for every special decision, by the name of its file.
import { Prng } from '@tabletop/common'
import {
    ActionType,
    MODULES,
    MachineState,
    Module,
    Phase,
    Subject,
    addStacks,
    addTransporter,
    playersToAct
} from '@tabletop/roads-and-boats'
import { Table } from '@tabletop/roads-and-boats/testing'
import { BLUE, RED, TOWNS, YELLOW, country, wayOver } from './country.mjs'
import { cities, polders } from './lowlands.mjs'

const { Production, Building } = Phase

function playedTo(done, { seed = 12, count = 3, config = {}, online = false } = {}) {
    const table = new Table(count, seed, config, undefined, !online)
    return table.playBotUntil(done, new Prng({ seed, invocations: 0 }))
}

// Played as an online game, and changed by hand from there.
function broughtTo(done, setup, change = () => {}) {
    const table = playedTo(done, { ...setup, online: true })
    table.arranged = true
    table.edit((state) => {
        state.oneAtATime = true
        change(state)
    })
    return table
}

const atTurn =
    (turn) =>
    ({ state }) =>
        state.turn >= turn && state.machineState === MachineState.Working

const atStep = (machineState) => (table) => table.state.machineState === machineState

function after(table, ...moves) {
    for (const [playerId, type, details] of moves) table.act(playerId, { type, ...details })
    return table
}

// Everybody done with a phase, and content with the order of play of the next.
function doneWith(table, phase) {
    while (table.player(table.active).phase === phase) {
        table.act(table.active, { type: ActionType.EndPhase, phase })
    }
    return letStand(table)
}

function letStand(table) {
    while (isAskedAboutWonder(table)) {
        table.act(table.active, { type: ActionType.LetOrderStand })
    }
    return table
}

function isAskedAboutWonder(table) {
    const { machineState } = table.state
    return (
        machineState === MachineState.Working && table.player(table.active).phase === Phase.Wonder
    )
}

function standingAt({ hydrated }, tile, playerId) {
    return hydrated.transportersOn(tile).find((transporter) => transporter.playerId === playerId).id
}

const learned =
    (...subjects) =>
    (state) => {
        state.getPlayerState(RED).research = subjects
    }

// Red's donkey at the sawmill, sent elsewhere.
const SAWMILL = { building: 'sawmill', goods: { boards: 6 }, far: { goods: { goose: 2 } } }
// The mint without fuel, so that the position opens on the decision it is named for.
const MINT = {
    building: 'mint',
    goods: { coins: 1 },
    crew: [
        [RED, 'wagon', { gold: 2 }],
        [YELLOW, 'wagon', { gold: 1 }]
    ]
}
const QUARRY = { building: 'quarry', goods: { stone: 4 } }
const donkeyAt = (tile, town) => ({
    '0,4': SAWMILL,
    [tile]: { ...town, crew: [[RED, 'donkey', town.load ?? {}]] }
})

const trading = (order) =>
    doneWith(
        country({
            config: { [Module.Trade]: true },
            phase: Building,
            order,
            towns: {
                '1,1': { ...TOWNS['1,1'], goods: { boards: 3, gold: 2, fuel: 1 } },
                '-1,5': { ...TOWNS['-1,5'], goods: { trunks: 3, stone: 2 } }
            }
        }),
        Building
    )

const basic = {
    production: () =>
        country({
            phase: Production,
            towns: { '0,4': { ...TOWNS['0,4'], goods: { boards: 2, trunks: 4 } } }
        }),
    movement: () => country(),
    building: () => country({ phase: Building }),
    'first-turn': () => playedTo(atTurn(1)),
    'turn-five': () => playedTo(atTurn(5)),
    'choose-a-home': () => playedTo(atStep(MachineState.ChoosingHomes), { seed: 5 }),
    alone: () => playedTo(atTurn(6), { count: 1, seed: 8, config: { map: 'charing-cross' } }),
    'six-players': () => playedTo(atTurn(5), { count: 6, config: { map: 'joraltagui' } })
}

const inTurn = {
    'call-for-order': () => country({ phase: Production, acceptsOrder: false }),
    'online-let-order-stand': () =>
        after(
            country({
                online: true,
                phase: Building,
                acceptsOrder: false,
                order: [YELLOW, BLUE, RED]
            }),
            [YELLOW, ActionType.Wait]
        ),
    // Red comes last, with goods for three bricks at home.
    'online-plan-bricks': () =>
        country({
            online: true,
            phase: Building,
            order: [YELLOW, BLUE, RED],
            towns: {
                '-1,5': {
                    home: RED,
                    building: 'woodcutter',
                    goods: { trunks: 3, boards: 3, stone: 3 },
                    crew: [[RED, 'donkey', {}]]
                }
            }
        }),
    // Red comes last at the sawmill and the mint, and is alone at the coal burner.
    'online-plan-production': () =>
        country({
            online: true,
            phase: Production,
            order: [YELLOW, BLUE, RED],
            towns: {
                '0,3': QUARRY,
                '0,4': {
                    ...TOWNS['0,4'],
                    goods: { trunks: 4 },
                    crew: [
                        [RED, 'donkey', {}],
                        [YELLOW, 'donkey', {}]
                    ]
                },
                '1,3': { ...TOWNS['1,3'], crew: [[RED, 'wagon', {}]] },
                '2,7': { goods: { goose: 3 } }
            }
        }),
    'order-of-the-wonder': () => {
        const table = country({ phase: Building })
        for (const playerId of [RED, BLUE, YELLOW]) {
            table.act(playerId, { type: ActionType.EndPhase, phase: Building })
        }
        return table
    },
    'ask-for-an-exchange': () => country({ phase: Building, towns: { '0,3': QUARRY } }),
    'online-exchange-in-order': () =>
        country({
            online: true,
            change: (state) => {
                const isThere = ({ playerId, place }) =>
                    playerId === YELLOW && place.startsWith('1,4/')
                state.transporters.find(isThere).trip = { steps: 1, ended: false }
            }
        }),
    'answer-an-exchange': () => {
        const table = country({ phase: Building, order: [YELLOW, RED, BLUE] })
        const own = standingAt(table, '1,4', YELLOW)
        const other = standingAt(table, '1,4', RED)
        return after(table, [
            YELLOW,
            ActionType.OfferExchange,
            {
                transporterId: own,
                otherId: other,
                handovers: [
                    { from: own, to: other, goods: [{ good: 'gold', count: 1 }] },
                    { from: other, to: own, goods: [{ good: 'fuel', count: 1 }] }
                ]
            }
        ])
    },
    'ferry-for-another': () =>
        country({
            phase: Building,
            towns: {
                '0,3': QUARRY,
                '0,5': {
                    building: 'clayPit',
                    goods: { clay: 2 },
                    boats: [[YELLOW, 'raft', {}]],
                    crew: [[RED, 'donkey', { boards: 2 }]]
                }
            }
        }),
    'online-wait-for-others': () =>
        country({
            online: true,
            change: (state) => (state.getPlayerState(YELLOW).phase = Production)
        }),
    'online-new-order-asked-for': () =>
        after(
            country({
                online: true,
                acceptsOrder: false,
                order: [YELLOW, RED, BLUE],
                change: (state) => (state.getPlayerState(BLUE).phase = Building)
            }),
            [BLUE, ActionType.CallForOrder]
        ),
    'keep-place-at-temple': () =>
        after(country({ acceptsOrder: false }), [RED, ActionType.CallForOrder]),
    'choose-place-in-order': () =>
        after(
            country({ acceptsOrder: false }),
            [RED, ActionType.CallForOrder],
            [YELLOW, ActionType.AnswerPrayer, { stays: false }],
            [BLUE, ActionType.AnswerPrayer, { stays: false }]
        ),
    'breed-donkeys': () =>
        country({
            phase: Production,
            towns: {
                '1,4': MINT,
                '-1,5': { home: RED, building: 'woodcutter', goods: { trunks: 3 } },
                '2,1': {
                    crew: [
                        [RED, 'donkey', {}],
                        [RED, 'donkey', {}]
                    ]
                },
                '0,3': QUARRY,
                '0,4': SAWMILL
            }
        }),
    research: () =>
        country({
            phase: Production,
            towns: { ...donkeyAt('2,4', { goods: { goose: 2, paper: 1 } }), '1,4': MINT }
        }),
    'retire-for-truck': () =>
        country({
            phase: Production,
            towns: {
                '1,4': MINT,
                '0,3': QUARRY,
                '0,4': {
                    building: 'truckFactory',
                    goods: { iron: 1, fuel: 1 },
                    crew: [
                        [RED, 'donkey', { goose: 2 }],
                        [RED, 'donkey', {}]
                    ]
                }
            }
        }),
    'launch-raft': () =>
        country({
            phase: Production,
            towns: {
                '1,4': MINT,
                ...donkeyAt('1,2', { building: 'raftFactory', goods: { trunks: 2 } }),
                '0,5': { building: 'clayPit', goods: { clay: 2 } }
            }
        }),
    'sail-a-raft': () =>
        country({
            towns: { '3,3': { boats: [[RED, 'raft', { stone: 2 }]] } },
            change: (state) => {
                const docked = addTransporter(state, RED, 'raft', { place: '4,2/0', dock: 2 })
                addStacks(docked.cargo, [{ good: 'clay', count: 1 }])
            }
        }),
    'improve-factory': () =>
        country({
            phase: Production,
            towns: donkeyAt('2,4', { building: 'wagonFactory', goods: { boards: 2, stone: 2 } }),
            change: (state) => (state.getPlayerState(RED).freshResearch = [Subject.Trucks])
        }),
    'choose-ore': () =>
        country({
            phase: Building,
            towns: donkeyAt('4,2', { goods: { boards: 3, stone: 1 } }),
            change: learned(Subject.SpecializedMines, Subject.BigMines)
        }),
    'break-a-wall': () =>
        country({
            phase: Building,
            towns: donkeyAt('1,5', { building: 'truckFactory', goods: { boards: 4, stone: 1 } })
        }),
    'new-shaft': () =>
        country({
            phase: Building,
            towns: {
                '2,3': {
                    building: 'mine',
                    ore: { gold: 0, iron: 0 },
                    goods: { fuel: 1, iron: 1 },
                    crew: [[RED, 'truck', {}]]
                }
            },
            change: learned(Subject.NewShafts, Subject.SpecializedMines)
        }),
    'geese-that-follow': () =>
        country({
            towns: {
                '0,4': SAWMILL,
                '0,1': {
                    goods: { goose: 4 },
                    crew: [
                        [RED, 'donkey', {}],
                        [BLUE, 'donkey', {}]
                    ]
                }
            }
        }),
    'unload-a-donkey': () =>
        country({
            towns: {
                '0,4': SAWMILL,
                '0,5': {
                    building: 'clayPit',
                    goods: { clay: 2 },
                    boats: [[RED, 'raft', {}]],
                    crew: [[RED, 'donkey', {}]]
                }
            },
            change: (state) => {
                const raft = state.transporters.find(
                    ({ kind, playerId }) => kind === 'raft' && playerId === RED
                )
                const rider = state.transporters.find(({ place }) => place.startsWith('0,5/'))
                rider.aboard = raft.id
                rider.place = raft.place
            }
        }),
    'lay-bricks': () => doneWith(country({ phase: Building }), Building),
    'last-bricks': () =>
        doneWith(
            country({
                phase: Building,
                turn: 27,
                laid: Array.from({ length: 65 }, (_, at) => 'nrbnyb'[(at * at + at) % 6])
            }),
            Building
        ),
    'end-of-game': () => playedTo(atStep(MachineState.EndOfGame), { seed: 3 })
}

const withPlant = {
    '0,4': SAWMILL,
    '2,4': {
        building: 'powerPlant',
        goods: {},
        crew: [[RED, 'donkey', { trunks: 1, boards: 1 }]]
    }
}

const modules = {
    'fire-power-plant': () => {
        const table = country({
            config: { [Module.Electricity]: true },
            phase: Building,
            towns: withPlant,
            change: (state, land) => {
                state.powerLines = [
                    ['2,4', 3],
                    ['2,4', 4]
                ].map((way) => wayOver(land, way))
            }
        })
        return until(table, MachineState.FiringPlants)
    },
    'power-lines': () =>
        country({
            config: { [Module.Electricity]: true },
            phase: Building,
            towns: {
                ...donkeyAt('2,4', {
                    building: 'powerPlant',
                    goods: { iron: 3, stone: 1, boards: 2 }
                })
            }
        }),
    'business-school': () =>
        country({
            config: { [Module.Management]: true },
            phase: Building,
            towns: donkeyAt('2,4', { goods: { boards: 4, stone: 1 } })
        }),
    'use-a-manager': () =>
        country({
            config: { [Module.Management]: true },
            phase: Production,
            towns: {
                ...donkeyAt('2,4', {
                    building: 'businessSchool',
                    school: 'desert',
                    goods: { gold: 1 }
                }),
                '0,3': QUARRY,
                '0,4': { ...TOWNS['0,4'], crew: [[RED, 'donkey', { boards: 1, manager: 1 }]] }
            }
        }),
    'share-a-manager': () =>
        country({
            config: { [Module.Management]: true },
            phase: Production,
            towns: {
                '0,4': {
                    ...TOWNS['0,4'],
                    crew: [
                        [RED, 'donkey', { boards: 1, manager: 1 }],
                        [BLUE, 'wagon', { trunks: 4 }]
                    ]
                },
                '1,0': { building: 'quarry', goods: { stone: 3 } }
            }
        }),
    trade: () => trading([RED, BLUE, YELLOW]),
    'answer-a-trade': () =>
        after(trading([BLUE, RED, YELLOW]), [
            BLUE,
            ActionType.OfferTrade,
            { toId: RED, give: [{ good: 'gold', count: 1 }], take: [{ good: 'stone', count: 2 }] }
        ]),
    'make-art': () =>
        country({
            config: { [Module.Art]: true },
            phase: Production,
            towns: {
                '1,4': MINT,
                ...donkeyAt('2,4', {
                    building: 'atelier',
                    goods: {
                        trunks: 3,
                        clay: 4,
                        paper: 1,
                        fuel: 1,
                        carving: 1,
                        ring: 1,
                        boards: 2
                    }
                })
            }
        }),
    'send-out-a-caravan': () =>
        country({
            config: { [Module.Art]: true },
            phase: Production,
            towns: {
                '0,3': QUARRY,
                '0,4': SAWMILL,
                '1,4': { building: 'mint' },
                '-1,5': { home: RED, building: 'woodcutter' },
                '2,4': { building: 'atelier', crew: [[RED, 'donkey', { stone: 1 }]] }
            }
        }),
    'show-art': () =>
        country({
            config: { [Module.Art]: true },
            towns: {
                '1,2': { crew: [[RED, 'caravan', { carving: 1, ring: 1, sketch: 1, pottery: 1 }]] }
            },
            change: (state) => {
                state.shows = [
                    { hostId: BLUE, playerId: YELLOW, works: 3 },
                    { hostId: YELLOW, playerId: RED, works: 3 }
                ]
            }
        }),
    'fish-pearls': () =>
        country({
            config: { [Module.Art]: true },
            phase: Production,
            towns: {
                '3,3': { building: 'pearlFishery', boats: [[RED, 'raft', { stone: 2 }]] }
            }
        }),
    'build-a-plane': () =>
        country({
            config: { [Module.Planes]: true },
            phase: Production,
            towns: {
                '1,4': MINT,
                ...donkeyAt('2,4', {
                    building: 'airport',
                    goods: { boards: 4, goose: 2 }
                })
            }
        }),
    'fly-a-plane': () =>
        country({
            config: { [Module.Planes]: true },
            towns: {
                '2,4': {
                    building: 'airport',
                    goods: { goose: 2, gold: 1 },
                    crew: [[RED, 'plane', { gold: 2, stone: 1 }]]
                },
                '0,4': { ...TOWNS['0,4'], crew: [] },
                '3,5': { crew: [[RED, 'donkey', {}]] }
            }
        }),
    'take-the-train': () =>
        country({
            towns: {
                '0,4': SAWMILL,
                '2,4': { goods: { stone: 2 }, crew: [[RED, 'wagon', { boards: 2 }]] }
            },
            change: (state, land) => {
                const rails = [
                    ['2,4', 0],
                    ['3,4', 5],
                    ['4,3', 5],
                    ['2,4', 1],
                    ['2,5', 0]
                ].map((way) => wayOver(land, way))
                state.layout = { tiles: [...state.tiles], rails }
            }
        }),
    'drop-a-bomb': () =>
        country({
            config: { [Module.Bombs]: true },
            phase: Building,
            towns: {
                '2,0': { ...TOWNS['2,0'], crew: [[RED, 'truck', { bomb: 2 }]] },
                '2,3': { ...TOWNS['2,3'], crew: [] }
            }
        }),
    'fill-the-lots': () =>
        playedTo(({ processed }) => processed.length >= 7, {
            config: { [Module.Jumpstart]: true }
        }),
    'bid-for-lots': () =>
        playedTo(({ state }) => state.lots.some(({ bidderId }) => bidderId !== undefined), {
            config: { [Module.Jumpstart]: true }
        }),
    'dried-up-sea': () =>
        broughtTo(atTurn(6), { seed: 9, config: { map: 'aral' } }, (state) => {
            state.wonder = Array.from({ length: 45 }, (_, at) => [RED, null, BLUE][(at * at) % 3])
            state.activePlayerIds = playersToAct(state)
        }),
    'give-up-boats': () => {
        const table = broughtTo(atTurn(6), { seed: 9, config: { map: 'aral' } }, (state) => {
            state.turnManager.turnOrder = [RED, BLUE, YELLOW]
            state.wonder = Array.from({ length: 44 }, (_, at) => [RED, null, BLUE][(at * at) % 3])
            for (const { playerId, phase } of state.players) {
                if (phase === Production) state.getPlayerState(playerId).startTurn(Building)
            }
            const raft = addTransporter(state, RED, 'raft', { place: '2,2/0' })
            addStacks(raft.cargo, [
                { good: 'boards', count: 2 },
                { good: 'gold', count: 1 }
            ])
            addTransporter(state, RED, 'rowboat', { place: '1,3/0' })
            addTransporter(state, BLUE, 'steamer', { place: '2,2/0' })
            state.activePlayerIds = playersToAct(state)
        })
        return until(table, MachineState.GivingUpBoats)
    },
    'leave-the-pastures': () =>
        broughtTo(atStep(MachineState.Fleeing), { seed: 17, config: { map: 'atlantis' } }),
    'save-goods': () =>
        broughtTo(
            atStep(MachineState.Fleeing),
            { seed: 29, config: { map: 'atlantis' } },
            (state) => {
                state.getPlayerState(RED).home = '-1,2/0'
                const isRed = ({ playerId }) => playerId === RED
                state.transporters = state.transporters.filter((one) => !isRed(one))
                state.sinking = [RED]
                state.activePlayerIds = [RED]
                const raft = addTransporter(state, RED, 'raft', { place: '1,1/r0' })
                addStacks(raft.cargo, [{ good: 'clay', count: 1 }])
                state.ground['1,1/0'] = [
                    { good: 'boards', count: 2 },
                    { good: 'gold', count: 1 }
                ]
            }
        ),
    polders: () => polders(),
    'flood-the-polders': () => doneWith(polders({ phase: Building }), Building),
    'river-cities': () => cities(),
    'every-module': () =>
        playedTo(atTurn(8), {
            seed: 24,
            count: 4,
            config: Object.fromEntries(MODULES.map((module) => [module, true]))
        })
}

function until(table, machineState) {
    for (let step = 0; step < 60 && table.state.machineState !== machineState; step++) {
        letStand(table)
        const playerId = table.active
        const { phase } = table.player(playerId)
        const type =
            table.state.machineState === MachineState.BuildingWonder
                ? ActionType.PassWonder
                : ActionType.EndPhase
        table.act(playerId, { type, ...(type === ActionType.EndPhase ? { phase } : {}) })
    }
    if (table.state.machineState !== machineState) throw new Error(`Never came to ${machineState}`)
    return table
}

export const POSITIONS = { ...basic, ...inTurn, ...modules }
