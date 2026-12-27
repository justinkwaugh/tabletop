import { describe, expect, it } from 'vitest'
import { isFly, isMove, isTakeTrain, isUnload } from '../actions/transport.js'
import { BuildingType } from '../components/buildings.js'
import { Good, goodsOf } from '../components/goods.js'
import { Module } from '../components/modules.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { Position } from '../testing/position.js'
import { Table } from '../testing/table.js'
import { landingPlaces } from './flight.js'
import { Phase } from './phases.js'
import { faresFor, trainStops } from './rails.js'

describe('trains', () => {
    function railway(steam = 'p p s p') {
        const rails = ['0,0:0', '1,0:0', '2,0:0']
        return new Position({ rows: [[0, steam]], rails }).drop('0,0/0', { boards: 1, goose: 2 })
    }
    const ride = (transporterId: string, to: object, fare: object, geese = 0) => ({
        type: ActionType.TakeTrain,
        transporterId,
        to,
        fare,
        geese
    })

    it('goes any distance for one good, and that is the whole move', () => {
        const position = railway()
        const donkey = position.transporter('ann', Kind.Donkey, '0,0/0')
        const stops = trainStops(position.state, position.find(donkey))
        expect(stops.map(({ place }) => place)).toEqual(['1,0/0', '3,0/0'])
        const fare = { from: '0,0/0', good: Good.Boards }
        position.table.act('ann', ride(donkey, { place: '3,0/0' }, fare, 2))
        expect(position.on('0,0/0')).toEqual({})
        expect(position.on('3,0/0')).toEqual({ goose: 2 })
        expect(position.table.last(isTakeTrain).metadata).toMatchObject({ from: '0,0/0' })
        const back = { type: ActionType.Move, transporterId: donkey, geese: 0 }
        expect(() => position.table.act('ann', { ...back, path: [{ place: '1,0/0' }] })).toThrow()
    })

    it('lets boats off at sea only', () => {
        const position = railway('s p s p')
        const raft = position.transporter('ann', Kind.Raft, '0,0/0', { cargo: { stone: 1 } })
        const stops = trainStops(position.state, position.find(raft))
        expect(stops).toContainEqual({ place: '2,0/0' })
        expect(stops).not.toContainEqual({ place: '3,0/0' })
    })

    it('takes no fare that arrived this turn', () => {
        const position = railway()
        const wagon = position.transporter('ann', Kind.Wagon, '0,0/0', { cargo: { stone: 1 } })
        position.edit((state) => {
            for (const stack of state.goodsAt('0,0/0'))
                stack.movedBy = [{ playerId: 'ann', transporterId: wagon }]
        })
        expect(faresFor(position.state, position.find(wagon))).toEqual([
            { from: wagon, goods: goodsOf({ stone: 1 }) }
        ])
    })

    it('takes no fare that somebody brought before they finished moving', () => {
        const rails = ['1,0:0', '2,0:0']
        const position = new Position({ rows: [[0, 'p p p p']], rails })
        const bringer = position.transporter('ann', Kind.Donkey, '0,0/0', { cargo: { clay: 1 } })
        const rider = position.transporter('ben', Kind.Donkey, '1,0/0')
        const goods = goodsOf({ clay: 1 })
        const path = [{ place: '1,0/0' }]
        const { table } = position
        table.act('ann', { type: ActionType.Move, transporterId: bringer, path, geese: 0 })
        table.act('ann', {
            type: ActionType.MoveGoods,
            transporterId: bringer,
            from: bringer,
            to: '1,0/0',
            goods
        })
        table.act('ann', { type: ActionType.EndPhase, phase: Phase.Movement })
        const fare = { from: '1,0/0', good: Good.Clay }
        expect(() => table.act('ben', ride(rider, { place: '3,0/0' }, fare))).toThrow('fare')
    })

    it('takes a boat to another shore of its own tile', () => {
        const position = new Position({ rows: [[0, 's p s']], rails: ['1,0/0'] })
        const raft = position.transporter('ann', Kind.Raft, '1,0/0', {
            dock: 3,
            cargo: { stone: 1 }
        })
        const across = { place: '1,0/0', dock: 0 }
        expect(trainStops(position.state, position.find(raft))).toEqual([across])
        position.table.act('ann', ride(raft, across, { from: raft, good: Good.Stone }))
        expect(position.find(raft)).toMatchObject(across)
        expect(position.cargo(raft)).toEqual({})
    })
})

describe('planes', () => {
    const config = { [Module.Planes]: true }

    it('drops goods on the way and lands away from buildings and geese', () => {
        const position = new Position({ rows: [[0, 'p s p p p s']], config }).drop('4,0/0', {
            goose: 1
        })
        position.building(BuildingType.Sawmill, '3,0/0')
        const airport = position.building(BuildingType.Airport, '0,0/0')
        const plane = position.transporter('ann', Kind.Plane, '0,0/0', { cargo: { gold: 2 } })
        expect(airport).toBeDefined()
        expect(landingPlaces(position.state)).toEqual(['0,0/0', '1,0/0', '2,0/0', '5,0/0'])
        const flight = (to: string, dropAt: string, gold = 1) => ({
            type: ActionType.Fly,
            transporterId: plane,
            to,
            drops: [{ place: dropAt, goods: goodsOf({ gold }) }],
            geese: 0
        })
        expect(() => position.table.act('ann', flight('3,0/0', '4,0/0'))).toThrow('building')
        expect(() => position.table.act('ann', flight('4,0/0', '3,0/0'))).toThrow('geese')
        expect(() => position.table.act('ann', flight('2,0/0', '1,0/0'))).toThrow('on land')
        expect(() => position.table.act('ann', flight('2,0/0', '3,0/0', 3))).toThrow('not carry')
        position.table.act('ann', flight('2,0/0', '3,0/0'))
        expect(position.on('3,0/0')).toEqual({ gold: 1 })
        expect(position.cargo(plane)).toEqual({ gold: 1 })
        expect(position.table.last(isFly).metadata).toMatchObject({ from: '0,0/0' })
        expect(() => position.table.act('ann', flight('1,0/0', '3,0/0'))).toThrow('this turn')
    })
})

describe('exhibitions', () => {
    const config = { [Module.Art]: true }

    function show(
        works: Good[],
        shows: { hostId: string; playerId: string; works: number }[] = []
    ) {
        const position = new Position({
            rows: [[0, 'p p']],
            homes: ['0,0/0', '1,0/0'],
            config
        })
        const caravan = position.transporter('ann', Kind.Caravan, '0,0/0', {
            cargo: Object.fromEntries(works.map((good) => [good, 1]))
        })
        position.edit((state) => {
            state.roads.push('0,0:0')
            state.shows = shows
        })
        position.table.act('ann', {
            type: ActionType.Move,
            transporterId: caravan,
            path: [{ place: '1,0/0' }],
            geese: 0
        })
        return position
    }
    const three = [Good.Carving, Good.Ring, Good.Sketch]

    it('counts with three works at a home where nobody showed more', () => {
        const position = show(three)
        expect(position.state.shows).toEqual([{ hostId: 'ben', playerId: 'ann', works: 3 }])
        expect(position.state.transporters).toEqual([])
        expect(position.table.last(isMove).metadata?.show).toEqual({
            hostId: 'ben',
            works: 3,
            counts: true
        })
    })

    it('is lost without effect if it is too small or not better', () => {
        expect(show(three.slice(1)).state.shows).toEqual([])
        const earlier = [{ hostId: 'ben', playerId: 'cleo', works: 3 }]
        expect(show(three, earlier).state.shows).toEqual(earlier)
        expect(show(three, earlier).state.transporters).toEqual([])
    })

    it('opens where a caravan is put down as well', () => {
        const position = new Position({
            rows: [[0, 'p p14']],
            homes: ['0,0/0', '1,0/0'],
            config
        })
        const raft = position.transporter('ann', Kind.Raft, '1,0/r0')
        const caravan = position.transporter('ann', Kind.Caravan, '1,0/r0', {
            cargo: { carving: 1, ring: 1, sketch: 1 }
        })
        position.edit((state) => (state.transporter(caravan).aboard = raft))
        position.table.act('ann', {
            type: ActionType.Unload,
            transporterId: caravan,
            at: { place: '1,0/0' }
        })
        expect(position.state.shows).toEqual([{ hostId: 'ben', playerId: 'ann', works: 3 }])
        expect(position.state.transporters.map(({ id }) => id)).toEqual([raft])
        expect(position.table.last(isUnload).metadata?.show).toMatchObject({ counts: true })
    })
})

describe('carrying a transporter', () => {
    it('takes an empty one aboard, and lets it off at the start of a later move', () => {
        const position = new Position({ rows: [[0, 's p']], phase: Phase.Building })
        const raft = position.transporter('ann', Kind.Raft, '1,0/0', { dock: 3 })
        const donkey = position.transporter('ann', Kind.Donkey, '1,0/0')
        position.table.act('ann', {
            type: ActionType.Board,
            transporterId: donkey,
            carrierId: raft
        })
        expect(position.find(donkey)).toMatchObject({ aboard: raft, place: '1,0/0' })
        position.edit((state) => {
            for (const player of state.players) player.phase = Phase.Movement
        })
        const unload = { type: ActionType.Unload, transporterId: donkey, at: { place: '1,0/0' } }
        position.table.act('ann', unload)
        expect(position.find(donkey).aboard).toBeUndefined()
        expect(() => position.table.act('ann', unload)).toThrow('not being carried')
    })
})

describe('trading', () => {
    const config = { [Module.Trade]: true }

    function market() {
        const position = new Position({
            rows: [[0, 'p p p']],
            homes: ['0,0/0', '2,0/0'],
            phase: Phase.Building,
            config
        })
            .drop('0,0/0', { boards: 1 })
            .drop('2,0/0', { gold: 1 })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        position.transporter('ben', Kind.Donkey, '2,0/0', { cargo: { stone: 1 } })
        position.endBuilding()
        expect(position.state.machineState).toBe(MachineState.Trading)
        return position
    }
    const offer = {
        type: ActionType.OfferTrade,
        toId: 'ben',
        give: goodsOf({ boards: 1 }),
        take: goodsOf({ stone: 1 })
    }

    it('swaps goods between the two homes', () => {
        const position = market()
        const { table } = position
        expect(() => table.act('ann', { ...offer, take: goodsOf({ coins: 1 }) })).toThrow(
            'not at their home'
        )
        table.act('ann', offer)
        const [{ id: offerId }] = table.state.offers
        expect(() => table.act('ann', { type: ActionType.AcceptTrade, offerId })).toThrow(
            'not for you'
        )
        table.act('ben', { type: ActionType.AcceptTrade, offerId })
        expect(position.on('0,0/0')).toEqual({ stone: 1 })
        expect(position.on('2,0/0')).toEqual({ boards: 1, gold: 1 })
        expect(table.state.offers).toEqual([])
    })

    it('calls back whoever had finished', () => {
        const { table } = market()
        table.act('ben', { type: ActionType.FinishTrading })
        table.act('ann', offer)
        expect(table.state.activePlayerIds).toContain('ben')
        const [{ id: offerId }] = table.state.offers
        table.act('ben', { type: ActionType.DeclineTrade, offerId })
        table.act('ann', offer)
        table.act('ann', { type: ActionType.WithdrawTrade, offerId: table.state.offers[0].id })
        for (const playerId of [...table.state.activePlayerIds]) {
            table.act(playerId, { type: ActionType.FinishTrading })
        }
        expect(table.state.machineState).not.toBe(MachineState.Trading)
    })

    it('lets the new owner load goods at home, a plane too, whoever stands there', () => {
        const position = market()
        const { table } = position
        position.transporter('ann', Kind.Donkey, '2,0/0')
        const plane = position.transporter('ben', Kind.Plane, '2,0/0')
        const load = (transporterId: string, good: Good) =>
            table.act('ben', {
                type: ActionType.MoveGoods,
                transporterId,
                from: '2,0/0',
                to: transporterId,
                goods: goodsOf({ [good]: 1 })
            })
        load(plane, Good.Gold)
        expect(position.cargo(plane)).toEqual({ gold: 1 })
    })
})

describe('Jumpstart', () => {
    it('fills a lot for every player, and sells them for debts', () => {
        const table = new Table(3, 11, { [Module.Jumpstart]: true })
        expect(table.state.machineState).toBe(MachineState.Auctioning)
        for (let count = 0; count < 15; count++) {
            expect(table.active).toBe(['ann', 'ben', 'cleo'][count % 3])
            const good = count % 3 === 0 ? Good.Boards : Good.Stone
            const { id: lotId } = table.state.lots[count % 3]
            table.act(table.active, { type: ActionType.AddToLot, lotId, good })
        }
        expect(table.state.lots[0].goods).toEqual(goodsOf({ boards: 5 }))
        const bid = (playerId: string, lot: number, price: number) =>
            table.act(playerId, { type: ActionType.Bid, lotId: table.state.lots[lot].id, price })
        bid('ann', 0, 0)
        expect(() => bid('ben', 0, 0)).toThrow('too low')
        expect(() => bid('ben', 0, 7)).toThrow('steps of five')
        bid('ben', 0, 10)
        expect(table.active).toBe('cleo')
        bid('cleo', 1, 0)
        expect(table.active).toBe('ann')
        bid('ann', 2, 5)
        expect(table.state.machineState).toBe(MachineState.ChoosingHomes)
        expect(table.state.players.map(({ playerId, debt }) => [playerId, debt])).toEqual([
            ['ann', 5],
            ['ben', 10],
            ['cleo', 0]
        ])
    })

    it('is not held with fewer than three players', () => {
        const table = new Table(2, 11, { [Module.Jumpstart]: true })
        expect(table.state.machineState).toBe(MachineState.ChoosingHomes)
        expect(table.state.modules).toEqual([])
    })
})
