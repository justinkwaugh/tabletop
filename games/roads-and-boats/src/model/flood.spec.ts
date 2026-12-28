import { beforeEach, describe, expect, it } from 'vitest'
import { isFlee, isSinkLand } from '../actions/flood.js'
import { isEndTurn } from '../actions/turns.js'
import { BuildingType } from '../components/buildings.js'
import { goodsOf } from '../components/goods.js'
import { Module } from '../components/modules.js'
import { Terrain } from '../components/terrain.js'
import { Subject } from '../components/research.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { IRRIGATION_BRICK } from '../components/wonder.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { from, type Counts } from '../testing/position.js'
import { Table } from '../testing/table.js'
import { buildingProblem } from './construction.js'
import { addTransporter } from './fleet.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import { Phase } from './phases.js'
import { addStacks, plain } from './stacks.js'
import type { Position } from './transporter.js'
import { raiseBuilding } from './works.js'

const PASTURE = '-2,4/0'
const NEXT_PASTURE = '-2,5/0'
const MOUNTAIN = '-1,4/0'
const COAST = { place: '3,1/0', dock: 4 }
const SAFE_HOME = '5,3/0'

class Atlantis {
    readonly table = new Table(3, 11, { map: 'atlantis' })

    constructor() {
        this.edit((state) => {
            state.machineState = MachineState.Working
            state.turn = 9
            state.transporters = []
            state.ground = {}
            for (const player of state.players) {
                player.startTurn(Phase.Building)
                player.acceptsOrder = true
                player.home = SAFE_HOME
            }
            state.activePlayerIds = state.players.map(({ playerId }) => playerId)
            state.wonder = Array.from({ length: IRRIGATION_BRICK - 1 }, () => 'ann')
        })
    }

    edit(change: (state: HydratedRoadsAndBoatsGameState) => void): this {
        this.table.edit(change)
        return this
    }

    transporter(playerId: string, kind: Kind, at: Position, cargo: Counts = {}): string {
        let id = ''
        this.edit((state) => {
            const made = addTransporter(state, playerId, kind, at)
            addStacks(made.cargo, goodsOf(cargo))
            id = made.id
        })
        return id
    }

    riseWater(): this {
        const { turn } = this.table.state
        const isWorking = () =>
            this.table.state.turn === turn && this.table.state.machineState === MachineState.Working
        while (isWorking()) {
            const { active } = this.table
            const { phase } = this.table.player(active)
            this.table.act(
                active,
                phase === Phase.Wonder
                    ? { type: ActionType.LetOrderStand }
                    : { type: ActionType.EndPhase, phase, skipWonder: true }
            )
        }
        return this
    }

    get state(): HydratedRoadsAndBoatsGameState {
        return this.table.hydrated
    }

    get asked(): string | undefined {
        return this.table.state.machineState === MachineState.Fleeing
            ? this.table.active
            : undefined
    }

    get report() {
        return this.table.last(isSinkLand).metadata
    }
}

describe('the pastures of Atlantis', () => {
    let atlantis: Atlantis

    beforeEach(() => {
        atlantis = new Atlantis()
    })

    it('sink when the deserts turn green, and the turn goes on', () => {
        atlantis.transporter('ann', Kind.Donkey, { place: SAFE_HOME })
        atlantis.riseWater()
        const { state } = atlantis
        expect(state.turn).toBe(10)
        const land = state.land()
        expect(land.terrain('-2,4')).toBe(Terrain.Sea)
        expect(land.terrain('0,4')).toBe(Terrain.Pasture)
        expect(land.isDry('0,4')).toBe(true)
        expect(atlantis.report).toEqual({ transporters: [], goods: [], buildings: [] })
    })

    it('leave a land transporter one step to safety, a wagon only by road', () => {
        const donkey = atlantis.transporter('ann', Kind.Donkey, { place: PASTURE }, { clay: 1 })
        const wagon = atlantis.transporter('ann', Kind.Wagon, { place: PASTURE })
        atlantis.riseWater()
        expect(atlantis.asked).toBe('ann')
        const flee = (transporterId: string, place: string) =>
            atlantis.table.act('ann', { type: ActionType.Flee, transporterId, to: { place } })
        expect(() => flee(donkey, NEXT_PASTURE)).toThrow('cannot flee there')
        expect(() => flee(wagon, MOUNTAIN)).toThrow('cannot flee there')
        flee(donkey, MOUNTAIN)
        const { state } = atlantis
        expect(state.transporter(donkey).place).toBe(MOUNTAIN)
        expect(plain(state.transporter(donkey).cargo)).toEqual([{ good: 'clay', count: 1 }])
        expect(atlantis.report?.transporters).toEqual([{ playerId: 'ann', kind: Kind.Wagon }])
    })

    it('are asked for player by player, and only of those with something to save', () => {
        atlantis.transporter('ben', Kind.Donkey, { place: PASTURE })
        atlantis.transporter('cleo', Kind.Donkey, { place: PASTURE })
        atlantis.riseWater()
        expect(atlantis.asked).toBe('ben')
        atlantis.table.act('ben', { type: ActionType.FinishFleeing })
        expect(atlantis.asked).toBe('cleo')
        atlantis.table.act('cleo', { type: ActionType.FinishFleeing })
        expect(atlantis.report?.transporters).toHaveLength(2)
        expect(atlantis.state.transporters).toEqual([])
    })

    it('let a boat take a transporter in, and the boat floats on', () => {
        const wagon = atlantis.transporter('ann', Kind.Wagon, { place: COAST.place })
        const raft = atlantis.transporter('ann', Kind.Raft, COAST)
        atlantis.riseWater()
        const board = { type: ActionType.Board, transporterId: wagon, carrierId: raft }
        atlantis.table.act('ann', board)
        const { state } = atlantis
        expect(state.transporter(wagon)).toMatchObject({ aboard: raft, place: COAST.place })
        expect(state.transporter(raft).dock).toBeUndefined()
        expect(atlantis.report?.transporters).toEqual([])
    })

    it('swallow the goods that nobody takes at once', () => {
        const donkey = atlantis.transporter('ann', Kind.Donkey, { place: PASTURE })
        atlantis.edit((state) => state.drop(PASTURE, goodsOf({ gold: 1, trunks: 2 })))
        atlantis.riseWater()
        atlantis.table.act('ann', {
            type: ActionType.MoveGoods,
            transporterId: donkey,
            from: PASTURE,
            to: donkey,
            goods: goodsOf({ gold: 1 })
        })
        atlantis.table.act('ann', {
            type: ActionType.Flee,
            transporterId: donkey,
            to: { place: MOUNTAIN }
        })
        expect(plain(atlantis.state.transporter(donkey).cargo)).toEqual(goodsOf({ gold: 1 }))
        expect(atlantis.report?.goods).toEqual(goodsOf({ trunks: 2 }))
        expect(atlantis.state.ground).toEqual({})
    })

    it('ask whoever could swap a full load, or empty what goes down', () => {
        const steamer = atlantis.transporter('ann', Kind.Steamer, COAST, { trunks: 8 })
        atlantis.edit((state) => state.drop(COAST.place, goodsOf({ gold: 3 })))
        const plane = atlantis.transporter('ben', Kind.Plane, { place: PASTURE })
        const wagon = atlantis.transporter('ben', Kind.Wagon, { place: PASTURE }, { gold: 1 })
        atlantis.riseWater()
        const load = (playerId: string, transporterId: string, from: string, to: string) =>
            atlantis.table.act(playerId, {
                type: ActionType.MoveGoods,
                transporterId,
                from,
                to,
                goods: goodsOf(from === steamer ? { trunks: 1 } : { gold: 1 })
            })
        expect(atlantis.asked).toBe('ann')
        load('ann', steamer, steamer, COAST.place)
        load('ann', steamer, COAST.place, steamer)
        atlantis.table.act('ann', { type: ActionType.FinishFleeing })
        expect(atlantis.asked).toBe('ben')
        load('ben', plane, wagon, plane)
        expect(atlantis.asked).toBeUndefined()
        const { state } = atlantis
        expect(plain(state.transporter(steamer).cargo)).toEqual(goodsOf({ trunks: 7, gold: 1 }))
        expect(plain(state.transporter(plane).cargo)).toEqual(goodsOf({ gold: 1 }))
        expect(atlantis.report?.transporters).toEqual([{ playerId: 'ben', kind: Kind.Wagon }])
    })

    it('send a caravan that flees to a rival into its show', () => {
        atlantis.edit((state) => {
            state.getPlayerState('ben').home = MOUNTAIN
            state.roads = state
                .land()
                .lanes('-2,4')
                .flatMap(({ id, to }) => (to === MOUNTAIN ? [id] : []))
        })
        const art = { carving: 1, ring: 1, sketch: 1 }
        const caravan = atlantis.transporter('ann', Kind.Caravan, { place: PASTURE }, art)
        atlantis.riseWater()
        atlantis.table.act('ann', {
            type: ActionType.Flee,
            transporterId: caravan,
            to: { place: MOUNTAIN }
        })
        const { state } = atlantis
        expect(state.shows).toEqual([{ hostId: 'ben', playerId: 'ann', works: 3 }])
        expect(state.transporters).toEqual([])
        expect(atlantis.table.last(isFlee).metadata?.show?.counts).toBe(true)
    })

    it('take buildings and roads down, but not a wall towards other land', () => {
        atlantis.edit((state) => {
            raiseBuilding(state, BuildingType.Sawmill, PASTURE, {})
            raiseBuilding(state, BuildingType.Quarry, MOUNTAIN, {})
            const lanes = state.land().lanes('-2,4')
            const towards = (tile: string) => lanes.find(({ to }) => to === tile)?.edge ?? ''
            state.roads = [towards(MOUNTAIN), towards(NEXT_PASTURE)]
            state.powerLines = [towards(MOUNTAIN)]
            state.walls = [MOUNTAIN, NEXT_PASTURE].map((tile) => ({
                edge: towards(tile),
                ownerId: 'ann',
                strength: 1
            }))
        })
        atlantis.riseWater()
        const { state } = atlantis
        expect(atlantis.report?.buildings).toEqual([BuildingType.Sawmill])
        expect(state.buildings.map(({ type }) => type)).toEqual([BuildingType.Quarry])
        expect(state.roads).toEqual([])
        expect(state.powerLines).toHaveLength(1)
        expect(state.walls).toHaveLength(1)
    })

    it('let a flooded home follow a transporter to dry land', () => {
        atlantis.edit((state) => (state.getPlayerState('ann').home = PASTURE))
        const donkey = atlantis.transporter('ann', Kind.Donkey, { place: PASTURE })
        atlantis.riseWater()
        const move = { type: ActionType.MoveHome, to: MOUNTAIN }
        expect(() => atlantis.table.act('ann', move)).toThrow('cannot move there')
        atlantis.table.act('ann', {
            type: ActionType.Flee,
            transporterId: donkey,
            to: { place: MOUNTAIN }
        })
        expect(atlantis.asked).toBe('ann')
        atlantis.table.act('ann', move)
        expect(atlantis.table.player('ann').home).toBe(MOUNTAIN)
        expect(atlantis.asked).toBeUndefined()
    })

    it('go on with the wonder after a brick somebody bought', () => {
        atlantis.edit((state) => {
            const home = '3,2/0'
            state.getPlayerState('ann').home = home
            state.drop(home, goodsOf({ stone: 5 }))
        })
        atlantis.transporter('ann', Kind.Donkey, { place: '3,2/0' })
        atlantis.transporter('ben', Kind.Donkey, { place: PASTURE })
        atlantis.edit((state) => (state.getPlayerState('ann').skipsWonder = false))
        while (atlantis.table.state.machineState === MachineState.Working) {
            const { active } = atlantis.table
            const { phase } = atlantis.table.player(active)
            atlantis.table.act(
                active,
                phase === Phase.Wonder
                    ? { type: ActionType.LetOrderStand }
                    : { type: ActionType.EndPhase, phase }
            )
        }
        atlantis.table.act('ann', {
            type: ActionType.BuyBrick,
            payment: [from('3,2/0', { stone: 2 })]
        })
        expect(atlantis.asked).toBe('ben')
        atlantis.table.act('ben', { type: ActionType.FinishFleeing })
        expect(atlantis.table.state.machineState).toBe(MachineState.BuildingWonder)
        expect(atlantis.table.active).toBe('ann')
        atlantis.table.act('ann', { type: ActionType.PassWonder })
        expect(atlantis.table.last(isEndTurn).metadata?.turn).toBe(9)
    })

    it('give nobody a second turn at the wonder', () => {
        const home = '3,2/0'
        atlantis.edit((state) => {
            state.getPlayerState('ann').home = PASTURE
            state.getPlayerState('ben').home = home
            state.drop(home, goodsOf({ stone: 9 }))
            state.drop(MOUNTAIN, goodsOf({ stone: 5 }))
        })
        atlantis.transporter('ann', Kind.Donkey, { place: MOUNTAIN })
        atlantis.transporter('ben', Kind.Donkey, { place: home })
        const { table } = atlantis
        for (const { playerId } of table.hydrated.inOrder()) {
            if (table.player(playerId).phase !== Phase.Building) continue
            table.act(playerId, { type: ActionType.EndPhase, phase: Phase.Building })
        }
        expect(table.active).toBe('ben')
        table.act('ben', { type: ActionType.BuyBrick, payment: [from(home, { stone: 2 })] })
        expect(atlantis.asked).toBe('ann')
        table.act('ann', { type: ActionType.MoveHome, to: MOUNTAIN })
        expect(table.state.machineState).toBe(MachineState.BuildingWonder)
        expect(table.active).toBe('ben')
    })

    it('hold no oil, but pearls', () => {
        const raft = atlantis.transporter('ann', Kind.Raft, COAST, { boards: 3 })
        atlantis.edit((state) => {
            state.getPlayerState('ann').research = [Subject.OilRigs]
            state.modules = [Module.Art]
        })
        atlantis.riseWater()
        const { state } = atlantis
        const { place } = state.transporter(raft)
        expect(state.land().terrain('3,1')).toBe(Terrain.Sea)
        const problem = (type: BuildingType) => buildingProblem(state, 'ann', type, place)
        expect(problem(BuildingType.OilRig)).toBe('There is no oil here')
        expect(problem(BuildingType.PearlFishery)).toBeUndefined()
    })
})
