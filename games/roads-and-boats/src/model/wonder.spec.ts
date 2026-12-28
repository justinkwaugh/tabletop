import { describe, expect, it } from 'vitest'
import { isEndTurn, isFinishGame } from '../actions/turns.js'
import { isBuyBrick } from '../actions/wonder.js'
import { Good } from '../components/goods.js'
import { Module } from '../components/modules.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { Position, from, type Counts, type Spot } from '../testing/position.js'
import { Table } from '../testing/table.js'
import { homePlaces } from './homes.js'
import { Phase } from './phases.js'
import { wealthOf } from './wealth.js'
import { wonderScores } from './wonder.js'

const HOMES = ['0,0/0', '2,0/0']

function building(rows: Spot['rows'] = [[0, 'p p p']], config = {}, homes = HOMES) {
    return new Position({ rows, homes, phase: Phase.Building, config })
}

function bricks(...counts: [string | null, number][]): (string | null)[] {
    return counts.flatMap(([owner, count]) => Array.from({ length: count }, () => owner))
}

function brick(counts: Counts, place = HOMES[0]) {
    return { type: ActionType.BuyBrick, payment: [from(place, counts)] }
}

describe('buying bricks', () => {
    it('costs one good more for each brick that turn, in order of play', () => {
        const position = building()
            .drop(HOMES[0], { boards: 3, clay: 1 })
            .drop(HOMES[1], { stone: 2 })
        const { table } = position
        position.transporter('ann', Kind.Donkey, HOMES[0])
        position.transporter('ben', Kind.Donkey, HOMES[1])
        position.endBuilding()
        expect(table.state.machineState).toBe(MachineState.BuildingWonder)
        table.act('ann', brick({ boards: 1 }))
        expect(() => table.act('ann', brick({ boards: 1 }))).toThrow('not the price')
        table.act('ann', brick({ boards: 1, clay: 1 }))
        expect(table.last(isBuyBrick).metadata).toEqual({ cost: 2, laid: { row: 0 } })
        // Nothing left to pay the third with, so ben is next.
        expect(table.state.activePlayerIds).toEqual(['ben'])
        table.act('ben', brick({ stone: 1 }, HOMES[1]))
        expect(table.state.wonder).toEqual(['ann', 'ann', 'ben', null])
        expect(table.last(isEndTurn).metadata).toEqual({ turn: 1, laid: { row: 0 } })
        expect(table.state.turn).toBe(2)
    })

    it('costs two to begin with after the seventeenth brick', () => {
        const position = building().drop(HOMES[0], { boards: 2 })
        position.transporter('ann', Kind.Donkey, HOMES[0])
        position.edit((state) => (state.wonder = bricks([null, 17])))
        position.endBuilding()
        expect(() => position.table.act('ann', brick({ boards: 1 }))).toThrow('not the price')
        position.table.act('ann', brick({ boards: 2 }))
    })

    it('turns the polders with the first brick of a row, and boats docked there float', () => {
        const position = building([[0, 'p o p']]).drop(HOMES[0], { boards: 1 })
        position.transporter('ann', Kind.Donkey, HOMES[0])
        const raft = position.transporter('ben', Kind.Raft, '1,0/0', { dock: 3 })
        expect(position.state.flooded).toBe(true)
        position.edit((state) => (state.wonder = bricks([null, 8])))
        expect(position.state.flooded).toBe(false)
        position.endBuilding()
        position.table.act('ann', brick({ boards: 1 }))
        expect(position.table.last(isBuyBrick).metadata?.laid).toEqual({ row: 2, floods: true })
        expect(position.find(raft).dock).toBeUndefined()
    })
})

describe('the wonder', () => {
    it('shares ten points a row among the bricks that have a color, rounded down', () => {
        const position = building()
        position.edit((state) => {
            state.wonder = bricks(['ann', 2], ['ben', 1], [null, 1], [null, 4], ['ben', 1])
        })
        expect(wonderScores(position.state)).toEqual([
            { row: 0, points: { ann: 6, ben: 3 } },
            { row: 1, points: { ann: 0, ben: 0 } },
            { row: 2, points: { ann: 0, ben: 10 } }
        ])
    })

    it('ends the game with its last brick, and a tie goes to the temple', () => {
        const position = building().drop(HOMES[0], { boards: 2 })
        position.transporter('ann', Kind.Donkey, HOMES[0])
        position.edit((state) => {
            state.temple = ['ben', 'ann']
            state.wonder = bricks([null, 61])
            const [donkey] = state.transportersOf('ann')
            donkey.cargo = [{ good: Good.Gold, count: 1 }]
            state.getPlayerState('ann').debt = 0
        })
        const { table } = position
        position.transporter('ben', Kind.Donkey, HOMES[1], { cargo: { gold: 2 } })
        position.endBuilding()
        table.act('ann', brick({ boards: 2 }))
        expect(table.state.machineState).toBe(MachineState.EndOfGame)
        // ann: 10 for gold and the last row; ben: 20 for gold, and nearer to the temple.
        expect(table.last(isFinishGame).metadata?.wealth).toMatchObject([
            { playerId: 'ann', goods: 10, wonder: 10, total: 20 },
            { playerId: 'ben', goods: 20, wonder: 0, total: 20 }
        ])
        expect(table.state.winningPlayerIds).toEqual(['ben'])
    })
})

describe('wealth', () => {
    it('counts only what transporters carry, less what the auction cost', () => {
        const position = building(undefined, { [Module.Art]: true }).drop(HOMES[0], { gold: 5 })
        position.transporter('ann', Kind.Truck, HOMES[0], {
            cargo: { stock: 1, coins: 1, gold: 1 }
        })
        const caravan = position.transporter('ann', Kind.Caravan, HOMES[0])
        position.edit((state) => {
            state.transporter(caravan).cargo = [
                { good: Good.Statue, count: 1 },
                { good: Good.Pearl, count: 1 }
            ]
            state.shows = [{ hostId: 'ben', playerId: 'ann', works: 3 }]
            state.getPlayerState('ann').debt = 15
        })
        expect(wealthOf(position.state, 'ann')).toEqual({
            goods: 170,
            wonder: 0,
            art: 40,
            debt: 15,
            total: 195
        })
    })
})

describe('playing alone', () => {
    it('has nobody to call, and ends after twenty turns', () => {
        const table = new Table(1)
        const [place] = homePlaces(table.hydrated)
        table.act('ann', { type: ActionType.ChooseHome, place })
        expect(() => table.act('ann', { type: ActionType.CallForOrder })).toThrow()
        table.edit((state) => (state.turn = 20))
        while (table.state.result === undefined) {
            const { phase } = table.player('ann')
            const wonder = table.state.machineState === MachineState.BuildingWonder
            table.act(
                'ann',
                wonder ? { type: ActionType.PassWonder } : { type: ActionType.EndPhase, phase }
            )
        }
        expect(table.state.turn).toBe(20)
        expect(table.last(isFinishGame).metadata?.wealth[0].total).toBe(0)
    })
})
