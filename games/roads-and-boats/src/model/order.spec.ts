import { ActionSource, latestPlayerUndoTarget, type GameAction } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { isCallForOrder, isWait } from '../actions/phases.js'
import { BuildingType } from '../components/buildings.js'
import { Module } from '../components/modules.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { Position, from } from '../testing/position.js'
import { engine, type Move, type Table } from '../testing/table.js'
import { Phase } from './phases.js'

// Donkeys go one step through woods, so ann reaches the near tiles and ben the far ones.
const WOODS = { rows: [[0, 'w w w w w w w w'] as const] }

function step(transporterId: string, to: string, geese = 0): Move {
    return { type: ActionType.Move, transporterId, path: [{ place: to }], geese }
}

function pickUp(transporterId: string, place: string): Move {
    return {
        type: ActionType.MoveGoods,
        transporterId,
        from: place,
        to: transporterId,
        goods: from(place, { boards: 1 }).goods
    }
}

const endMovement = { type: ActionType.EndPhase, phase: Phase.Movement }

describe('playing at the same time', () => {
    function apart(benAt = '6,0/0') {
        const position = new Position(WOODS).drop('0,0/0', { boards: 1 }).drop(benAt, { boards: 1 })
        const ann = position.transporter('ann', Kind.Donkey, '0,0/0')
        const ben = position.transporter('ben', Kind.Donkey, benAt)
        return { position, ann, ben }
    }

    it('lets the second player go ahead where the first cannot come', () => {
        const { position, ben } = apart()
        position.table.act('ben', pickUp(ben, '6,0/0'))
        position.table.act('ben', step(ben, '5,0/0'))
        expect(position.find(ben).place).toBe('5,0/0')
    })

    it('holds them up where the first can still come', () => {
        const { position, ann, ben } = apart('1,0/0')
        expect(() => position.table.act('ben', pickUp(ben, '1,0/0'))).toThrow('before you')
        expect(position.table.act('ann', pickUp(ann, '0,0/0'))).toHaveLength(1)
        position.table.act('ann', step(ann, '1,0/0'))
        expect(() => position.table.act('ben', pickUp(ben, '1,0/0'))).toThrow('before you')
        position.table.act('ann', endMovement)
        expect(() => position.table.act('ben', pickUp(ben, '1,0/0'))).not.toThrow()
    })

    it('never holds up a plain step, unless somebody produces there', () => {
        const { position, ben } = apart('1,0/0')
        position.edit((state) => (state.getPlayerState('ann').phase = Phase.Production))
        expect(() => position.table.act('ben', step(ben, '0,0/0'))).toThrow('still producing')
        position.edit((state) => (state.getPlayerState('ann').phase = Phase.Movement))
        position.table.act('ben', step(ben, '0,0/0'))
        expect(position.find(ben).place).toBe('0,0/0')
    })

    it('makes everybody wait who could be passed by a new order', () => {
        const { position, ann, ben } = apart('1,0/0')
        position.edit((state) => {
            for (const player of state.players) player.startPhase(player.phase)
        })
        expect(() => position.table.act('ann', pickUp(ann, '0,0/0'))).toThrow('before you')
        position.table.act('ben', step(ben, '2,0/0'))
        position.table.act('ann', pickUp(ann, '0,0/0'))
        expect(position.cargo(ann)).toEqual({ boards: 1 })
    })

    it('counts on a boat that is still to be unloaded', () => {
        const position = new Position({ rows: [[0, 'p s s s p p']] })
        position.building(BuildingType.OilRig, '3,0/0')
        position.drop('3,0/0', { fuel: 1 })
        const donkey = position.transporter('ann', Kind.Donkey, '0,0/0')
        const raft = position.transporter('ann', Kind.Rowboat, '0,0/0', { dock: 0 })
        const ben = position.transporter('ben', Kind.Raft, '3,0/0')
        position.edit((state) => {
            const boat = state.transporter(raft)
            delete boat.dock
            boat.aboard = donkey
        })
        const load = {
            type: ActionType.MoveGoods,
            transporterId: ben,
            from: '3,0/0',
            to: ben,
            goods: from('', { fuel: 1 }).goods
        }
        expect(() => position.table.act('ben', load)).toThrow('before you')
        position.table.act('ann', endMovement)
        position.table.act('ben', load)
        expect(position.cargo(ben)).toEqual({ fuel: 1 })
    })
})

describe('waiting', () => {
    it('keeps a player out until whoever is ahead is out of the way', () => {
        const position = new Position(WOODS).drop('0,0/0', { boards: 1 })
        const ann = position.transporter('ann', Kind.Donkey, '0,0/0')
        const ben = position.transporter('ben', Kind.Donkey, '1,0/0')
        expect(() => position.table.act('ann', { type: ActionType.Wait })).toThrow('nobody')
        position.table.act('ben', { type: ActionType.Wait })
        expect(position.table.last(isWait).metadata?.forIds).toEqual(['ann'])
        expect(position.state.activePlayerIds).toEqual(['ann'])
        expect(() => position.table.act('ben', step(ben, '2,0/0'))).toThrow('not an active player')
        position.table.act('ann', pickUp(ann, '0,0/0'))
        expect(position.state.activePlayerIds).toEqual(['ann'])
        position.table.act('ann', endMovement)
        expect(position.state.activePlayerIds).toContain('ben')
    })

    it('ends for a player who takes on goods, and never leaves everybody waiting', () => {
        const config = { [Module.Management]: true }
        const position = new Position({ rows: [[0, 'p p']], phase: Phase.Production, config })
        position.building(BuildingType.Sawmill, '0,0/0', { batchesMade: 0 })
        const ann = position.transporter('ann', Kind.Donkey, '0,0/0', { cargo: { manager: 1 } })
        const ben = position.transporter('ben', Kind.Donkey, '0,0/0', { cargo: { trunks: 1 } })
        position.table.act('ann', { type: ActionType.LeaveManager, tile: '0,0' })
        position.table.act('ben', { type: ActionType.Wait })
        position.table.act('ann', {
            type: ActionType.OfferExchange,
            transporterId: ann,
            otherId: ben,
            handovers: [{ from: ann, to: ben, goods: from('', { manager: 1 }).goods }]
        })
        position.table.act('ben', {
            type: ActionType.AcceptExchange,
            exchangeId: position.state.exchanges[0].id
        })
        expect(position.state.getPlayerState('ben').waitingFor).toEqual([])
        position.table.act('ann', { type: ActionType.Wait })
        expect(position.state.activePlayerIds).toEqual(['ben'])

        position.edit((state) => {
            state.getPlayerState('ben').waitingFor = ['ann']
            state.activePlayerIds = ['ben']
        })
        position.table.act('ben', { type: ActionType.LeaveManager, tile: '0,0' })
        expect(position.state.activePlayerIds).not.toEqual([])
    })
})

describe('setting the order', () => {
    function called(seats = 3) {
        const position = new Position({ ...WOODS, phase: Phase.Movement }, seats)
        const donkeys = ['0,0/0', '3,0/0', '6,0/0']
            .slice(0, seats)
            .map((place, seat) => position.transporter(SEAT[seat], Kind.Donkey, place))
        position.edit((state) => {
            for (const player of state.players) player.startPhase(player.phase)
        })
        return { position, donkeys }
    }
    const SEAT = ['ann', 'ben', 'cleo']

    it('stops everyone until the temple and the order are done', () => {
        const { position, donkeys } = called()
        position.edit((state) => (state.temple = ['cleo', 'ben', 'ann']))
        position.table.act('cleo', { type: ActionType.CallForOrder })
        const { table } = position
        expect(table.state.machineState).toBe(MachineState.SettingOrder)
        expect(table.state.activePlayerIds).toEqual(['cleo'])
        table.act('cleo', { type: ActionType.AnswerPrayer, stays: false })
        table.act('ben', { type: ActionType.AnswerPrayer, stays: true })
        // The row is ben, ann, cleo now, and the last in it chooses first.
        expect(table.state.temple).toEqual(['ben', 'ann', 'cleo'])
        table.act('cleo', { type: ActionType.ChooseSlot, slot: 0 })
        expect(() => table.act('ann', { type: ActionType.ChooseSlot, slot: 0 })).toThrow('taken')
        table.act('ann', { type: ActionType.ChooseSlot, slot: 2 })
        expect(table.state.turnManager.turnOrder).toEqual(['cleo', 'ben', 'ann'])
        expect(table.state.machineState).toBe(MachineState.Working)
        table.act('cleo', step(donkeys[2], '7,0/0'))
        expect(() => table.act('ben', { type: ActionType.CallForOrder })).toThrow('let the order')
    })

    it('has whoever leaves from closest to the temple end up last', () => {
        const { position } = called()
        const { table } = position
        position.edit((state) => (state.temple = ['ann', 'ben', 'cleo']))
        table.act('ann', { type: ActionType.CallForOrder })
        table.act('ann', { type: ActionType.AnswerPrayer, stays: false })
        table.act('ben', { type: ActionType.AnswerPrayer, stays: false })
        expect(table.state.temple).toEqual(['cleo', 'ben', 'ann'])
    })

    it('waits for the last player to come to that phase', () => {
        const { position, donkeys } = called(2)
        const { table } = position
        position.drop('0,0/0', { boards: 1 })
        table.act('ann', endMovement)
        table.act('ann', { type: ActionType.CallForOrder })
        expect(table.last(isCallForOrder).metadata).toEqual({ phase: Phase.Building })
        expect(table.state.machineState).toBe(MachineState.Working)
        expect(table.state.activePlayerIds).toEqual(['ben'])
        table.act('ben', step(donkeys[1], '4,0/0'))
        table.act('ben', endMovement)
        expect(table.state.machineState).toBe(MachineState.SettingOrder)
    })

    it('can be asked for until a player does something in the phase', () => {
        const { position, donkeys } = called(2)
        const { table } = position
        position.drop('0,0/0', { boards: 1 })
        table.act('ann', endMovement)
        expect(table.player('ann')).toMatchObject({ phase: Phase.Building, acceptsOrder: false })
        table.act('ann', { type: ActionType.LetOrderStand })
        expect(() => table.act('ann', { type: ActionType.CallForOrder })).toThrow('order')
        table.act('ben', step(donkeys[1], '4,0/0'))
        expect(() => table.act('ben', { type: ActionType.CallForOrder })).toThrow('order')
    })

    it('is asked about before the wonder only if two players could buy a brick', () => {
        const homes = ['0,0/0', '2,0/0']
        const rows = [[0, 'p p p']] as const
        const alone = new Position({ rows, homes, phase: Phase.Building }).drop(homes[0], {
            stone: 1
        })
        const both = new Position({ rows, homes, phase: Phase.Building })
            .drop(homes[0], { stone: 1 })
            .drop(homes[1], { stone: 1 })
        for (const position of [alone, both]) {
            position.transporter('ann', Kind.Donkey, homes[0])
            position.transporter('ben', Kind.Donkey, homes[1])
            position.edit((state) => {
                for (const player of state.players) player.startPhase(player.phase)
            })
        }
        const end = { type: ActionType.EndPhase, phase: Phase.Building }
        alone.table.act('ann', end)
        expect(alone.state.machineState).toBe(MachineState.BuildingWonder)
        both.table.act('ann', end)
        both.table.act('ben', end)
        expect(both.state.machineState).toBe(MachineState.Working)
        both.table.act('ben', { type: ActionType.CallForOrder })
        expect(both.state.machineState).toBe(MachineState.SettingOrder)
    })
})

describe('Undo among players who play at the same time', () => {
    // What the site does: take back everything from the player's Action on, then play the others'
    // again.
    function undo(table: Table, playerId: string): GameAction {
        const target = latestPlayerUndoTarget(table.processed, playerId)
        if (target === undefined) throw Error('There is nothing to undo')
        const suffix = table.processed.splice(table.processed.indexOf(target))
        for (const action of suffix.toReversed()) {
            table.state = engine.undoProcessedAction({ state: table.state, action })
        }
        for (const action of suffix.slice(1)) {
            if (action.source !== ActionSource.User) continue
            const { id: _id, index: _index, undoPatch: _patch, ...move } = action
            table.act(action.playerId ?? '', { ...move, type: actionType(action) })
        }
        return target
    }

    function actionType(action: GameAction): ActionType {
        const type = Object.values(ActionType).find((candidate) => candidate === action.type)
        if (type === undefined) throw Error(`${action.type} is no Action of this game`)
        return type
    }

    it('takes back a move without touching what the others did since', () => {
        const position = new Position(WOODS).drop('6,0/0', { boards: 1 })
        const ann = position.transporter('ann', Kind.Donkey, '0,0/0')
        const ben = position.transporter('ben', Kind.Donkey, '6,0/0')
        const { table } = position
        table.act('ann', step(ann, '1,0/0'))
        table.act('ben', pickUp(ben, '6,0/0'))
        table.act('ben', step(ben, '7,0/0'))
        undo(table, 'ann')
        expect(position.find(ann).place).toBe('0,0/0')
        expect(position.find(ann).trip).toBeUndefined()
        expect(position.find(ben).place).toBe('7,0/0')
        expect(position.cargo(ben)).toEqual({ boards: 1 })
    })

    it('fails once another player has built on it', () => {
        const position = new Position(WOODS).drop('1,0/0', { boards: 1 })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        const ben = position.transporter('ben', Kind.Donkey, '1,0/0')
        const { table } = position
        table.act('ann', endMovement)
        table.act('ben', pickUp(ben, '1,0/0'))
        expect(() => undo(table, 'ann')).toThrow('before you')
    })
})
