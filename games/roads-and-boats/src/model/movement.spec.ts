import { describe, expect, it } from 'vitest'
import { isMove } from '../actions/transport.js'
import { Good } from '../components/goods.js'
import { Terrain } from '../components/terrain.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { ActionType } from '../definition/actions.js'
import { Position, type Spot } from '../testing/position.js'
import { gainsByBoardingEarly, unloadOptions } from './carrying.js'
import { launchSites, waysOf } from './movement.js'
import { canStillMove } from './movers.js'
import { Phase } from './phases.js'

function reach(position: Position, id: string): string[] {
    return waysOf(position.state, position.find(id))
        .map(({ at }) => (at.dock === undefined ? at.place : `${at.place}@${at.dock}`))
        .toSorted()
}

function move(position: Position, transporterId: string, ...places: string[]) {
    const [playerId] = [position.find(transporterId).playerId]
    position.table.act(playerId, {
        type: ActionType.Move,
        transporterId,
        path: places.map((text) => {
            const [place, dock] = text.split('@')
            return dock === undefined ? { place } : { place, dock: Number(dock) }
        }),
        geese: 0
    })
}

const LINE = { rows: [[0, 'p p p p p p'] as const] }

describe('land transporters', () => {
    it('walks a donkey one tile over open land and two over a road', () => {
        const position = new Position(LINE)
        const donkey = position.transporter('ann', Kind.Donkey, '2,0/0')
        expect(reach(position, donkey)).toEqual(['1,0/0', '3,0/0'])
        position.edit((state) => state.roads.push('2,0:0', '3,0:0', '4,0:0'))
        expect(reach(position, donkey)).toEqual(['1,0/0', '3,0/0', '4,0/0'])
    })

    it('stops a donkey that left the road', () => {
        const position = new Position(LINE)
        const donkey = position.transporter('ann', Kind.Donkey, '0,0/0')
        move(position, donkey, '1,0/0')
        expect(position.find(donkey).trip).toEqual({ steps: 1, ended: true })
        expect(() => move(position, donkey, '2,0/0')).toThrow('finished its trip')
    })

    it('goes on after a stop along a road', () => {
        const position = new Position(LINE).edit((state) => {
            state.roads.push('0,0:0', '1,0:0', '2,0:0', '3,0:0', '4,0:0')
        })
        const wagon = position.transporter('ann', Kind.Wagon, '0,0/0')
        const truck = position.transporter('ann', Kind.Truck, '0,0/0')
        move(position, wagon, '1,0/0')
        expect(reach(position, wagon)).toEqual(['0,0/0', '2,0/0', '3,0/0'])
        move(position, wagon, '2,0/0', '3,0/0')
        expect(reach(position, wagon)).toEqual([])
        expect(reach(position, truck)).toContain('4,0/0')
        expect(reach(position, truck)).not.toContain('5,0/0')
    })

    it('is told with the land it went to, whatever becomes of that land', () => {
        const position = new Position({ rows: [[0, 'p d']] })
        const donkey = position.transporter('ann', Kind.Donkey, '0,0/0')
        move(position, donkey, '1,0/0')
        expect(position.table.last(isMove).metadata?.ground).toBe(Terrain.Desert)
    })

    it('needs a road for a wagon', () => {
        const position = new Position(LINE)
        const wagon = position.transporter('ann', Kind.Wagon, '0,0/0')
        expect(reach(position, wagon)).toEqual([])
    })

    it('crosses a river only over a bridge', () => {
        const position = new Position({ rows: [[0, 'p p14 p']] })
        const donkey = position.transporter('ann', Kind.Donkey, '0,0/0')
        const [bank] = reach(position, donkey)
        move(position, donkey, bank)
        position.edit((state) => delete state.transporter(donkey).trip)
        expect(reach(position, donkey)).toEqual(['0,0/0'])
        position.edit((state) => state.bridges.push(state.land().bridgeSites('1,0')[0].id))
        expect(reach(position, donkey)).toEqual(['0,0/0', '2,0/0'])
    })

    it('passes its own walls and neutral ones only', () => {
        const position = new Position(LINE)
        const donkey = position.transporter('ann', Kind.Donkey, '1,0/0')
        const wall = (ownerId?: string) =>
            position.edit((state) => {
                state.walls = [{ edge: '1,0:0', strength: 1, ...(ownerId ? { ownerId } : {}) }]
            })
        wall('ben')
        expect(reach(position, donkey)).toEqual(['0,0/0'])
        wall('ann')
        expect(reach(position, donkey)).toEqual(['0,0/0', '2,0/0'])
        wall()
        expect(reach(position, donkey)).toEqual(['0,0/0', '2,0/0'])
    })
})

describe('boats', () => {
    const COAST = { rows: [[0, 's s p03 p03 s'] as const] }

    it('docks on either side of a river mouth, or enters the river', () => {
        const position = new Position(COAST)
        const raft = position.transporter('ann', Kind.Raft, '1,0/0')
        const [first, second] = position.state.land().banksAlong('2,0', 3).toSorted()
        expect(reach(position, raft)).toEqual(
            ['0,0/0', `${first}@3`, `${second}@3`, '2,0/r0', '3,0/r0', '4,0/0'].toSorted()
        )
    })

    it('ends its trip as it docks, and leaves by the same side', () => {
        const position = new Position(COAST)
        const raft = position.transporter('ann', Kind.Raft, '1,0/0')
        const [bank] = position.state.land().banksAlong('2,0', 3)
        move(position, raft, `${bank}@3`)
        expect(position.find(raft)).toMatchObject({ dock: 3, trip: { ended: true } })
        position.edit((state) => delete state.transporter(raft).trip)
        expect(reach(position, raft)).toContain('1,0/0')
        expect(reach(position, raft)).not.toContain('3,0/r0@3')
    })

    it('sails out of a river and docks on the same tile from the sea', () => {
        const position = new Position(COAST)
        const raft = position.transporter('ann', Kind.Raft, '3,0/r0')
        const [bank] = position.state.land().banksAlong('3,0', 0)
        move(position, raft, '4,0/0', `${bank}@0`)
        expect(position.find(raft)).toMatchObject({ place: bank, dock: 0 })
    })

    it('keeps out of a coast somebody walled off', () => {
        const position = new Position({ rows: [[0, 's p']] }).edit((state) => {
            state.walls = [{ edge: '0,0:0', strength: 1, ownerId: 'ben' }]
        })
        const raft = position.transporter('ann', Kind.Raft, '0,0/0')
        expect(reach(position, raft)).toEqual([])
    })
})

describe('geese', () => {
    function lead(position: Position, transporterId: string, place: string, geese: number) {
        position.table.act(position.find(transporterId).playerId, {
            type: ActionType.Move,
            transporterId,
            path: [{ place }],
            geese
        })
    }

    it('follows whoever leaves, but not two transporters of one player', () => {
        const position = new Position(LINE).drop('0,0/0', { [Good.Goose]: 3 })
        const first = position.transporter('ann', Kind.Donkey, '0,0/0')
        const second = position.transporter('ann', Kind.Donkey, '1,0/0')
        lead(position, first, '1,0/0', 2)
        expect(position.on('0,0/0')).toEqual({ goose: 1 })
        expect(position.on('1,0/0')).toEqual({ goose: 2 })
        expect(() => lead(position, second, '2,0/0', 1)).toThrow('not that many geese')
    })

    it('follows another player on from there', () => {
        const position = new Position(LINE).drop('0,0/0', { [Good.Goose]: 2 })
        const first = position.transporter('ann', Kind.Donkey, '0,0/0')
        const second = position.transporter('ben', Kind.Donkey, '1,0/0')
        lead(position, first, '1,0/0', 2)
        position.table.act('ann', { type: ActionType.EndPhase, phase: Phase.Movement })
        lead(position, second, '2,0/0', 2)
        expect(position.on('2,0/0')).toEqual({ goose: 2 })
    })

    it('cannot stay behind alone at sea', () => {
        const position = new Position({ rows: [[0, 's s s']] }).drop('0,0/0', { [Good.Goose]: 2 })
        const raft = position.transporter('ann', Kind.Raft, '0,0/0')
        expect(() => lead(position, raft, '1,0/0', 1)).toThrow('cannot stay behind')
        lead(position, raft, '1,0/0', 2)
        expect(position.on('1,0/0')).toEqual({ goose: 2 })
    })
})

describe('goods on the way', () => {
    function hand(position: Position, transporterId: string, from: string, to: string, good: Good) {
        position.table.act(position.find(transporterId).playerId, {
            type: ActionType.MoveGoods,
            transporterId,
            from,
            to,
            goods: [{ good, count: 1 }]
        })
    }

    it('is moved by one transporter of a player in a phase', () => {
        const position = new Position(LINE)
        const first = position.transporter('ann', Kind.Donkey, '0,0/0', {
            cargo: { [Good.Stone]: 1 }
        })
        const second = position.transporter('ann', Kind.Donkey, '1,0/0')
        move(position, first, '1,0/0')
        hand(position, first, first, '1,0/0', Good.Stone)
        hand(position, second, '1,0/0', second, Good.Stone)
        expect(position.cargo(second)).toEqual({ stone: 1 })
        expect(() => move(position, second, '2,0/0')).toThrow('finished its trip')
    })

    it('can be carried on by another player', () => {
        const position = new Position(LINE)
        const first = position.transporter('ann', Kind.Donkey, '0,0/0', {
            cargo: { [Good.Stone]: 1 }
        })
        const second = position.transporter('ben', Kind.Donkey, '1,0/0')
        move(position, first, '1,0/0')
        hand(position, first, first, '1,0/0', Good.Stone)
        position.table.act('ann', { type: ActionType.EndPhase, phase: Phase.Movement })
        hand(position, second, '1,0/0', second, Good.Stone)
        move(position, second, '2,0/0')
        expect(position.find(second).place).toBe('2,0/0')
    })

    it('can be moved again the next turn', () => {
        const position = new Position(LINE)
        const first = position.transporter('ann', Kind.Donkey, '0,0/0', {
            cargo: { [Good.Stone]: 1 }
        })
        move(position, first, '1,0/0')
        position.table.act('ann', { type: ActionType.EndPhase, phase: Phase.Movement })
        position.endBuilding()
        expect(position.find(first).cargo).toEqual([{ good: Good.Stone, count: 1 }])
    })

    it('stays out of the sea and of rivers', () => {
        const position = new Position({ rows: [[0, 's p14']] })
        const raft = position.transporter('ann', Kind.Raft, '0,0/0', { cargo: { [Good.Clay]: 1 } })
        const ferry = position.transporter('ann', Kind.Raft, '1,0/r0', {
            cargo: { [Good.Clay]: 1 }
        })
        expect(() => hand(position, raft, raft, '0,0/0', Good.Clay)).toThrow('at sea')
        expect(() => hand(position, ferry, ferry, '1,0/r0', Good.Clay)).toThrow('in a river')
        hand(position, ferry, ferry, '1,0/1', Good.Clay)
        hand(position, ferry, '1,0/1', '1,0/0', Good.Clay)
        expect(position.on('1,0/0')).toEqual({ clay: 1 })
    })
})

describe('carried transporters', () => {
    it('rides along, and is unloaded at the start of a later movement phase', () => {
        const position = new Position(LINE)
        const carrier = position.transporter('ann', Kind.Donkey, '0,0/0')
        const passenger = position.transporter('ann', Kind.Donkey, '0,0/0')
        const board = { type: ActionType.Board, transporterId: passenger, carrierId: carrier }
        position.table.act('ann', board)
        move(position, carrier, '1,0/0')
        expect(position.find(passenger).place).toBe('1,0/0')
        const unload = {
            type: ActionType.Unload,
            transporterId: passenger,
            at: { place: '1,0/0' }
        }
        expect(() => position.table.act('ann', unload)).toThrow('cannot be unloaded')
        position.edit((state) => {
            for (const transporter of state.transporters) delete transporter.trip
        })
        position.table.act('ann', unload)
        move(position, passenger, '2,0/0')
        expect(position.find(passenger)).toMatchObject({ place: '2,0/0' })
        expect(position.find(passenger).aboard).toBeUndefined()
    })

    it('carries nothing else', () => {
        const position = new Position(LINE)
        const carrier = position.transporter('ann', Kind.Wagon, '0,0/0', {
            cargo: { [Good.Stone]: 1 }
        })
        const passenger = position.transporter('ann', Kind.Donkey, '0,0/0')
        const board = { type: ActionType.Board, transporterId: passenger, carrierId: carrier }
        expect(() => position.table.act('ann', board)).toThrow('Neither may carry')
    })

    it('puts a boat back in the water only', () => {
        const position = new Position({ rows: [[0, 'p p s']] })
        const carrier = position.transporter('ann', Kind.Donkey, '1,0/0')
        const raft = position.transporter('ann', Kind.Raft, '1,0/0', { dock: 0 })
        position.table.act('ann', {
            type: ActionType.Board,
            transporterId: raft,
            carrierId: carrier
        })
        position.edit((state) => {
            for (const transporter of state.transporters) delete transporter.trip
        })
        const unload = (at: object) =>
            position.table.act('ann', { type: ActionType.Unload, transporterId: raft, at })
        expect(() => unload({ place: '1,0/0' })).toThrow('cannot be unloaded')
        unload({ place: '1,0/0', dock: 0 })
        expect(position.find(raft)).toMatchObject({ place: '1,0/0', dock: 0 })
    })
})

describe('boarding before the movement phase', () => {
    type Berth = [kind: Kind, place: string, dock?: number]

    function gains(rows: Spot['rows'], [passenger, carrier]: [Berth, Berth]) {
        const position = new Position({ rows, phase: Phase.Production })
        const [riderId, carrierId] = [passenger, carrier].map(([kind, place, dock]) =>
            position.transporter('ann', kind, place, dock === undefined ? {} : { dock })
        )
        const { state } = position
        return gainsByBoardingEarly(position.find(riderId), position.find(carrierId), state.land())
    }

    it('gets a land transporter across a river, and nowhere else', () => {
        const river: Spot['rows'] = [[0, 'p14']]
        expect(
            gains(river, [
                [Kind.Donkey, '0,0/0'],
                [Kind.Raft, '0,0/r0']
            ])
        ).toBe(true)
        expect(
            gains(river, [
                [Kind.Donkey, '0,0/0'],
                [Kind.Wagon, '0,0/0']
            ])
        ).toBe(false)
        const coast: Spot['rows'] = [[0, 's p']]
        expect(
            gains(coast, [
                [Kind.Donkey, '1,0/0'],
                [Kind.Raft, '1,0/0', 3]
            ])
        ).toBe(false)
    })

    it('gets a boat into other water, on a land transporter or another boat', () => {
        const coasts: Spot['rows'] = [[0, 's p s']]
        const raft: Berth = [Kind.Raft, '1,0/0', 3]
        expect(gains(coasts, [raft, [Kind.Donkey, '1,0/0']])).toBe(true)
        expect(gains(coasts, [raft, [Kind.Rowboat, '1,0/0', 0]])).toBe(true)
        expect(gains(coasts, [raft, [Kind.Rowboat, '1,0/0', 3]])).toBe(false)
    })

    it('has a boat sail from the other coast in the same turn', () => {
        const position = new Position({ rows: [[0, 's p s']], phase: Phase.Production })
        const carrier = position.transporter('ann', Kind.Rowboat, '1,0/0', { dock: 0 })
        const raft = position.transporter('ann', Kind.Raft, '1,0/0', { dock: 3 })
        position.table.act('ann', {
            type: ActionType.Board,
            transporterId: raft,
            carrierId: carrier
        })
        position.edit((state) => (state.getPlayerState('ann').phase = Phase.Movement))
        const at = { place: '1,0/0', dock: 0 }
        position.table.act('ann', { type: ActionType.Unload, transporterId: raft, at })
        move(position, raft, '2,0/0')
        expect(position.find(raft).place).toBe('2,0/0')
    })
})

describe('what is left to move', () => {
    it('is neither who went aboard nor who ended its trip', () => {
        const position = new Position({ rows: [[0, 'p p']] })
        const wagon = position.transporter('ann', Kind.Wagon, '0,0/0')
        const [rider, walker] = [1, 2].map(() => position.transporter('ann', Kind.Donkey, '0,0/0'))
        position.edit((state) => state.roads.push('0,0:0'))
        const left = () =>
            [wagon, rider, walker].filter((id) => canStillMove(position.state, position.find(id)))
        expect(left()).toEqual([wagon, rider, walker])
        position.table.act('ann', {
            type: ActionType.Board,
            transporterId: rider,
            carrierId: wagon
        })
        expect(left()).toEqual([wagon, walker])
        position.edit((state) => state.roads.splice(0))
        expect(left()).toEqual([walker])
        move(position, walker, '1,0/0')
        expect(left()).toEqual([])
    })
})

describe('putting a transporter down', () => {
    function carried(rows: Spot['rows'], carrier: [Kind, string, number?], passenger: Kind) {
        const position = new Position({ rows })
        const [kind, place, dock] = carrier
        const carrierId = position.transporter(
            'ann',
            kind,
            place,
            dock === undefined ? {} : { dock }
        )
        const id = position.transporter('ann', passenger, place)
        position.edit((state) => (state.transporter(id).aboard = carrierId))
        const sites = unloadOptions(position.state, position.find(id))
        return { position, id, sites }
    }

    it('takes on a boat that has moved, and stays where it is', () => {
        const position = new Position({ rows: [[0, 's p p']] })
        const donkey = position.transporter('ann', Kind.Donkey, '1,0/0')
        const raft = position.transporter('ann', Kind.Raft, '0,0/0')
        move(position, raft, '1,0/0@3')
        const board = { type: ActionType.Board, transporterId: raft, carrierId: donkey }
        position.table.act('ann', board)
        expect(position.find(raft)).toMatchObject({ aboard: donkey, place: '1,0/0' })
        expect(() => move(position, donkey, '2,0/0')).toThrow('finished its trip')
    })

    it('leaves a boat on the same shore or in the same river, never at sea', () => {
        const rows = [[0, 's p s']] as const
        const docked = carried(rows, [Kind.Steamer, '1,0/0', 3], Kind.Raft)
        expect(docked.sites).toEqual([{ place: '1,0/0', dock: 3 }])
        expect(carried(rows, [Kind.Steamer, '0,0/0'], Kind.Raft).sites).toEqual([])
        const river = carried([[0, 'p03 p03']], [Kind.Steamer, '0,0/r0'], Kind.Raft)
        expect(river.sites).toEqual([{ place: '0,0/r0' }])
    })

    it('leaves a donkey on a flooded polder, but not in the sea', () => {
        expect(carried([[0, 'o s']], [Kind.Raft, '0,0/0'], Kind.Donkey).sites).toEqual([
            { place: '0,0/0' }
        ])
        expect(carried([[0, 's s']], [Kind.Raft, '0,0/0'], Kind.Donkey).sites).toEqual([])
    })
})

describe('polders', () => {
    it('make a coast to launch from while they are dry', () => {
        const position = new Position({ rows: [[0, 'p o']] }).edit((state) => {
            state.wonder = Array.from({ length: 8 }, () => null)
        })
        expect(position.state.flooded).toBe(false)
        expect(launchSites(position.state, '0,0/0', 'ann')).toEqual([{ place: '0,0/0', dock: 0 }])
    })
})
