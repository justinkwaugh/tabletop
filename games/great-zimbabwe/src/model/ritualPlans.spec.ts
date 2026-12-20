import { describe, expect, it } from 'vitest'
import { CraftsmanType } from '../components/craftsmen.js'
import { GodId } from '../components/gods.js'
import { craftsman, cultureTable, technology } from '../testing/positions.js'
import type { Offer } from './ritual.js'
import { PlanBlock, planRaises, plannableMonuments, type PlannedRaise } from './ritualPlans.js'

// One clay and one wood lie in reach: the player's own potter sells for 1 and the other
// player's wood carver for 3.
function withTwoMonuments() {
    const setup = cultureTable()
    setup.table.edit((state) => {
        state.monuments = [
            { cell: '0,4', playerId: setup.me, level: 1 },
            { cell: '0,2', playerId: setup.me, level: 1 }
        ]
        state.craftsmen = [
            craftsman(CraftsmanType.Potter, setup.me, '1,4'),
            craftsman(CraftsmanType.WoodCarver, setup.other, '3,3')
        ]
        state.technologies = [
            technology(CraftsmanType.Potter, setup.me, 1),
            technology(CraftsmanType.WoodCarver, setup.other, 3)
        ]
    })
    return setup
}

const makers = (raise: PlannedRaise) => raise.goods?.map((offer) => offer.good.craftsmanId)
const cost = (plan: readonly PlannedRaise[]) =>
    plan.flatMap((raise) => raise.goods ?? []).reduce((sum, offer) => sum + offer.cost, 0)

describe('a plan of rituals', () => {
    it('gives each monument the cheapest goods when it is raised alone', () => {
        const { table, me } = withTwoMonuments()
        const state = table.hydrated
        expect(planRaises(state, me, ['0,4']).raises.map(makers)).toEqual([['potter:1']])
        expect(planRaises(state, me, ['0,2']).raises.map(makers)).toEqual([['potter:1']])
    })

    it('shares the resources between monuments raised on the same turn', () => {
        const { table, me } = withTwoMonuments()
        const plan = planRaises(table.hydrated, me, ['0,4', '0,2']).raises
        expect(plan.flatMap((raise) => makers(raise) ?? []).sort()).toEqual([
            'potter:1',
            'woodCarver:1'
        ])
        expect(cost(plan)).toBe(4)
    })

    it('is the same on another player’s turn, and whatever cattle the player holds', () => {
        const { table, other } = withTwoMonuments()
        table.edit((state) => {
            for (const monument of state.monuments) monument.playerId = other
            for (const player of state.players) player.cattle = 0
        })
        const plan = planRaises(table.hydrated, other, ['0,4', '0,2']).raises
        expect(cost(plan)).toBe(4)
    })

    it('leaves out a monument the others leave nothing for, and says so', () => {
        const { table, me } = withTwoMonuments()
        table.edit((state) => {
            state.monuments.push({ cell: '2,5', playerId: me, level: 1 })
        })
        const plan = planRaises(table.hydrated, me, ['0,4', '0,2', '2,5']).raises
        expect(plan.map((raise) => raise.block)).toEqual([
            undefined,
            undefined,
            PlanBlock.NotWithTheOthers
        ])
        expect(cost(plan)).toBe(4)
        const pressedFirst = planRaises(table.hydrated, me, ['2,5', '0,4', '0,2']).raises
        expect(pressedFirst.map((raise) => raise.block)).toEqual([
            undefined,
            undefined,
            PlanBlock.NotWithTheOthers
        ])
    })

    it('says when no ritual raises a monument at all', () => {
        const { table, me } = withTwoMonuments()
        table.edit((state) => {
            state.monuments.push({ cell: '11,5', playerId: me, level: 1 })
        })
        const plan = planRaises(table.hydrated, me, ['11,5', '0,4']).raises
        expect(plan.map((raise) => raise.block)).toEqual([PlanBlock.NoRitual, undefined])
        expect(plan.map(makers)).toEqual([undefined, ['potter:1']])
    })

    it('plans without the goods that are left out', () => {
        const { table, me } = withTwoMonuments()
        const withoutPotter = (offer: Offer) => offer.good.craftsmanId !== 'potter:1'
        const plan = planRaises(table.hydrated, me, ['0,4', '0,2'], {
            allows: withoutPotter
        }).raises
        expect(plan.map(makers)).toEqual([['woodCarver:1'], undefined])
        expect(plan[1].block).toBe(PlanBlock.NotWithTheOthers)
    })

    it('stops with the goods it has when the work allowed runs out, and says so', () => {
        const { table, me } = withTwoMonuments()
        const within = (work: number) => planRaises(table.hydrated, me, ['0,4', '0,2'], { work })
        expect(within(3).cheapest).toBe(false)
        expect(cost(within(3).raises)).toBe(4)
        expect(within(100).cheapest).toBe(true)
        expect(within(0).raises.map((raise) => raise.block)).toEqual([
            PlanBlock.NotFound,
            PlanBlock.NotFound
        ])
    })

    it('counts nothing as used for a turn of the round after', () => {
        const { table, me } = withTwoMonuments()
        table.edit((state) => {
            state.used = { '2,3': 1 }
        })
        const state = table.hydrated
        expect(planRaises(state, me, ['0,4'], { nextRound: true }).raises.map(makers)).toEqual([
            ['potter:1']
        ])
    })

    it('counts what the round has already used', () => {
        const { table, me } = withTwoMonuments()
        table.edit((state) => {
            state.used = { '2,3': 1 }
        })
        expect(planRaises(table.hydrated, me, ['0,4']).raises.map(makers)).toEqual([
            ['woodCarver:1']
        ])
    })

    it('travels as on the player’s own turn: Eshu’s range reaches while another plays', () => {
        const { table, me, other } = withTwoMonuments()
        table.edit((state) => {
            state.monuments = [{ cell: '8,5', playerId: other, level: 1 }]
        })
        expect(planRaises(table.hydrated, other, ['8,5']).raises[0].block).toBe(PlanBlock.NoRitual)
        table.edit((state) => {
            state.gods = [{ id: GodId.Eshu, playerId: other, cattle: 0 }]
        })
        expect(table.active).toBe(me)
        expect(planRaises(table.hydrated, other, ['8,5']).raises[0].block).toBeUndefined()
    })

    it('offers a player their own monuments below the highest level, and any with Yemoja', () => {
        const { table, me, other } = withTwoMonuments()
        table.edit((state) => {
            state.monuments[1].level = 5
            state.monuments.push({ cell: '5,5', playerId: other, level: 2 })
        })
        const cells = (playerId: string) =>
            plannableMonuments(table.hydrated, playerId).map((monument) => monument.cell)
        expect(cells(me)).toEqual(['0,4'])
        table.edit((state) => {
            state.gods = [{ id: GodId.Yemoja, playerId: me, cattle: 0 }]
        })
        expect(cells(me)).toEqual(['0,4', '5,5'])
    })
})
