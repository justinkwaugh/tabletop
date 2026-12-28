import { describe, expect, it } from 'vitest'
import { isEndPhase } from '../actions/phases.js'
import { isLandPlane, isMove, isTakeTrain, isUnload } from '../actions/transport.js'
import { BuildingType } from '../components/buildings.js'
import { Good, goodsOf } from '../components/goods.js'
import { Module } from '../components/modules.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { Position } from '../testing/position.js'
import { Table } from '../testing/table.js'
import { Phase } from './phases.js'
import { faresFor, trainStops } from './rails.js'
import { holdsShows, showNeeds, showOutlook, worksNeeded } from './shows.js'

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
    const [A, RIVER, SEA] = ['0,0/0', '2,0', '5,0/0']

    function airfield(cargo: Partial<Record<Good, number>> = { gold: 2 }) {
        const position = new Position({ rows: [[0, 'p s p14 p p s']], config })
        position.building(BuildingType.Sawmill, '3,0/0')
        const plane = position.transporter('ann', Kind.Plane, A, { cargo })
        const act = (type: ActionType, rest: Record<string, unknown>) =>
            position.table.act('ann', { type, transporterId: plane, ...rest })
        return {
            position,
            plane: () => position.find(plane),
            fly: (to: string, geese = 0) => act(ActionType.Fly, { to, geese }),
            drop: (to: string, counts: Partial<Record<Good, number>>, geese = 0) =>
                act(ActionType.DropGoods, { to, goods: goodsOf(counts), geese }),
            land: (to: string) => act(ActionType.LandPlane, { to })
        }
    }

    it('flies from tile to tile, drops goods on either bank and lands where it can', () => {
        const { position, plane, fly, drop, land } = airfield()
        position.drop('4,0/0', { goose: 1 })
        expect(() => drop(A, { gold: 1 })).toThrow('in the air')
        fly('3,0')
        expect(() => fly('3,0')).toThrow('already')
        expect(() => land('3,0/0')).toThrow('building')
        expect(() => drop(A, { gold: 1 })).toThrow('not over')
        expect(() => drop('3,0/0', { gold: 3 })).toThrow('not carry')
        expect(() => drop('3,0/0', {})).toThrow('Choose')
        fly(RIVER)
        const [west, east] = position.state.land().banks(RIVER)
        drop(west, { gold: 1 })
        drop(east, { gold: 1 })
        expect([position.on(west), position.on(east)]).toEqual([{ gold: 1 }, { gold: 1 }])
        expect(() => land('4,0/0')).toThrow('geese')
        expect(() => land(`${RIVER}/r0`)).toThrow('cannot land there')
        land(east)
        expect(plane()).toMatchObject({ place: east, trip: { steps: 1, ended: true } })
        expect(plane().flock).toBeUndefined()
        expect(position.table.last(isLandPlane).metadata).toMatchObject({ from: west })
        expect(() => fly('3,0')).toThrow('this turn')
    })

    it('drops nothing at sea, where it may land with all it carries', () => {
        const { position, plane, fly, drop, land } = airfield()
        fly('5,0')
        expect(() => drop(SEA, { gold: 1 })).toThrow('on land')
        land(SEA)
        expect(position.cargo(plane().id)).toEqual({ gold: 2 })
    })

    it('lands at once with nothing to drop', () => {
        const { plane, land } = airfield({})
        land('2,0/0')
        expect(plane()).toMatchObject({ place: '2,0/0', trip: { ended: true } })
    })

    it('takes geese along that can leave on the way', () => {
        const { position, plane, fly, drop, land } = airfield({ goose: 1 })
        position.drop(A, { goose: 3 })
        expect(() => fly('3,0', 4)).toThrow('not that many')
        fly('3,0', 2)
        expect(position.on(A)).toEqual({ goose: 1 })
        expect(() => fly('4,0', 1)).toThrow('takes off')
        expect(() => drop('3,0/0', {}, 3)).toThrow('not carry')
        drop('3,0/0', {}, 1)
        expect(position.on('3,0/0')).toEqual({ goose: 1 })
        expect(() => land(A)).toThrow('geese')
        fly('4,0')
        drop('4,0/0', { goose: 1 })
        expect(() => land('4,0/0')).toThrow('geese')
        land('2,0/0')
        expect(position.on('2,0/0')).toEqual({ goose: 1 })
        expect(position.cargo(plane().id)).toEqual({})
    })

    it('leaves what it drops to the player’s own transporters at once, but not to be moved', () => {
        const { position, plane, fly, drop } = airfield()
        const donkey = position.transporter('ann', Kind.Donkey, '3,0/0')
        fly('3,0')
        const load = (from: string) =>
            position.table.act('ann', {
                type: ActionType.MoveGoods,
                transporterId: donkey,
                from,
                to: donkey,
                goods: goodsOf({ gold: 1 })
            })
        expect(() => load(plane().id)).toThrow('flies')
        drop('3,0/0', { gold: 1 })
        load('3,0/0')
        expect(position.cargo(donkey)).toEqual({ gold: 1 })
        expect(() =>
            position.table.act('ann', {
                type: ActionType.Move,
                transporterId: donkey,
                path: [{ place: '4,0/0' }],
                geese: 0
            })
        ).toThrow('finished its trip')
    })

    it('crashes with all it holds when the phase ends and there is nowhere to land', () => {
        const { position, plane, fly, drop, land } = airfield({ goose: 1, gold: 1 })
        for (const place of ['1,0/0', '2,0/0', '2,0/1', '4,0/0']) position.drop(place, { goose: 1 })
        position.building(BuildingType.Sawmill, '5,0/0')
        const { id } = plane()
        const end = () =>
            position.table.act('ann', { type: ActionType.EndPhase, phase: Phase.Movement })
        fly('3,0')
        fly('0,0')
        expect(end).toThrow('land first')
        drop(A, { goose: 1 })
        expect(() => land(A)).toThrow('geese')
        position.building(BuildingType.Sawmill, '1,0/0')
        end()
        expect(position.table.last(isEndPhase).metadata).toMatchObject({ crashed: 1 })
        expect(position.state.transporters.map((one) => one.id)).not.toContain(id)
        expect(position.on(A)).toEqual({ goose: 1 })
    })

    it('stands on no tile while it is in the air', () => {
        const position = new Position({ rows: [[0, 'p p p']], config, phase: Phase.Production })
        const donkeys = [0, 1].map(() => position.transporter('ann', Kind.Donkey, '2,0/0'))
        const plane = position.transporter('ben', Kind.Plane, A)
        position.edit((state) => (state.getPlayerState('ben').phase = Phase.Movement))
        position.table.act('ben', {
            type: ActionType.Fly,
            transporterId: plane,
            to: '2,0',
            geese: 0
        })
        expect(position.table.player('ann').phase).toBe(Phase.Production)
        position.table.act('ann', { type: ActionType.BreedDonkeys, tile: '2,0' })
        expect(position.state.transportersOf('ann')).toHaveLength(donkeys.length + 1)
    })

    it('has to land before the phase ends, and keeps the others waiting until then', () => {
        const { position, fly, land } = airfield()
        const donkey = position.transporter('ben', Kind.Donkey, '4,0/0')
        position.drop('4,0/0', { clay: 1 })
        const end = { type: ActionType.EndPhase, phase: Phase.Movement }
        const load = () =>
            position.table.act('ben', {
                type: ActionType.MoveGoods,
                transporterId: donkey,
                from: '4,0/0',
                to: donkey,
                goods: goodsOf({ clay: 1 })
            })
        fly('3,0')
        expect(() => position.table.act('ann', end)).toThrow('land first')
        expect(load).toThrow('before you')
        land('2,0/0')
        load()
        position.table.act('ann', end)
        expect(position.cargo(donkey)).toEqual({ clay: 1 })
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
        const outlook = showOutlook(position.state, 'ben', position.state.transporter(caravan))
        position.table.act('ann', {
            type: ActionType.Move,
            transporterId: caravan,
            path: [{ place: '1,0/0' }],
            geese: 0
        })
        const { state, table } = position
        return { state, table, outlook }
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

    it('needs three works at first, one more after each, and none fit after five', () => {
        const after = (...sizes: number[]) => worksNeeded(sizes.map((works) => ({ works })))
        expect([after(), after(3), after(3, 4), after(4), after(5)]).toEqual([
            3,
            4,
            5,
            5,
            undefined
        ])
    })

    it('is possible once for a player at each home of another', () => {
        const { state } = show(three)
        expect(showNeeds(state, 'ben', 'ann')).toBeUndefined()
        expect(showNeeds(state, 'ben', 'cleo')).toBe(4)
        expect(showNeeds(state, 'ann', 'ben')).toBe(3)
        expect(showNeeds(state, 'ann', 'ann')).toBeUndefined()
        expect(holdsShows(state)).toBe(true)
    })

    it('is foreseen as it turns out, for a caravan with too few works too', () => {
        for (const works of [three.slice(1), three]) {
            const { state, outlook } = show(works)
            expect(outlook).toEqual({
                needed: 3,
                hasShown: false,
                counts: state.shows.length === 1
            })
        }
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

    it('lets a player who had finished only answer, and trade on after accepting', () => {
        const { table } = market()
        table.act('ben', { type: ActionType.FinishTrading })
        table.act('ann', offer)
        const back = { ...offer, toId: 'ann', give: goodsOf({ gold: 1 }), take: [] }
        expect(() => table.act('ben', back)).toThrow()
        table.act('ben', { type: ActionType.DeclineTrade, offerId: table.state.offers[0].id })
        expect(table.state.activePlayerIds).toEqual(['ann'])
        table.act('ann', offer)
        table.act('ben', { type: ActionType.AcceptTrade, offerId: table.state.offers[0].id })
        expect(table.state.activePlayerIds).toEqual(['ann', 'ben'])
        table.act('ben', back)
        expect(table.state.offers).toHaveLength(1)
    })

    it('ends the offers of whoever is done, and those whose goods are gone', () => {
        const position = new Position(
            {
                rows: [[0, 'p p p p']],
                homes: ['0,0/0', '2,0/0', '3,0/0'],
                phase: Phase.Building,
                config
            },
            3
        )
            .drop('0,0/0', { gold: 1, boards: 1 })
            .drop('2,0/0', { stone: 1 })
            .drop('3,0/0', { clay: 1 })
        for (const [seat, playerId] of ['ann', 'ben', 'cleo'].entries()) {
            position.transporter(playerId, Kind.Donkey, ['0,0/0', '2,0/0', '3,0/0'][seat])
        }
        position.endBuilding()
        const { table } = position
        const give = (good: Good, toId: string, take: Good) => ({
            type: ActionType.OfferTrade,
            toId,
            give: goodsOf({ [good]: 1 }),
            take: goodsOf({ [take]: 1 })
        })
        table.act('cleo', { type: ActionType.FinishTrading })
        table.act('ann', give(Good.Gold, 'ben', Good.Stone))
        table.act('ann', give(Good.Gold, 'cleo', Good.Clay))
        expect(table.state.activePlayerIds).toContain('cleo')
        table.act('ben', { type: ActionType.AcceptTrade, offerId: table.state.offers[0].id })
        expect(table.state.offers).toEqual([])
        expect(table.state.activePlayerIds).not.toContain('cleo')
        table.act('ann', give(Good.Boards, 'ben', Good.Gold))
        table.act('ann', { type: ActionType.FinishTrading })
        expect(table.state.offers).toEqual([])
        expect(table.state.activePlayerIds).toEqual(['ben'])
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
