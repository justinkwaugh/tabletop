import { describe, expect, it } from 'vitest'
import { isEndPhase } from '../actions/phases.js'
import { isStartTurn } from '../actions/turns.js'
import { BuildingType } from '../components/buildings.js'
import { Good } from '../components/goods.js'
import { Module } from '../components/modules.js'
import { Subject } from '../components/research.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { Position, from, type Counts, type Spot } from '../testing/position.js'
import { Phase } from './phases.js'

const PRODUCTION = { phase: Phase.Production }
const FIELD = { rows: [[0, 'p p p p p p'] as const], ...PRODUCTION }

function end(position: Position, playerId: string) {
    const { phase } = position.state.getPlayerState(playerId)
    position.table.act(playerId, { type: ActionType.EndPhase, phase })
}

// Ends the turn for both seats, which starts the next one. A donkey out of the way has it stop there.
function nextTurn(position: Position) {
    const { transporters, tiles } = position.state
    const [last] = tiles.slice(-1)
    if (transporters.length === 0) position.transporter('ann', Kind.Donkey, `${last.id}/0`)
    position.edit((state) => {
        for (const player of state.players) player.phase = Phase.Building
    })
    const { turn } = position.state
    end(position, 'ann')
    if (position.state.turn === turn) end(position, 'ben')
    return position.table.last(isStartTurn).metadata
}

describe('factories', () => {
    function sawmill(trunks: number) {
        const position = new Position(FIELD).drop('0,0/0', { [Good.Trunks]: trunks })
        const buildingId = position.building(BuildingType.Sawmill, '0,0/0')
        const donkey = position.transporter('ann', Kind.Donkey, '0,0/0')
        const saw = (to = '0,0/0', payment = [from('0,0/0', { trunks: 1 })]) =>
            position.table.act('ann', {
                type: ActionType.Produce,
                buildingId,
                good: Good.Boards,
                payment,
                to
            })
        return { position, donkey, saw }
    }

    it('saws two boards from a trunk, three times a turn', () => {
        const { position, saw } = sawmill(5)
        saw()
        expect(position.on('0,0/0')).toEqual({ boards: 2, trunks: 4 })
        saw()
        saw()
        expect(position.on('0,0/0')).toEqual({ boards: 6, trunks: 2 })
        expect(() => saw()).toThrow('no more this turn')
    })

    it('loads what it makes, and puts down what does not fit', () => {
        const { position, donkey, saw } = sawmill(2)
        position.edit((state) => {
            state.transporter(donkey).cargo = [{ good: Good.Clay, count: 1 }]
        })
        saw(donkey)
        expect(position.cargo(donkey)).toEqual({ clay: 1, boards: 1 })
        expect(position.on('0,0/0')).toEqual({ boards: 1, trunks: 1 })
        expect(() => saw(donkey)).toThrow()
    })

    it('uses what transporters carry', () => {
        const { position, donkey, saw } = sawmill(0)
        position.edit((state) => {
            state.transporter(donkey).cargo = [{ good: Good.Trunks, count: 1 }]
        })
        saw(donkey, [from(donkey, { trunks: 1 })])
        expect(position.cargo(donkey)).toEqual({ boards: 2 })
    })

    it('makes paper from any two of trunks and boards', () => {
        const position = new Position(FIELD).drop('0,0/0', { boards: 1, trunks: 1 })
        const buildingId = position.building(BuildingType.Papermill, '0,0/0')
        position.transporter('ann', Kind.Donkey, '0,0/0')
        position.table.act('ann', {
            type: ActionType.Produce,
            buildingId,
            good: Good.Paper,
            payment: [from('0,0/0', { boards: 1, trunks: 1 })],
            to: '0,0/0'
        })
        expect(position.on('0,0/0')).toEqual({ paper: 1 })
    })

    it('goes on by itself once everyone there is done, boards first', () => {
        const position = new Position(FIELD).drop('0,0/0', { boards: 1, trunks: 3 })
        position.building(BuildingType.CoalBurner, '0,0/0')
        position.transporter('ann', Kind.Donkey, '0,0/0')
        end(position, 'ann')
        expect(position.on('0,0/0')).toEqual({ fuel: 2 })
        expect(position.table.last(isEndPhase).metadata?.made).toMatchObject([
            { type: BuildingType.CoalBurner, goods: [{ good: Good.Fuel, count: 2 }] }
        ])
    })

    it('waits for the other player who still produces there', () => {
        const position = new Position(FIELD).drop('0,0/0', { trunks: 2 })
        position.building(BuildingType.Papermill, '0,0/0')
        position.transporter('ann', Kind.Donkey, '0,0/0')
        position.transporter('ben', Kind.Donkey, '0,0/0')
        end(position, 'ann')
        expect(position.on('0,0/0')).toEqual({ trunks: 2 })
        end(position, 'ben')
        expect(position.on('0,0/0')).toEqual({ paper: 1 })
    })

    it('wastes geese and paper left lying together', () => {
        const position = new Position(FIELD).drop('0,0/0', { goose: 3, paper: 1 })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        end(position, 'ann')
        expect(position.on('0,0/0')).toEqual({ goose: 1 })
    })

    it('puts nothing but art on a caravan, and one of each', () => {
        const { position, saw } = sawmill(1)
        const caravan = position.transporter('ann', Kind.Caravan, '0,0/0')
        expect(() => saw(caravan)).toThrow('only art')
    })

    it('leaves no pearls at a fishery', () => {
        const position = new Position({ rows: [[0, 's p']], ...PRODUCTION })
        const buildingId = position.building(BuildingType.PearlFishery, '0,0/0')
        const raft = position.transporter('ann', Kind.Raft, '0,0/0', { cargo: { stone: 3 } })
        const other = position.transporter('ann', Kind.Raft, '0,0/0', { cargo: { clay: 3 } })
        const dive = (to: string) =>
            position.table.act('ann', {
                type: ActionType.Produce,
                buildingId,
                good: Good.Pearl,
                payment: [from(raft, { stone: 1 })],
                to
            })
        expect(() => dive('0,0/0')).toThrow()
        expect(() => dive(other)).toThrow()
        dive(raft)
        expect(position.cargo(raft)).toEqual({ stone: 2, pearl: 1 })
    })

    it('says what was wasted on the last player there', () => {
        const position = new Position(FIELD).drop('0,0/0', { goose: 2, paper: 1 })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        end(position, 'ann')
        const [wasted] = position.table.last(isEndPhase).metadata?.wasted ?? []
        expect(wasted.goods).toEqual(
            expect.arrayContaining([
                { good: Good.Goose, count: 2 },
                { good: Good.Paper, count: 1 }
            ])
        )
    })
})

describe('research', () => {
    function lab(counts: Counts, config = {}) {
        const position = new Position({ ...FIELD, config }).drop('0,0/0', counts)
        position.transporter('ann', Kind.Donkey, '0,0/0')
        const learn = (subject: Subject, geese = 2) =>
            position.table.act('ann', {
                type: ActionType.Research,
                place: '0,0/0',
                subject,
                payment: [from('0,0/0', { goose: geese, paper: 1 })]
            })
        return { position, learn }
    }

    it('costs two geese and paper, once for each subject', () => {
        const { position, learn } = lab({ goose: 4, paper: 2 })
        learn(Subject.OilRigs)
        expect(position.state.getPlayerState('ann').research).toEqual([Subject.OilRigs])
        expect(() => learn(Subject.OilRigs)).toThrow('known already')
        expect(position.on('0,0/0')).toEqual({ goose: 2, paper: 1 })
    })

    it('gets cheaper with fundamental research, where that is played', () => {
        const none = lab({ goose: 3, paper: 2 })
        expect(() => none.learn(Subject.Fundamental)).toThrow()
        const { position, learn } = lab(
            { goose: 3, paper: 2 },
            { [Module.FundamentalResearch]: true }
        )
        learn(Subject.Fundamental)
        learn(Subject.Trucks, 1)
        expect(position.on('0,0/0')).toEqual({})
    })

    it('lets a factory be changed that turn, with a capacity of its own', () => {
        const { position, learn } = lab({ goose: 2, paper: 1, fuel: 1, iron: 1 })
        const buildingId = position.building(BuildingType.WagonFactory, '0,0/0', { batchesMade: 1 })
        learn(Subject.Trucks)
        position.table.act('ann', {
            type: ActionType.UpgradeFactory,
            buildingId,
            to: BuildingType.TruckFactory
        })
        position.table.act('ann', {
            type: ActionType.MakeTransporter,
            buildingId,
            payment: [from('0,0/0', { fuel: 1, iron: 1 })]
        })
        expect(position.state.transportersOf('ann').map(({ kind }) => kind)).toEqual([
            Kind.Donkey,
            Kind.Truck
        ])
    })
})

describe('transporters made', () => {
    it('turns a donkey into a wagon with its load', () => {
        const position = new Position(FIELD)
        const buildingId = position.building(BuildingType.WagonFactory, '0,0/0')
        const donkeyId = position.transporter('ann', Kind.Donkey, '0,0/0', {
            cargo: { boards: 2 }
        })
        position.drop('0,0/0', { boards: 2 })
        position.table.act('ann', {
            type: ActionType.MakeTransporter,
            buildingId,
            donkeyId,
            payment: [from('0,0/0', { boards: 2 })]
        })
        const [wagon] = position.state.transportersOf('ann')
        expect(wagon).toMatchObject({ kind: Kind.Wagon, place: '0,0/0' })
        expect(position.cargo(wagon.id)).toEqual({ boards: 2 })
    })

    it('launches a boat in water its owner can reach', () => {
        const position = new Position({ rows: [[0, 's p s']], ...PRODUCTION })
            .drop('1,0/0', { trunks: 2 })
            .edit((state) => state.walls.push({ edge: '1,0:0', strength: 1, ownerId: 'ben' }))
        const buildingId = position.building(BuildingType.RaftFactory, '1,0/0')
        position.transporter('ann', Kind.Donkey, '1,0/0')
        const launch = (dock: number) =>
            position.table.act('ann', {
                type: ActionType.MakeTransporter,
                buildingId,
                payment: [from('1,0/0', { trunks: 2 })],
                at: { place: '1,0/0', dock }
            })
        expect(() => launch(0)).toThrow('no water')
        launch(3)
        expect(position.state.transportersOf('ann')[1]).toMatchObject({ kind: Kind.Raft, dock: 3 })
    })

    it('gives up a transporter at any factory once there are too many', () => {
        const position = new Position(FIELD).drop('0,0/0', { fuel: 1, iron: 1 })
        const buildingId = position.building(BuildingType.TruckFactory, '0,0/0')
        position.building(BuildingType.WagonFactory, '2,0/0')
        const ids = [0, 0, 2, 3, 3].map((q) =>
            position.transporter('ann', Kind.Donkey, `${q},0/0`, { cargo: { stone: 1 } })
        )
        const make = (retireId?: string) =>
            position.table.act('ann', {
                type: ActionType.MakeTransporter,
                buildingId,
                payment: [from('0,0/0', { fuel: 1, iron: 1 })],
                ...(retireId ? { retireId } : {})
            })
        expect(() => make()).toThrow('as many of those')
        expect(() => make(ids[3])).toThrow('cannot be given up')
        make(ids[2])
        expect(position.on('2,0/0')).toEqual({ stone: 1 })
        expect(position.state.transportersOf('ann')).toHaveLength(5)
    })

    it('puts the new one itself out of use, once there are too many', () => {
        const position = new Position({ rows: [[0, 's w s s']], ...PRODUCTION })
        const buildingId = position.building(BuildingType.RaftFactory, '1,0/0')
        const donkey = position.transporter('ann', Kind.Donkey, '1,0/0', { cargo: { trunks: 4 } })
        const launch = (extra: object = {}) =>
            position.table.act('ann', {
                type: ActionType.MakeTransporter,
                buildingId,
                payment: [from(donkey, { trunks: 2 })],
                at: { place: '1,0/0', dock: 0 },
                ...extra
            })
        expect(() => launch({ scrapped: true })).toThrow('room for the new one')
        for (let count = 0; count < 5; count++) position.transporter('ann', Kind.Raft, '2,0/0')
        expect(() => launch()).toThrow('as many of those')
        launch({ scrapped: true })
        expect(position.state.transportersOf('ann')).toHaveLength(6)
        expect(position.cargo(donkey)).toEqual({ trunks: 2 })
        expect(position.state.building(buildingId).batchesMade).toBe(1)
    })

    it('turns only an unloaded donkey into a caravan', () => {
        const position = new Position(FIELD)
        const buildingId = position.building(BuildingType.Atelier, '0,0/0')
        const [loaded, empty] = [{ stone: 1 }, {}].map((cargo) =>
            position.transporter('ann', Kind.Donkey, '0,0/0', { cargo })
        )
        const make = (donkeyId: string) =>
            position.table.act('ann', {
                type: ActionType.MakeTransporter,
                buildingId,
                payment: [],
                donkeyId
            })
        expect(() => make(loaded)).toThrow('unloaded first')
        make(empty)
        expect(position.state.transportersOf('ann').map(({ kind }) => kind)).toEqual([
            Kind.Donkey,
            Kind.Caravan
        ])
    })

    it('breeds exactly two unladen donkeys on empty pasture, if their owner wants', () => {
        const position = new Position(FIELD)
        for (let count = 0; count < 2; count++) position.transporter('ann', Kind.Donkey, '0,0/0')
        const breed = () =>
            position.table.act('ann', { type: ActionType.BreedDonkeys, tile: '0,0' })
        breed()
        expect(position.state.transportersOf('ann')).toHaveLength(3)
        expect(() => breed()).toThrow()
    })

    it('gives up one that carries another, which loads nothing until it moves', () => {
        const position = new Position(FIELD).drop('0,0/0', { fuel: 1, iron: 1, stone: 1 })
        const buildingId = position.building(BuildingType.TruckFactory, '0,0/0')
        const [carrier, passenger] = Array.from({ length: 5 }, () =>
            position.transporter('ann', Kind.Donkey, '0,0/0')
        )
        position.edit((state) => (state.transporter(passenger).aboard = carrier))
        position.table.act('ann', {
            type: ActionType.MakeTransporter,
            buildingId,
            payment: [from('0,0/0', { fuel: 1, iron: 1 })],
            retireId: carrier
        })
        expect(position.find(passenger)).toMatchObject({ place: '0,0/0', leftBehind: true })
        const load = {
            type: ActionType.MoveGoods,
            transporterId: passenger,
            from: '0,0/0',
            to: passenger,
            goods: from('', { stone: 1 }).goods
        }
        expect(() => position.table.act('ann', load)).toThrow('next movement phase')
        end(position, 'ann')
        position.table.act('ann', load)
        expect(position.cargo(passenger)).toEqual({ stone: 1 })
    })

    it('asks on which bank the load of a boat is left', () => {
        const position = new Position({ rows: [[0, 'p14 p']], ...PRODUCTION }).drop('0,0/0', {
            fuel: 1,
            iron: 1
        })
        const buildingId = position.building(BuildingType.RaftFactory, '0,0/0')
        position.drop('0,0/0', { trunks: 2 })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        const [raft] = Array.from({ length: 5 }, (_, index) =>
            position.transporter('ann', Kind.Raft, '0,0/r0', { cargo: index ? {} : { clay: 1 } })
        )
        const make = (extra = {}) =>
            position.table.act('ann', {
                type: ActionType.MakeTransporter,
                buildingId,
                payment: [from('0,0/0', { trunks: 2 })],
                at: { place: '0,0/r0' },
                retireId: raft,
                ...extra
            })
        expect(() => make()).toThrow('where its load is left')
        make({ leaveAt: { place: '0,0/1' } })
        expect(position.on('0,0/1')).toEqual({ clay: 1 })
    })
})

describe('the start of a turn', () => {
    it('lets every primary producer work, and pairs of geese left alone', () => {
        const position = new Position({ rows: [[0, 'w r p p p m']] })
            .drop('2,0/0', { goose: 2 })
            .drop('3,0/0', { goose: 3 })
            .drop('4,0/0', { goose: 2, stone: 1 })
        position.building(BuildingType.Woodcutter, '0,0/0')
        position.building(BuildingType.Quarry, '1,0/0')
        const mine = position.building(BuildingType.Mine, '5,0/0', { ore: { gold: 1, iron: 0 } })
        const report = nextTurn(position)
        expect(position.on('0,0/0')).toEqual({ trunks: 1 })
        expect(position.on('1,0/0')).toEqual({ stone: 1 })
        expect(position.on('5,0/0')).toEqual({ gold: 1 })
        expect(position.state.building(mine).ore).toEqual({ gold: 0, iron: 0 })
        expect(report?.bred).toEqual(['2,0'])
        expect(position.on('2,0/0')).toEqual({ goose: 3 })
        expect(position.on('3,0/0')).toEqual({ goose: 3 })
        const next = nextTurn(position)
        expect(next?.output.map(({ type }) => type)).not.toContain(BuildingType.Mine)
    })

    it('runs the factories nobody stands beside', () => {
        const position = new Position({ rows: [[0, 'p p']] }).drop('0,0/0', { clay: 4 })
        position.building(BuildingType.StoneFactory, '0,0/0')
        nextTurn(position)
        expect(position.on('0,0/0')).toEqual({ clay: 1, stone: 6 })
    })

    it('burns wood at a power plant and doubles what its lines reach', () => {
        const position = new Position({
            rows: [[0, 'p w w']],
            config: { [Module.Electricity]: true }
        })
            .drop('0,0/0', { boards: 1, trunks: 1 })
            .edit((state) => state.powerLines.push('0,0:0'))
        position.building(BuildingType.PowerPlant, '0,0/0')
        position.building(BuildingType.Woodcutter, '1,0/0')
        position.building(BuildingType.Woodcutter, '2,0/0')
        const report = nextTurn(position)
        expect(report?.burned).toEqual([{ place: '0,0/0', good: Good.Boards }])
        expect(position.on('0,0/0')).toEqual({ trunks: 1 })
        expect(position.on('1,0/0')).toEqual({ trunks: 2 })
        expect(position.on('2,0/0')).toEqual({ trunks: 1 })
    })

    // Whoever stands at a plant carries one trunk.
    function plants(rows: Spot['rows'], places: readonly string[], owners: readonly string[]) {
        const position = new Position({
            rows,
            phase: Phase.Building,
            config: { [Module.Electricity]: true }
        })
        position.edit((state) => {
            state.powerLines.push('0,0:0', '1,0:0')
            // A bridge joins the two halves of a city.
            if (places[0] === places[1]) state.bridges.push('0,0/m0')
        })
        const plantIds = places.map((place) => position.building(BuildingType.PowerPlant, place))
        position.building(BuildingType.Woodcutter, '1,0/0')
        const wagons = owners.map((owner, index) =>
            position.transporter(owner, Kind.Wagon, places[index], { cargo: { trunks: 1 } })
        )
        position.endBuilding()
        const fire = (index: number) =>
            position.table.act(owners[index], {
                type: ActionType.FirePlant,
                plantId: plantIds[index],
                from: wagons[index],
                good: Good.Trunks
            })
        return { position, plantIds, fire }
    }

    it('asks no one about a plant whose lines are fed by another', () => {
        const { position, fire } = plants([[0, 'p w p']], ['0,0/0', '2,0/0'], ['ann', 'ben'])
        expect(position.state.activePlayerIds).toEqual(['ann'])
        fire(0)
        expect(position.state.machineState).toBe(MachineState.Working)
        expect(position.on('1,0/0')).toEqual({ trunks: 2 })
    })

    it('asks no one who has no wood left', () => {
        const { position, fire } = plants([[0, 'c w p']], ['0,0/0', '0,0/0'], ['ann'])
        fire(0)
        expect(position.state.machineState).toBe(MachineState.Working)
    })

    it('asks who carries wood to a power plant', () => {
        const position = new Position({
            rows: [[0, 'p w']],
            config: { [Module.Electricity]: true }
        }).edit((state) => state.powerLines.push('0,0:0'))
        const plantId = position.building(BuildingType.PowerPlant, '0,0/0')
        position.building(BuildingType.Woodcutter, '1,0/0')
        const wagon = position.transporter('ben', Kind.Wagon, '0,0/0', { cargo: { trunks: 1 } })
        position.edit((state) => {
            for (const player of state.players) player.phase = Phase.Building
        })
        position.endBuilding()
        expect(position.state.machineState).toBe(MachineState.FiringPlants)
        expect(position.state.activePlayerIds).toEqual(['ben'])
        position.table.act('ben', {
            type: ActionType.FirePlant,
            plantId,
            from: wagon,
            good: Good.Trunks
        })
        expect(position.on('1,0/0')).toEqual({ trunks: 2 })
        expect(position.cargo(wagon)).toEqual({})
    })

    it('makes marble where three stones and no marble lie', () => {
        const position = new Position({ rows: [[0, 'r p']], config: { [Module.Art]: true } })
        position.building(BuildingType.Quarry, '0,0/0')
        position.drop('0,0/0', { stone: 3 })
        nextTurn(position)
        expect(position.on('0,0/0')).toEqual({ stone: 3, marble: 1 })
        nextTurn(position)
        expect(position.on('0,0/0')).toEqual({ stone: 4, marble: 1 })
    })

    it('saws before it burns in a city nobody is in', () => {
        const position = new Position({
            rows: [[0, 'c w']],
            config: { [Module.Electricity]: true }
        })
            .drop('0,0/0', { trunks: 1 })
            .edit((state) => {
                state.powerLines.push('0,0:0')
                state.bridges.push('0,0/m0')
            })
        position.building(BuildingType.Sawmill, '0,0/0')
        position.building(BuildingType.PowerPlant, '0,0/0')
        position.building(BuildingType.Woodcutter, '1,0/0')
        const report = nextTurn(position)
        expect(report?.burned).toEqual([{ place: '0,0/0', good: Good.Boards }])
        expect(position.on('0,0/0')).toEqual({ boards: 1 })
        expect(position.on('1,0/0')).toEqual({ trunks: 2 })
    })
})

describe('managers', () => {
    const config = { [Module.Management]: true }

    it('doubles the factories of a tile from the ground without asking', () => {
        const position = new Position({ rows: [[0, 'p p']], config }).drop('0,0/0', {
            manager: 1,
            clay: 7
        })
        position.building(BuildingType.StoneFactory, '0,0/0')
        nextTurn(position)
        expect(position.on('0,0/0')).toEqual({ manager: 1, clay: 1, stone: 12 })
    })

    it('works from a transporter if its owner wants', () => {
        const position = new Position({ ...FIELD, config })
        const mint = position.building(BuildingType.Mint, '0,0/0', { batchesMade: 1 })
        const wagon = position.transporter('ann', Kind.Wagon, '0,0/0', {
            cargo: { manager: 1, fuel: 1 }
        })
        position.drop('0,0/0', { gold: 2 })
        const coin = () =>
            position.table.act('ann', {
                type: ActionType.Produce,
                buildingId: mint,
                good: Good.Coins,
                payment: [from('0,0/0', { gold: 2 }), from(wagon, { fuel: 1 })],
                to: wagon
            })
        expect(() => coin()).toThrow('no more this turn')
        position.table.act('ann', { type: ActionType.UseManager, tile: '0,0' })
        coin()
        expect(position.cargo(wagon)).toEqual({ manager: 1, coins: 1 })
    })
})
