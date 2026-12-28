import { assertExists } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { BuildingType } from '../components/buildings.js'
import { Good, goodsOf } from '../components/goods.js'
import { Module } from '../components/modules.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { ActionType } from '../definition/actions.js'
import { RoadsAndBoatsGameExploration } from '../definition/exploration.js'
import { MachineState } from '../definition/states.js'
import { Position, from, type Spot } from '../testing/position.js'
import { SEATS, Table, engine } from '../testing/table.js'
import { blockers } from './conflicts.js'
import { playersToAct } from './order.js'
import { Phase } from './phases.js'

const { Production, Movement, Building } = Phase

function around(spot: Spot, seats = 2): Position {
    return new Position({ ...spot, hotseat: true }, seats)
}

// Has the players act whose turn it is, now that everything stands where it should.
function start(position: Position): Position {
    return position.edit((state) => (state.activePlayerIds = playersToAct(state)))
}

function possible({ table }: Position, playerId: string): string[] {
    return engine.getValidActionTypesForPlayer(table.game, table.state, playerId)
}

const step = (transporterId: string, place: string) => ({
    type: ActionType.Move,
    transporterId,
    path: [{ place }],
    geese: 0
})
const end = (phase: Phase) => ({ type: ActionType.EndPhase, phase })

describe('players at one screen', () => {
    it('go through each phase in the order of play before the next begins', () => {
        const position = around({ rows: [[0, 'p p p p p p']], phase: Production }, 3)
        for (const [seat, playerId] of ['ann', 'ben', 'cleo'].entries()) {
            const place = `${seat * 2},0/0`
            position.transporter(playerId, Kind.Donkey, place)
            position.building(BuildingType.Sawmill, place, { batchesMade: 0 })
            position.drop(place, { trunks: 2, boards: 3, stone: 1 })
        }
        position.edit((state) => (state.turnManager.turnOrder = ['cleo', 'ann', 'ben']))
        start(position)
        const { table } = position
        const turns: string[] = []
        while (table.state.machineState === MachineState.Working && table.state.turn === 1) {
            expect(table.state.activePlayerIds).toHaveLength(1)
            const { active } = table
            const { phase } = table.player(active)
            if (phase === Phase.Wonder) break
            turns.push(`${active} ${phase}`)
            table.act(active, end(phase))
        }
        expect(turns).toEqual(
            [Production, Movement, Building].flatMap((phase) =>
                ['cleo', 'ann', 'ben'].map((playerId) => `${playerId} ${phase}`)
            )
        )
    })

    it('wait for nobody, and cannot act before their turn', () => {
        const position = around({ rows: [[0, 'p p p']] }).drop('1,0/0', { boards: 1 })
        const ann = position.transporter('ann', Kind.Donkey, '0,0/0')
        const ben = position.transporter('ben', Kind.Donkey, '2,0/0')
        position.edit((state) => {
            for (const player of state.players) player.startPhase(player.phase)
        })
        start(position)
        const { table } = position
        expect(blockers(position.state, 'ann', ['0,0', '1,0'])).toEqual([])
        expect(possible(position, 'ann')).not.toContain(ActionType.Wait)
        expect(possible(position, 'ben')).toEqual([])
        expect(() => table.act('ben', step(ben, '1,0/0'))).toThrow('not an active player')
        table.act('ann', step(ann, '1,0/0'))
        table.act('ann', {
            type: ActionType.MoveGoods,
            transporterId: ann,
            from: '1,0/0',
            to: ann,
            goods: goodsOf({ boards: 1 })
        })
        expect(position.cargo(ann)).toEqual({ boards: 1 })
        expect(table.processed.every(({ simultaneousGroupId }) => !simultaneousGroupId)).toBe(true)
    })

    it('skips a player with nothing to do only when it is their turn', () => {
        const position = around({ rows: [[0, 'p p']], phase: Production })
        const sawmill = position.building(BuildingType.Sawmill, '0,0/0', { batchesMade: 0 })
        const ann = position.transporter('ann', Kind.Wagon, '0,0/0', { cargo: { trunks: 3 } })
        const ben = position.transporter('ben', Kind.Donkey, '0,0/0')
        start(position)
        const { table } = position
        table.act('ann', {
            type: ActionType.Produce,
            buildingId: sawmill,
            good: Good.Boards,
            payment: [from(ann, { trunks: 1 })],
            to: ann
        })
        expect(table.player('ben').phase).toBe(Production)
        table.act('ann', {
            type: ActionType.OfferExchange,
            transporterId: ann,
            otherId: ben,
            handovers: [{ from: ann, to: ben, goods: goodsOf({ trunks: 1 }) }]
        })
        table.act('ben', {
            type: ActionType.AcceptExchange,
            exchangeId: table.state.exchanges[0].id
        })
        table.act('ann', end(Production))
        expect(table.active).toBe('ben')
        expect(table.player('ben').phase).toBe(Production)
    })

    it('ask each other for an exchange, and go on where they were', () => {
        const position = around({ rows: [[0, 'p p p']] })
        const ann = position.transporter('ann', Kind.Donkey, '0,0/0', { cargo: { boards: 1 } })
        const ben = position.transporter('ben', Kind.Donkey, '0,0/0')
        start(position)
        const { table } = position
        table.act('ann', {
            type: ActionType.OfferExchange,
            transporterId: ann,
            otherId: ben,
            handovers: [{ from: ann, to: ben, goods: goodsOf({ boards: 1 }) }]
        })
        expect(table.state.activePlayerIds).toEqual(['ben'])
        expect(possible(position, 'ben').toSorted()).toEqual([
            ActionType.AcceptExchange,
            ActionType.DeclineExchange
        ])
        expect(() => table.act('ben', step(ben, '1,0/0'))).toThrow()
        expect(() => table.act('ben', end(Movement))).toThrow()
        table.act('ben', {
            type: ActionType.AcceptExchange,
            exchangeId: table.state.exchanges[0].id
        })
        expect(position.cargo(ben)).toEqual({ boards: 1 })
        expect(table.state.activePlayerIds).toEqual(['ann'])
        table.act('ann', step(ann, '1,0/0'))
        table.act('ann', end(Movement))
        expect(table.state.activePlayerIds).toEqual(['ben'])
        table.act('ben', step(ben, '1,0/0'))
        expect(position.find(ben).place).toBe('1,0/0')
    })

    it('set a new order before a phase, and follow it', () => {
        const position = around({ rows: [[0, 'p p p p p p']] })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        const ben = position.transporter('ben', Kind.Donkey, '4,0/0')
        position.edit((state) => {
            state.temple = ['ben', 'ann']
            for (const player of state.players) player.startPhase(player.phase)
        })
        start(position)
        const { table } = position
        table.act('ann', { type: ActionType.CallForOrder })
        expect(table.state.machineState).toBe(MachineState.SettingOrder)
        table.act('ben', { type: ActionType.AnswerPrayer, stays: true })
        table.act('ann', { type: ActionType.ChooseSlot, slot: 1 })
        expect(table.state.turnManager.turnOrder).toEqual(['ben', 'ann'])
        expect(table.state.activePlayerIds).toEqual(['ben'])
        table.act('ben', step(ben, '3,0/0'))
        expect(() => table.act('ben', { type: ActionType.CallForOrder })).toThrow()
    })
})

describe('questions at one screen', () => {
    const managed = { [Module.Management]: true }

    it('ask for the manager on a shared tile before the first player produces', () => {
        const position = around({ rows: [[0, 'p p']], phase: Production, config: managed }).drop(
            '0,0/0',
            { clay: 12 }
        )
        const buildingId = position.building(BuildingType.StoneFactory, '0,0/0', { batchesMade: 0 })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        position.transporter('ben', Kind.Donkey, '0,0/0', { cargo: { manager: 1 } })
        start(position)
        const { table } = position
        expect(table.state.activePlayerIds).toEqual(['ben'])
        expect(possible(position, 'ben').toSorted()).toEqual([
            ActionType.LeaveManager,
            ActionType.UseManager
        ])
        expect(() => table.act('ben', end(Production))).toThrow()
        table.act('ben', { type: ActionType.UseManager, tile: '0,0' })
        expect(table.state.activePlayerIds).toEqual(['ann'])
        table.act('ann', {
            type: ActionType.Produce,
            buildingId,
            good: Good.Stone,
            payment: [from('0,0/0', { clay: 1 })],
            to: '0,0/0'
        })
        table.act('ann', end(Production))
        expect(table.state.activePlayerIds).toEqual(['ben'])
        expect(possible(position, 'ben')).toContain(ActionType.EndPhase)
    })

    it('go to one player after another where wood could be burned', () => {
        const position = around({
            rows: [[0, 'p w p w']],
            config: { [Module.Electricity]: true },
            phase: Building
        }).edit((state) => state.powerLines.push('0,0:0', '2,0:0'))
        const [near, far] = ['0,0/0', '2,0/0'].map((place) =>
            position.building(BuildingType.PowerPlant, place)
        )
        position.building(BuildingType.Woodcutter, '1,0/0')
        position.building(BuildingType.Woodcutter, '3,0/0')
        position.transporter('ben', Kind.Wagon, '0,0/0', { cargo: { trunks: 1 } })
        position.transporter('ann', Kind.Wagon, '2,0/0', { cargo: { trunks: 1 } })
        start(position).endBuilding()
        const { table } = position
        expect(table.state.machineState).toBe(MachineState.FiringPlants)
        expect(table.state.activePlayerIds).toEqual(['ann'])
        table.act('ann', { type: ActionType.LeavePlant, plantId: far })
        expect(table.state.activePlayerIds).toEqual(['ben'])
        table.act('ben', { type: ActionType.LeavePlant, plantId: near })
        expect(table.state.machineState).toBe(MachineState.Working)
    })

    it('send an offer to the other home and bring the turn back', () => {
        const position = around({
            rows: [[0, 'p p p']],
            homes: ['0,0/0', '2,0/0'],
            phase: Building,
            config: { [Module.Trade]: true }
        })
            .drop('0,0/0', { boards: 1 })
            .drop('2,0/0', { gold: 1 })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        position.transporter('ben', Kind.Donkey, '2,0/0')
        start(position).endBuilding()
        const { table } = position
        const offer = (toId: string) => ({
            type: ActionType.OfferTrade,
            toId,
            give: goodsOf(toId === 'ben' ? { boards: 1 } : { gold: 1 }),
            take: []
        })
        const answer = (playerId: string, type: ActionType) => {
            const [open] = table.state.offers
            assertExists(open, 'There is an offer')
            table.act(playerId, { type, offerId: open.id })
        }
        expect(table.state.machineState).toBe(MachineState.Trading)
        expect(table.state.activePlayerIds).toEqual(['ann'])
        table.act('ann', offer('ben'))
        expect(table.state.activePlayerIds).toEqual(['ben'])
        expect(possible(position, 'ben').toSorted()).toEqual([
            ActionType.AcceptTrade,
            ActionType.DeclineTrade
        ])
        answer('ben', ActionType.AcceptTrade)
        expect(table.state.activePlayerIds).toEqual(['ann'])
        table.act('ann', { type: ActionType.FinishTrading })
        expect(table.state.activePlayerIds).toEqual(['ben'])
        table.act('ben', offer('ann'))
        expect(table.state.activePlayerIds).toEqual(['ann'])
        answer('ann', ActionType.DeclineTrade)
        expect(table.state.activePlayerIds).toEqual(['ben'])
        table.act('ben', { type: ActionType.FinishTrading })
        expect(table.state.machineState).not.toBe(MachineState.Trading)
        expect(table.state.trading).toBeUndefined()
    })
})

describe('playing one at a time', () => {
    const flagOf = (count: number, hotseat: boolean) =>
        new Table(count, 11, {}, SEATS.slice(0, count), hotseat).state.oneAtATime

    it('is for several players at one screen, and for whoever explores', () => {
        expect(flagOf(3, true)).toBe(true)
        expect(flagOf(3, false)).toBeUndefined()
        expect(flagOf(1, true)).toBeUndefined()
        const explored = new RoadsAndBoatsGameExploration()
        expect(explored.createFromCanonicalState(new Table(3).state).oneAtATime).toBe(true)
        expect(explored.createFromCanonicalState(new Table(1).state).oneAtATime).toBeUndefined()
    })

    it('goes on from a game in which several had begun', () => {
        const position = new Position({ rows: [[0, 'p p p p p p']] }, 3)
        for (const [seat, playerId] of ['ann', 'ben', 'cleo'].entries()) {
            position.transporter(playerId, Kind.Donkey, `${seat * 2},0/0`)
        }
        position.edit((state) => {
            state.getPlayerState('ann').phase = Building
            state.getPlayerState('ben').waitingFor = ['cleo']
            state.oneAtATime = true
        })
        expect(playersToAct(position.state)).toEqual(['ben'])
        position.table.act('ben', end(Movement))
        expect(position.state.activePlayerIds).toEqual(['cleo'])
    })
})
