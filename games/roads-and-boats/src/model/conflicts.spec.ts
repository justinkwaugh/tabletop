import { describe, expect, it } from 'vitest'
import { BuildingType } from '../components/buildings.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { ActionType } from '../definition/actions.js'
import { Position, from, type Counts } from '../testing/position.js'
import { Phase } from './phases.js'

const AHEAD = 'Somebody ahead of you'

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

    it('hold nobody up who leaves none behind', () => {
        const { position, second, sail } = rafts()
        position.edit((state) => {
            delete state.ground['1,0/0']
        })
        sail(second, '2,0/0')
    })
})
