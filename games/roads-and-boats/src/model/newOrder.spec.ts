import { describe, expect, it } from 'vitest'
import { BuildingType } from '../components/buildings.js'
import { Good, goodsOf } from '../components/goods.js'
import { Module } from '../components/modules.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { Position, from, type Counts } from '../testing/position.js'
import { engine } from '../testing/table.js'
import { playersToAct, settingOf } from './order.js'
import { Phase } from './phases.js'

const LATER = 'Somebody who could play before you'

function step(transporterId: string, place: string) {
    return { type: ActionType.Move, transporterId, path: [{ place }], geese: 0 }
}

function move(transporterId: string, from: string, to: string, counts: Counts) {
    return { type: ActionType.MoveGoods, transporterId, from, to, goods: goodsOf(counts) }
}

function reopen(position: Position, ...playerIds: string[]): Position {
    return position.edit((state) => {
        for (const id of playerIds) {
            const player = state.getPlayerState(id)
            player.startPhase(player.phase)
        }
    })
}

// Everybody goes on praying, and those named choose the first places.
function setOrder({ table }: Position, wanted: readonly string[]) {
    while (table.state.machineState === MachineState.SettingOrder) {
        const { active, hydrated } = table
        const { asked, slots } = settingOf(hydrated)
        const slot = wanted.includes(active) ? wanted.indexOf(active) : slots.lastIndexOf(null)
        table.act(
            active,
            asked.length > 0
                ? { type: ActionType.AnswerPrayer, stays: true }
                : { type: ActionType.ChooseSlot, slot }
        )
    }
}

describe('while somebody can still ask for a new order', () => {
    // Cleo is far away and has not decided; ann brings gold to where ben stands.
    function delivery() {
        const position = new Position({ rows: [[0, 'p p p s s p']] }, 3)
        position.edit((state) => state.roads.push('0,0:0'))
        const wagon = position.transporter('ann', Kind.Wagon, '0,0/0', { cargo: { gold: 3 } })
        const donkey = position.transporter('ben', Kind.Donkey, '1,0/0')
        position.transporter('cleo', Kind.Donkey, '5,0/0')
        reopen(position, 'cleo')
        const drop = () => position.table.act('ann', move(wagon, wagon, '1,0/0', { gold: 3 }))
        const load = () => position.table.act('ben', move(donkey, '1,0/0', donkey, { gold: 2 }))
        position.table.act('ann', step(wagon, '1,0/0'))
        return { position, wagon, donkey, drop, load }
    }

    it('nobody touches ground a rival could reach first after it', () => {
        const { position, donkey, drop, load } = delivery()
        expect(drop).toThrow(LATER)
        position.table.act('cleo', { type: ActionType.CallForOrder })
        setOrder(position, ['ben', 'ann', 'cleo'])
        expect(position.state.turnManager.turnOrder[0]).toBe('ben')
        expect(load).toThrow('not there')
        expect(drop).toThrow(LATER)
        position.table.act('ben', { type: ActionType.EndPhase, phase: Phase.Movement })
        drop()
        expect(position.cargo(donkey)).toEqual({})
    })

    it('ground out of everybody’s reach stays free', () => {
        const { position } = delivery()
        const other = position.transporter('ann', Kind.Donkey, '0,0/0')
        position.drop('0,0/0', { boards: 1 })
        expect(() => position.table.act('ann', move(other, '0,0/0', other, { boards: 1 }))).toThrow(
            LATER
        )
        position.edit((state) => {
            state.transporters = state.transporters.filter(({ playerId }) => playerId !== 'ben')
        })
        position.table.act('ann', move(other, '0,0/0', other, { boards: 1 }))
        expect(position.cargo(other)).toEqual({ boards: 1 })
    })

    it('the wait is for whoever has not decided, not for the rival behind', () => {
        const { position, drop } = delivery()
        position.table.act('ann', { type: ActionType.Wait })
        expect(position.table.player('ann').waitingFor).toEqual(['cleo'])
        position.table.act('cleo', { type: ActionType.LetOrderStand })
        expect(position.state.activePlayerIds).toContain('ann')
        drop()
    })

    it('holds for the building phase as well while somebody is in an earlier phase', () => {
        const position = new Position({ rows: [[0, 'p p p s s p']], phase: Phase.Building }, 3)
        const wagon = position.transporter('ann', Kind.Wagon, '1,0/0', { cargo: { stone: 2 } })
        position.transporter('ben', Kind.Donkey, '1,0/0')
        position.transporter('cleo', Kind.Donkey, '5,0/0', { cargo: { trunks: 1 } })
        position.building(BuildingType.Sawmill, '5,0/0', { batchesMade: 0 })
        position.edit((state) => state.getPlayerState('cleo').startPhase(Phase.Production))
        const drop = () => position.table.act('ann', move(wagon, wagon, '1,0/0', { stone: 2 }))
        expect(drop).toThrow(LATER)
        for (const phase of [Phase.Production, Phase.Movement]) {
            position.table.act('cleo', { type: ActionType.EndPhase, phase })
        }
        drop()
        expect(position.on('1,0/0')).toEqual({ stone: 2 })
    })

    it('goods that were moved are not handed on', () => {
        const { position, wagon, donkey } = delivery()
        const { table } = position
        const offer = {
            type: ActionType.OfferExchange,
            transporterId: wagon,
            otherId: donkey,
            handovers: [{ from: wagon, to: donkey, goods: goodsOf({ gold: 2 }) }]
        }
        expect(() => table.act('ann', offer)).toThrow()
        table.act('cleo', { type: ActionType.LetOrderStand })
        table.act('ann', offer)
        table.act('ben', {
            type: ActionType.AcceptExchange,
            exchangeId: table.state.exchanges[0].id
        })
        expect(position.cargo(donkey)).toEqual({ gold: 2 })
    })
})

describe('a request that waits for the others', () => {
    it('stops an exchange of whoever is held up by it', () => {
        const position = new Position({ rows: [[0, 'p p p s s p']] }, 3)
        const donkey = position.transporter('ann', Kind.Donkey, '0,0/0', { cargo: { gold: 1 } })
        const other = position.transporter('ben', Kind.Donkey, '0,0/0')
        position.transporter('cleo', Kind.Donkey, '5,0/0', { cargo: { trunks: 1 } })
        position.building(BuildingType.Sawmill, '5,0/0', { batchesMade: 0 })
        reopen(position, 'ann', 'ben')
        position.edit((state) => state.getPlayerState('cleo').startPhase(Phase.Production))
        const { table } = position
        table.act('ann', {
            type: ActionType.OfferExchange,
            transporterId: donkey,
            otherId: other,
            handovers: [{ from: donkey, to: other, goods: goodsOf({ gold: 1 }) }]
        })
        const [{ id: exchangeId }] = table.state.exchanges
        position.edit((state) => state.getPlayerState('ben').startPhase(Phase.Movement))
        table.act('ben', { type: ActionType.CallForOrder })
        expect(table.state.activePlayerIds).toEqual(['cleo'])
        expect(() => table.act('ben', { type: ActionType.AcceptExchange, exchangeId })).toThrow()
        table.act('cleo', { type: ActionType.EndPhase, phase: Phase.Production })
        setOrder(position, ['ann', 'ben', 'cleo'])
        table.act('ben', { type: ActionType.AcceptExchange, exchangeId })
        expect(position.cargo(other)).toEqual({ gold: 1 })
    })

    it('falls away when only one player can still lay a brick', () => {
        const homes = ['0,0/0', '2,0/0']
        const position = new Position({ rows: [[0, 'p p p']], homes, phase: Phase.Building })
        position.drop(homes[0], { stone: 1 })
        position.transporter('ann', Kind.Donkey, homes[0])
        position.transporter('ben', Kind.Donkey, homes[1])
        const { table } = position
        const end = { type: ActionType.EndPhase, phase: Phase.Building }
        table.act('ann', end)
        table.act('ann', { type: ActionType.CallForOrder })
        table.act('ben', end)
        expect(table.state.machineState).toBe(MachineState.BuildingWonder)
        expect(table.state.calls).toEqual([])
    })
})

describe('the wonder', () => {
    it('asks nobody about the order with nothing at any home', () => {
        const position = new Position({
            rows: [[0, 'p p p']],
            homes: ['0,0/0', '2,0/0'],
            phase: Phase.Building,
            config: { [Module.Trade]: true }
        })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        position.transporter('ben', Kind.Donkey, '2,0/0')
        const end = { type: ActionType.EndPhase, phase: Phase.Building }
        position.table.act('ann', end)
        position.table.act('ben', end)
        expect(position.state.turn).toBe(2)
    })
})

describe('waiting for a phase to clear', () => {
    it('goes on until one of the held tiles is free', () => {
        const position = new Position({ rows: [[0, 'w w w w w w w']] }, 3)
        position.drop('2,0/0', { boards: 1 })
        const donkey = position.transporter('ann', Kind.Donkey, '1,0/0')
        position.transporter('ben', Kind.Donkey, '2,0/0')
        position.transporter('cleo', Kind.Donkey, '2,0/0')
        const { table } = position
        table.act('cleo', { type: ActionType.Wait })
        expect(table.player('cleo').waitingFor).toEqual(['ann', 'ben'])
        table.act('ann', step(donkey, '2,0/0'))
        table.act('ann', { type: ActionType.EndPhase, phase: Phase.Movement })
        expect(table.player('cleo').waitingFor).toEqual(['ben'])
        table.act('ben', { type: ActionType.EndPhase, phase: Phase.Movement })
        expect(table.player('cleo').waitingFor).toEqual([])
        expect(table.state.activePlayerIds).toContain('cleo')
    })
})

describe('a player with nothing to build', () => {
    function supplied(cargo: Counts) {
        const position = new Position({ rows: [[0, 'p p p']] })
        const { table } = position
        position.transporter('ann', Kind.Donkey, '0,0/0')
        const donkey = position.transporter('ben', Kind.Donkey, '1,0/0', { cargo })
        table.act('ann', { type: ActionType.EndPhase, phase: Phase.Movement })
        return { position, table, donkey }
    }

    it('waits unasked while somebody could still bring something', () => {
        const { position, table, donkey } = supplied({ stone: 1 })
        expect(table.player('ann')).toMatchObject({ phase: Phase.Building, waitingFor: ['ben'] })
        expect(table.state.activePlayerIds).toEqual(['ben'])
        table.act('ben', step(donkey, '0,0/0'))
        table.act('ben', move(donkey, donkey, '0,0/0', { stone: 1 }))
        table.act('ben', { type: ActionType.EndPhase, phase: Phase.Movement })
        expect(position.on('0,0/0')).toEqual({ stone: 1 })
        expect(table.state.activePlayerIds).toEqual(['ann', 'ben'])
        table.act('ann', { type: ActionType.CallForOrder })
        expect(table.state.machineState).toBe(MachineState.SettingOrder)
    })

    it('is skipped once nobody can', () => {
        const { table } = supplied({})
        expect(table.player('ann').phase).toBe(Phase.Building)
        table.act('ben', { type: ActionType.EndPhase, phase: Phase.Movement })
        expect(table.state.turn).toBe(2)
    })
})

describe('at one screen', () => {
    const possible = ({ table }: Position, playerId: string) =>
        engine.getValidActionTypesForPlayer(table.game, table.state, playerId)

    function around(config = {}, phase = Phase.Movement) {
        const position = new Position(
            { rows: [[0, 'p p p p p p']], phase, hotseat: true, config },
            2
        )
        const donkeys = ['ann', 'ben'].map((id) => position.transporter(id, Kind.Donkey, '0,0/0'))
        return { position, donkeys }
    }

    function open(position: Position) {
        reopen(position, 'ann', 'ben')
        position.edit((state) => (state.activePlayerIds = playersToAct(state)))
    }

    it('the order is asked for before anybody plays the phase, not after', () => {
        const { position, donkeys } = around()
        open(position)
        const { table } = position
        expect(possible(position, 'ann')).toContain(ActionType.CallForOrder)
        table.act('ann', step(donkeys[0], '1,0/0'))
        table.act('ann', { type: ActionType.EndPhase, phase: Phase.Movement })
        expect(table.active).toBe('ben')
        expect(possible(position, 'ben')).not.toContain(ActionType.CallForOrder)
        expect(() => table.act('ben', { type: ActionType.CallForOrder })).toThrow()
    })

    it('the order comes before the managers are announced', () => {
        const { position } = around({ [Module.Management]: true }, Phase.Production)
        position.building(BuildingType.Sawmill, '0,0/0', { batchesMade: 0 })
        position.drop('0,0/0', { trunks: 4 })
        position.edit((state) => {
            state.transportersOf('ben')[0].cargo = goodsOf({ [Good.Manager]: 1 })
        })
        open(position)
        const { table } = position
        expect(table.active).toBe('ann')
        expect(possible(position, 'ann').toSorted()).toEqual([
            ActionType.CallForOrder,
            ActionType.LetOrderStand
        ])
        table.act('ann', { type: ActionType.LetOrderStand })
        expect(table.active).toBe('ben')
        table.act('ben', { type: ActionType.UseManager, tile: '0,0' })
        expect(table.active).toBe('ann')
        table.act('ann', {
            type: ActionType.Produce,
            buildingId: position.state.buildings[0].id,
            good: Good.Boards,
            payment: [from('0,0/0', { trunks: 1 })],
            to: '0,0/0'
        })
    })
})
