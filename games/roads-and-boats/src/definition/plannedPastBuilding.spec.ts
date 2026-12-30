import { PlanStanding, nextPlanMove, playPlans, type GameAction } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { isEndPhase } from '../actions/phases.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { Phase } from '../model/phases.js'
import { contextOf, end, foreseen, plan, planned } from '../testing/plans.js'
import { Position, from, type Counts } from '../testing/position.js'
import { engine, type Move } from '../testing/table.js'
import { ActionType } from './actions.js'
import { MachineState } from './states.js'

const [HERE, BESIDE, HOME] = ['3,0/0', '4,0/0', '7,0/0']
const DONE: Move = { ...end(Phase.Movement), through: Phase.Building }
const BRICK: Move = { type: ActionType.BuyBrick, payment: [from(HOME, { trunks: 1 })] }

// Ben has nothing to build with and goods at home far away. Ann can still come to his donkey.
class Crossroads {
    readonly position = new Position({
        rows: [[0, 'p p p p p p p p']],
        homes: ['0,0/0', HOME],
        phase: Phase.Movement
    })
    readonly table = this.position.table
    rest: readonly GameAction[] = []

    constructor() {
        this.position.transporter('ann', Kind.Donkey, BESIDE)
        this.position.transporter('ben', Kind.Donkey, HERE)
        this.position.transporter('ann', Kind.Donkey, '0,0/0')
        this.position.transporter('ben', Kind.Donkey, HOME)
        this.position.drop('0,0/0', { clay: 1 }).drop(HOME, { trunks: 1 })
    }

    get player() {
        return this.table.player('ben')
    }

    plan(...moves: Move[]) {
        this.table.act('ben', plan)
        for (const move of moves) {
            const state = foreseen(this.table, 'ben', this.rest)
            this.rest = [...this.rest, planned({ state }, 'ben', move)]
        }
        this.host()
    }

    host() {
        const { game, state } = this.table
        const played = playPlans({ engine, game, state }, { playerIds: ['ben'] }, () => this.rest)
        if (played === undefined) return
        this.table.state = played.result.updatedState
        this.table.processed.push(...played.result.processedActions)
        this.rest = played.left.get('ben') ?? []
    }

    annLeaves(goods: Counts = {}) {
        this.position.drop(HERE, goods)
        this.table.act('ann', end(Phase.Movement))
    }
}

describe('a plan that goes past the building phase', () => {
    it('ends it once nobody can bring anything to build with', () => {
        const crossroads = new Crossroads()
        crossroads.plan({ ...DONE, skipWonder: true })
        expect(crossroads.player).toMatchObject({ phase: Phase.Building, skipsWonder: false })
        const told = crossroads.table.processed.findLast(isEndPhase)?.metadata
        expect(told).toBeDefined()
        expect(told?.through).toBeUndefined()

        crossroads.annLeaves()
        expect(crossroads.player).toMatchObject({ phase: Phase.Wonder, skipsWonder: true })
        expect(crossroads.player.passesBuilding).toBeUndefined()
        expect(crossroads.table.state.activePlayerIds).not.toContain('ben')
    })

    it('has the player build with what somebody has brought meanwhile', () => {
        const crossroads = new Crossroads()
        crossroads.plan({ ...DONE, skipWonder: true })
        crossroads.annLeaves({ boards: 1, stone: 1 })
        const { table } = crossroads
        expect(crossroads.player.phase).toBe(Phase.Building)
        expect(table.state.activePlayerIds).toContain('ben')
        // What the player chose for the wonder was without that.
        table.act('ben', end(Phase.Building))
        expect(crossroads.player).toMatchObject({ phase: Phase.Wonder, skipsWonder: false })
    })

    it('lays the bricks behind it when their turn comes, without a question before', () => {
        const crossroads = new Crossroads()
        crossroads.plan(DONE, BRICK, { type: ActionType.PassWonder })
        const { table } = crossroads
        expect(crossroads.player.phase).toBe(Phase.Building)
        expect(nextPlanMove(contextOf(table, 'ben'), crossroads.rest)).toBeUndefined()

        crossroads.annLeaves()
        expect(crossroads.player).toMatchObject({
            phase: Phase.Wonder,
            plansAhead: PlanStanding.Waits,
            acceptsOrder: true
        })
        expect(table.state.activePlayerIds).toEqual(['ann'])
        table.act('ann', { type: ActionType.LetOrderStand })
        expect(table.state.machineState).toBe(MachineState.BuildingWonder)
        table.act('ann', { type: ActionType.PassWonder })
        crossroads.host()
        expect(table.state.wonder).toContain('ben')
        expect(crossroads.rest).toEqual([])
    })

    it('calls the player back from planned bricks to build first', () => {
        const crossroads = new Crossroads()
        crossroads.plan(DONE, BRICK)
        crossroads.annLeaves({ boards: 1, stone: 1 })
        const move = nextPlanMove(contextOf(crossroads.table, 'ben'), crossroads.rest)
        expect(move?.action).toMatchObject({ type: ActionType.EndPlan, failed: true })
        expect(move?.rest).toHaveLength(1)
    })
})
