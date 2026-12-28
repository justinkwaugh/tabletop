import { describe, expect, it } from 'vitest'
import { BuildingType } from '../components/buildings.js'
import { goodsOf } from '../components/goods.js'
import { Module } from '../components/modules.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { ActionType } from '../definition/actions.js'
import { Position, from, type Counts } from '../testing/position.js'
import { Phase } from './phases.js'

const AHEAD = 'Somebody who could play before you'

// Ann comes first and lies at sea, where she could wall the coast off.
function coast(stone: number) {
    const position = new Position({ rows: [[0, 's p p']], phase: Phase.Building })
    const pirate = position.transporter('ann', Kind.Raft, '0,0/0', { cargo: { stone } })
    return { position, pirate }
}
const price: Counts = { boards: 2, stone: 1 }

describe('building from a docked boat', () => {
    const saw = (position: Position, payment: ReturnType<typeof from>[]) =>
        position.table.act('ben', {
            type: ActionType.Build,
            building: BuildingType.Sawmill,
            place: '1,0/0',
            payment
        })

    it('waits for whoever could still put it back to sea', () => {
        const { position, pirate } = coast(3)
        const raft = position.transporter('ben', Kind.Raft, '1,0/0', { cargo: price, dock: 3 })
        const build = () => saw(position, [from(raft, price)])
        expect(() => build()).toThrow(AHEAD)
        position.table.act('ann', {
            type: ActionType.BuildWall,
            edge: '0,0:0',
            from: '0,0/0',
            payment: [from(pirate, { stone: 3 })]
        })
        expect(() => build()).toThrow('no transporter there')
    })

    it('waits for nobody with another transporter ashore that pays', () => {
        const { position } = coast(3)
        const raft = position.transporter('ben', Kind.Raft, '1,0/0', { cargo: price, dock: 3 })
        const donkey = position.transporter('ben', Kind.Donkey, '1,0/0')
        position.drop('1,0/0', { boards: 1, stone: 1 })
        const ground = from('1,0/0', { boards: 1, stone: 1 })
        expect(() => saw(position, [ground, from(raft, { boards: 1 })])).toThrow(AHEAD)
        position.edit((state) =>
            state.transporter(donkey).cargo.push(...from('', { boards: 1 }).goods)
        )
        saw(position, [ground, from(donkey, { boards: 1 })])
        expect(position.state.buildings).toHaveLength(1)
    })
})

describe('a docked boat, while somebody could still put it back to sea,', () => {
    // Ann lies at sea with the stone for a wall, ben has a raft and a donkey at the coast.
    function berth(cargo: Counts = {}) {
        const { position, pirate } = coast(3)
        const raft = position.transporter('ben', Kind.Raft, '1,0/0', { cargo, dock: 3 })
        const donkey = position.transporter('ben', Kind.Donkey, '1,0/0')
        const done = () =>
            position.table.act('ann', { type: ActionType.EndPhase, phase: Phase.Building })
        return { position, pirate, raft, donkey, done }
    }

    it('trades no goods with the shore', () => {
        const { position, raft, donkey, done } = berth({ gold: 1 })
        const unload = (to: string) => () =>
            position.table.act('ben', {
                type: ActionType.MoveGoods,
                transporterId: raft,
                from: raft,
                to,
                goods: goodsOf({ gold: 1 })
            })
        expect(unload('1,0/0')).toThrow(AHEAD)
        expect(unload(donkey)).toThrow(AHEAD)
        done()
        unload(donkey)()
        expect(position.cargo(donkey)).toEqual({ gold: 1 })
    })

    it('takes nobody aboard', () => {
        const { position, raft, donkey, done } = berth()
        const board = () =>
            position.table.act('ben', {
                type: ActionType.Board,
                transporterId: donkey,
                carrierId: raft
            })
        expect(board).toThrow(AHEAD)
        done()
        board()
        expect(position.find(donkey).aboard).toBe(raft)
    })

    it('exchanges nothing with another player ashore', () => {
        const position = new Position({ rows: [[0, 's p p']], phase: Phase.Building }, 3)
        position.transporter('ann', Kind.Raft, '0,0/0', { cargo: { stone: 3 } })
        const raft = position.transporter('ben', Kind.Raft, '1,0/0', {
            cargo: { gold: 1 },
            dock: 3
        })
        const donkey = position.transporter('cleo', Kind.Donkey, '1,0/0')
        const offer = () =>
            position.table.act('ben', {
                type: ActionType.OfferExchange,
                transporterId: raft,
                otherId: donkey,
                handovers: [{ from: raft, to: donkey, goods: goodsOf({ gold: 1 }) }]
            })
        expect(offer).toThrow('first in the order')
        position.table.act('ann', { type: ActionType.EndPhase, phase: Phase.Building })
        offer()
        expect(position.state.exchanges).toHaveLength(1)
    })
})

describe('the only business school of a kind of land', () => {
    function schools(far: string) {
        const position = new Position({
            rows: [[0, `w p p p p ${far}`]],
            phase: Phase.Building,
            config: { [Module.Management]: true }
        })
        position.transporter('ann', Kind.Donkey, '0,0/0', { cargo: { boards: 2 } })
        const donkey = position.transporter('ben', Kind.Donkey, '5,0/0', { cargo: { boards: 2 } })
        const build = () =>
            position.table.act('ben', {
                type: ActionType.Build,
                building: BuildingType.BusinessSchool,
                place: '5,0/0',
                payment: [from(donkey, { boards: 2 })]
            })
        return { position, build }
    }

    it('goes to whoever comes first, wherever they stand', () => {
        const { position, build } = schools('w')
        expect(build).toThrow(AHEAD)
        position.table.act('ben', { type: ActionType.Wait })
        expect(position.table.player('ben').waitingFor).toEqual(['ann'])
        position.table.act('ann', { type: ActionType.EndPhase, phase: Phase.Building })
        build()
        expect(position.state.buildings).toHaveLength(1)
    })

    it('holds nobody up on another kind of land', () => {
        const { position, build } = schools('m')
        build()
        expect(position.state.buildings).toHaveLength(1)
    })
})

describe('what a player could still reach', () => {
    const rows = [[0, 'p p p p p p'] as const]
    const FAR = '5,0/0'

    function loader(position: Position) {
        position.drop(FAR, { gold: 1 })
        const donkey = position.transporter('ben', Kind.Donkey, FAR)
        return () =>
            position.table.act('ben', {
                type: ActionType.MoveGoods,
                transporterId: donkey,
                from: FAR,
                to: donkey,
                goods: goodsOf({ gold: 1 })
            })
    }

    it('leaves out what is carried by one that has moved', () => {
        const position = new Position({ rows, config: { [Module.Planes]: true } })
        const donkey = position.transporter('ann', Kind.Donkey, '0,0/0')
        const plane = position.transporter('ann', Kind.Plane, '0,0/0')
        position.edit((state) => (state.transporter(plane).aboard = donkey))
        const load = loader(position)
        expect(load).toThrow(AHEAD)
        position.table.act('ann', {
            type: ActionType.Move,
            transporterId: donkey,
            path: [{ place: '1,0/0' }],
            geese: 0
        })
        load()
    })

    it('leaves out what a factory cannot make any more', () => {
        const position = new Position({
            rows,
            phase: Phase.Production,
            config: { [Module.Planes]: true }
        })
        const airport = position.building(BuildingType.Airport, '0,0/0', { batchesMade: 0 })
        const donkey = position.transporter('ann', Kind.Donkey, '0,0/0', {
            cargo: { boards: 2, goose: 1 }
        })
        const load = loader(position)
        position.edit((state) => (state.getPlayerState('ben').phase = Phase.Movement))
        expect(load).toThrow(AHEAD)
        position.edit((state) => (state.building(airport).batchesMade = 1))
        load()
        position.edit((state) => (state.transporter(donkey).cargo = []))
    })

    it('counts the railway only with a good to pay for the train', () => {
        const rails = [0, 1, 2, 3, 4].map((column) => `${column},0:0` as const)
        const riding = (fare: Counts) => {
            const position = new Position({ rows, rails })
            position.transporter('ann', Kind.Donkey, '0,0/0', { cargo: fare })
            return loader(position)
        }
        expect(riding({ clay: 1 })).toThrow(AHEAD)
        riding({})()
    })
})

describe('waiting in the building phase', () => {
    const wait = (position: Position) => position.table.act('ben', { type: ActionType.Wait })

    it('is for whoever stands across the line to build', () => {
        const position = new Position({ rows: [[0, 'p p']], phase: Phase.Building })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        const donkey = position.transporter('ben', Kind.Donkey, '1,0/0')
        expect(() => wait(position)).toThrow('nobody to wait for')
        position.edit((state) =>
            state.transporter(donkey).cargo.push(...from('', { stone: 1 }).goods)
        )
        const road = () =>
            position.table.act('ben', {
                type: ActionType.BuildRoad,
                lane: '0,0:0',
                from: '1,0/0',
                payment: [from(donkey, { stone: 1 })]
            })
        expect(road).toThrow(AHEAD)
        wait(position)
        expect(position.state.getPlayerState('ben').waitingFor).toEqual(['ann'])
        position.table.act('ann', { type: ActionType.EndPhase, phase: Phase.Building })
        road()
        expect(position.state.roads).toEqual(['0,0:0'])
    })

    it('is for whoever could put the boat that builds back to sea', () => {
        const { position } = coast(3)
        position.transporter('ben', Kind.Raft, '1,0/0', { cargo: { boards: 3 }, dock: 3 })
        wait(position)
        expect(position.state.getPlayerState('ben').waitingFor).toEqual(['ann'])
    })
})

describe('geese at sea', () => {
    function rafts() {
        const position = new Position({ rows: [[0, 's s s']] }).drop('1,0/0', { goose: 2 })
        const [first, second] = ['ann', 'ben'].map((playerId) =>
            position.transporter(playerId, Kind.Raft, '1,0/0')
        )
        const sail = (transporterId: string, place: string, geese = 0) =>
            position.table.act(position.find(transporterId).playerId, {
                type: ActionType.Move,
                transporterId,
                path: [{ place }],
                geese
            })
        return { position, first, second, sail }
    }

    it('are left to others by whoever is first in the order', () => {
        const { position, first, second, sail } = rafts()
        expect(() => sail(second, '2,0/0')).toThrow(AHEAD)
        sail(first, '0,0/0')
        position.table.act('ann', { type: ActionType.EndPhase, phase: Phase.Movement })
        expect(() => sail(second, '2,0/0')).toThrow('cannot stay behind')
        sail(second, '2,0/0', 2)
    })

    it('are not left to somebody who comes along before their turn', () => {
        const { position, first, second, sail } = rafts()
        position.edit((state) => (state.transporter(second).place = '2,0/0'))
        expect(() => sail(second, '1,0/0')).toThrow(AHEAD)
        expect(() => sail(first, '0,0/0')).toThrow('cannot stay behind')
        sail(first, '0,0/0', 2)
        sail(second, '1,0/0')
    })

    it('hold nobody up who leaves none behind', () => {
        const { position, second, sail } = rafts()
        position.edit((state) => {
            delete state.ground['1,0/0']
        })
        sail(second, '2,0/0')
    })
})
