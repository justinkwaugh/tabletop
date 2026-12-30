import {
    ActionSource,
    PlanStanding,
    actionTiming,
    foreseePlan,
    planProgress,
    playPlans,
    type GameAction,
    type GameConfig
} from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { isEndPlan } from '../actions/planning.js'
import { isBuyBrick, isPassWonder } from '../actions/wonder.js'
import { BuildingType } from '../components/buildings.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { CHEAP_BRICKS, IRRIGATION_BRICK, LAST_BRICK } from '../components/wonder.js'
import { Phase } from '../model/phases.js'
import { rivalsAtWonder } from '../model/wonder.js'
import { Position, from, type Counts } from '../testing/position.js'
import { SEATS, engine, type Move } from '../testing/table.js'
import { ActionType } from './actions.js'
import { MachineState } from './states.js'

const HOMES = ['0,0/0', '2,0/0', '4,0/0']
const ARAL = { homes: ['-2,6/0', '0,7/0', '3,6/0'], sea: '2,2/0' }
const END: Move = { type: ActionType.EndPhase, phase: Phase.Building }
const PASS: Move = { type: ActionType.PassWonder }
const STAND: Move = { type: ActionType.LetOrderStand }

// Everybody is building with goods at home, in the order of play, and the host plays the plans.
class Builders {
    readonly position: Position
    readonly plans = new Map<string, readonly GameAction[]>()
    private count = 0

    constructor(
        goods: readonly Counts[],
        homes: readonly string[] = HOMES,
        config: GameConfig = {}
    ) {
        this.position = new Position(
            { rows: [[0, 'p p p p p']], homes, phase: Phase.Building, config },
            goods.length
        )
        if (config.map) this.table.edit((state) => delete state.layout)
        for (const [seat, counts] of goods.entries()) {
            this.position.transporter(SEATS[seat], Kind.Donkey, homes[seat])
            this.position.drop(homes[seat], counts)
        }
    }

    get table() {
        return this.position.table
    }

    contextOf(playerId: string) {
        return { engine, game: this.table.game, state: this.table.state, playerId }
    }

    progressOf(playerId: string) {
        return planProgress(this.contextOf(playerId), this.planOf(playerId))
    }

    planOf(playerId: string): readonly GameAction[] {
        return this.plans.get(playerId) ?? []
    }

    step(playerId: string, move: Move): GameAction {
        this.count += 1
        const { gameId } = this.table.state
        return { id: `p${this.count}`, gameId, source: ActionSource.User, playerId, ...move }
    }

    plan(playerId: string, ...moves: readonly Move[]) {
        for (const move of moves) {
            const step = this.step(playerId, move)
            const plan = this.planOf(playerId)
            expect(actionTiming(this.contextOf(playerId), plan, step)).toBe('planned')
            if (this.table.player(playerId).plansAhead === undefined) {
                this.table.act(playerId, { type: ActionType.PlanAhead })
            }
            this.plans.set(playerId, [...plan, step])
        }
    }

    host(failing: readonly string[] = []) {
        const { game, state } = this.table
        const playerIds = state.turnManager.turnOrder
        const played = playPlans({ engine, game, state }, { playerIds, failing }, (playerId) =>
            this.planOf(playerId)
        )
        if (played === undefined) return
        this.table.state = played.result.updatedState
        this.table.processed.push(...played.result.processedActions)
        for (const [playerId, plan] of played.left) this.plans.set(playerId, plan)
    }
}

function brick(home: string, counts: Counts, bricksBelow?: number): Move {
    const payment = [from(home, counts)]
    return {
        type: ActionType.BuyBrick,
        payment,
        ...(bricksBelow === undefined ? {} : { bricksBelow })
    }
}

function bricks(length: number): string[] {
    return Array.from({ length }, () => 'ann')
}

const TWO_BRICKS = [brick(HOMES[1], { trunks: 1 }), brick(HOMES[1], { trunks: 2 })]

describe('bricks planned ahead', () => {
    it('wait for the turn of whoever pays for them', () => {
        const builders = new Builders([{ clay: 1 }, { trunks: 3 }, { stone: 1 }])
        const { table } = builders
        table.act('ben', END)
        builders.plan('ben', ...TWO_BRICKS, PASS)
        table.act('ann', END)
        builders.host()
        expect(builders.progressOf('ben').kind).toBe('held')
        expect(table.player('ben').plansAhead).toBe(PlanStanding.Waits)
        table.act('cleo', END)
        for (const playerId of ['ann', 'cleo']) table.act(playerId, STAND)
        expect(table.state.activePlayerIds).toEqual(['ann'])
        builders.host()
        expect(table.state.wonder).toEqual([])
        table.act('ann', brick(HOMES[0], { clay: 1 }))
        builders.host()
        expect(table.state.wonder).toEqual(['ann', 'ben', 'ben'])
        expect(table.state.activePlayerIds).toEqual(['cleo'])
        expect(builders.planOf('ben')).toEqual([])
    })

    it('are laid without anybody there once everybody has planned theirs', () => {
        const builders = new Builders([{ clay: 1 }, { trunks: 3 }])
        const { table } = builders
        table.act('ann', END)
        builders.plan('ann', brick(HOMES[0], { clay: 1 }), PASS)
        table.act('ben', END)
        builders.plan('ben', ...TWO_BRICKS, PASS)
        builders.host()
        expect(table.state.wonder).toEqual(['ann', 'ben', 'ben', null])
        expect(table.state.turn).toBe(2)
    })

    it('show what they cost and what is left at home', () => {
        const builders = new Builders([{ clay: 1 }, { trunks: 3 }, {}])
        const { table } = builders
        table.act('ben', END)
        const context = builders.contextOf('ben')
        expect(foreseePlan(context, [])?.start).toMatchObject({
            machineState: MachineState.BuildingWonder,
            activePlayerIds: expect.arrayContaining(['ben'])
        })
        builders.plan('ben', ...TWO_BRICKS)
        const lastOf = () =>
            foreseePlan(builders.contextOf('ben'), builders.planOf('ben'))?.outcomes.at(-1)?.state
        expect(lastOf()).toMatchObject({
            wonder: ['ben', 'ben'],
            machineState: MachineState.BuildingWonder,
            activePlayerIds: ['ann', 'ben', 'cleo']
        })
        builders.plan('ben', PASS)
        expect(lastOf()).toMatchObject({
            machineState: MachineState.Working,
            activePlayerIds: ['ann', 'cleo']
        })
    })

    it('are nothing for whoever has nothing at home to pay with', () => {
        const builders = new Builders([{ clay: 1 }, {}, {}])
        builders.table.act('ben', END)
        const start = foreseePlan(builders.contextOf('ben'), [])?.start
        expect(start?.machineState).toBe(MachineState.Working)
    })
})

describe('whoever plans the end of a turn that waits for others', () => {
    // Ann could still build where ben wants a sawmill.
    function sawmill(end: Move) {
        const builders = new Builders([{ clay: 1 }, { boards: 2, stone: 1, trunks: 3 }])
        const { table, position } = builders
        position.transporter('ann', Kind.Donkey, HOMES[1])
        const payment = [from(HOMES[1], { boards: 2, stone: 1 })]
        const build = { type: ActionType.Build, building: BuildingType.Sawmill, place: HOMES[1] }
        builders.plan('ben', { ...build, payment }, end)
        table.act('ann', END)
        builders.host()
        expect(table.player('ben').phase).toBe(Phase.Wonder)
        return table
    }

    it('is asked about the order at the wonder', () => {
        expect(sawmill(END).state.activePlayerIds).toEqual(['ann', 'ben'])
    })

    it('is not asked before their turn there when they have let it stand', () => {
        const table = sawmill({ ...END, letsOrderStand: true })
        expect(table.state.activePlayerIds).toEqual(['ann'])
        table.act('ann', STAND)
        table.act('ann', PASS)
        expect(table.state.machineState).toBe(MachineState.BuildingWonder)
        expect(table.state.activePlayerIds).toEqual(['ben'])
    })

    it('has nothing more to do once they have let it stand', () => {
        const builders = new Builders([{ clay: 1 }, { trunks: 3 }])
        const activeAfter = (end: Move) => {
            const foresight = foreseePlan(builders.contextOf('ben'), [builders.step('ben', end)])
            return foresight?.outcomes.at(-1)?.state.activePlayerIds
        }
        expect(activeAfter(END)).toEqual(['ann', 'ben'])
        expect(activeAfter({ ...END, letsOrderStand: true })).toEqual(['ann'])
    })
})

describe('whoever asks to be told of bricks laid first', () => {
    function rivals(...bricks: readonly Move[]) {
        const builders = new Builders([{ clay: 3 }, { trunks: 4 }])
        const { table } = builders
        table.act('ben', END)
        builders.plan('ben', ...bricks, PASS)
        table.act('ann', END)
        table.act('ann', STAND)
        builders.host()
        return { builders, table }
    }

    it('gets the turn back with the bricks, and has not finished', () => {
        const [first, second] = [
            brick(HOMES[1], { trunks: 1 }, 0),
            brick(HOMES[1], { trunks: 2 }, 1)
        ]
        const { builders, table } = rivals(first, second)
        const bricks = builders.planOf('ben').filter(isBuyBrick)
        table.act('ann', brick(HOMES[0], { clay: 1 }))
        table.act('ann', PASS)
        expect(builders.progressOf('ben')).toEqual({ kind: 'asks', step: bricks[0] })
        builders.host()
        expect(table.player('ben').plansAhead).toBe(PlanStanding.Waits)
        builders.host(['ben'])
        expect(table.last(isEndPlan)).toMatchObject({ playerId: 'ben', failed: true })
        expect(builders.planOf('ben')).toEqual(bricks)
        expect(table.state.wonder).toEqual(['ann'])
        expect(table.state.machineState).toBe(MachineState.BuildingWonder)
        expect(table.state.activePlayerIds).toEqual(['ben'])
    })

    it('is not asked if nobody has laid one', () => {
        const { builders, table } = rivals(
            brick(HOMES[1], { trunks: 1 }, 0),
            brick(HOMES[1], { trunks: 2 }, 1)
        )
        table.act('ann', PASS)
        builders.host()
        expect(table.state.wonder).toEqual(['ben', 'ben', null])
        expect(table.processed.filter(isBuyBrick)).toHaveLength(2)
        for (const laid of table.processed.filter(isBuyBrick)) {
            expect(laid).not.toHaveProperty('bricksBelow')
        }
    })

    it('is not asked if the brick that somebody laid was taken back', () => {
        const { builders, table } = rivals(brick(HOMES[1], { trunks: 1 }, 1))
        table.act('ann', PASS)
        builders.host()
        expect(table.state.wonder).toEqual(['ben', null])
    })

    it('can have them laid anyway', () => {
        const { builders, table } = rivals(...TWO_BRICKS)
        table.act('ann', brick(HOMES[0], { clay: 1 }))
        table.act('ann', PASS)
        builders.host()
        expect(table.state.wonder).toEqual(['ann', 'ben', 'ben', null])
    })

    it('cannot lay one by mistake that somebody has come before', () => {
        const { table } = rivals(brick(HOMES[1], { trunks: 1 }, 0))
        table.act('ann', brick(HOMES[0], { clay: 1 }))
        table.act('ann', PASS)
        expect(() => table.act('ben', brick(HOMES[1], { trunks: 1 }, 0))).toThrow(
            'laid a brick first'
        )
        expect(() => table.act('ben', brick(HOMES[1], { trunks: 1 }, 1))).not.toThrow()
    })

    it('only thinks of those who come before and could still lay one', () => {
        const builders = new Builders([{ clay: 1 }, { trunks: 3 }, { stone: 1 }])
        const { table } = builders
        expect(rivalsAtWonder(table.hydrated, 'ann')).toEqual([])
        expect(rivalsAtWonder(table.hydrated, 'cleo')).toEqual(['ann', 'ben'])
        table.act('ann', { ...END, skipWonder: true })
        expect(rivalsAtWonder(table.hydrated, 'cleo')).toEqual(['ben'])
    })
})

describe('a plan for the wonder', () => {
    it('fails only when its turn comes and the price has gone up', () => {
        const builders = new Builders([{ clay: 1 }, { trunks: 3 }, { stone: 1 }])
        const { table } = builders
        table.edit((state) => (state.wonder = bricks(CHEAP_BRICKS - 1)))
        expect(table.hydrated.firstBrickCost).toBe(1)
        table.act('ben', END)
        builders.plan('ben', brick(HOMES[1], { trunks: 1 }), PASS)
        for (const playerId of ['ann', 'cleo']) table.act(playerId, END)
        for (const playerId of ['ann', 'cleo']) table.act(playerId, STAND)
        table.edit((state) => (state.wonder = bricks(CHEAP_BRICKS)))
        builders.position.drop(HOMES[0], { clay: 1 })
        builders.host(['ben'])
        expect(builders.progressOf('ben').kind).toBe('held')
        table.act('ann', brick(HOMES[0], { clay: 2 }))
        expect(table.state.activePlayerIds).toEqual(['ben'])
        expect(builders.progressOf('ben').kind).toBe('broken')
        builders.host(['ben'])
        expect(table.player('ben').plansAhead).toBe(PlanStanding.CalledBack)
        expect(builders.planOf('ben')).toHaveLength(2)
    })

    it('is over when the wonder is finished before its turn', () => {
        const builders = new Builders([{ clay: 1 }, { trunks: 3 }])
        const { table } = builders
        table.edit((state) => (state.wonder = bricks(LAST_BRICK[2] - 1)))
        builders.position.drop(HOMES[0], { clay: 9 })
        table.act('ben', END)
        const cost = table.hydrated.firstBrickCost
        builders.plan('ben', brick(HOMES[1], { trunks: cost }), PASS)
        table.act('ann', END)
        table.act('ann', STAND)
        table.act('ann', brick(HOMES[0], { clay: cost }))
        expect(table.state.machineState).toBe(MachineState.EndOfGame)
        builders.host(['ben'])
        expect(table.processed.filter(isBuyBrick)).toHaveLength(1)
    })

    it('goes on once those who lose a boat to it have said what becomes of that', () => {
        const builders = new Builders([{}, { trunks: 5 }, {}], ARAL.homes, { map: 'aral' })
        const { table, position } = builders
        position.transporter('ann', Kind.Raft, ARAL.sea)
        table.edit((state) => (state.wonder = bricks(IRRIGATION_BRICK - 1)))
        table.act('ben', END)
        builders.plan('ben', ...[2, 3].map((trunks) => brick(ARAL.homes[1], { trunks })), PASS)
        for (const playerId of ['ann', 'cleo']) table.act(playerId, END)
        builders.host()
        expect(table.state.machineState).toBe(MachineState.GivingUpBoats)
        expect(table.state.activePlayerIds).toEqual(['ann'])
        expect(builders.progressOf('ben').kind).toBe('paused')
        expect(table.player('ben').plansAhead).toBe(PlanStanding.Waits)
        table.act('ann', { type: ActionType.GiveUpBoats, transporterIds: [] })
        builders.host()
        expect(table.processed.filter(isBuyBrick)).toHaveLength(2)
        expect(table.state.turn).toBe(2)
    })

    it('stands while a new order of play is set for the wonder', () => {
        const builders = new Builders([{ clay: 1 }, { trunks: 3 }, { stone: 1 }])
        const { table } = builders
        table.act('ben', END)
        builders.plan('ben', ...TWO_BRICKS, PASS)
        for (const playerId of ['ann', 'cleo']) table.act(playerId, END)
        table.act('cleo', { type: ActionType.CallForOrder })
        expect(table.state.machineState).toBe(MachineState.SettingOrder)
        expect(builders.progressOf('ben').kind).toBe('paused')
        while (table.state.machineState === MachineState.SettingOrder) {
            const { asked = [], slots = [] } = table.state.setting ?? {}
            const slot = slots.findLastIndex((taken) => taken === null)
            table.act(
                table.active,
                asked.length > 0
                    ? { type: ActionType.AnswerPrayer, stays: true }
                    : { type: ActionType.ChooseSlot, slot }
            )
        }
        builders.host()
        expect(table.player('ben').plansAhead).toBe(PlanStanding.Waits)
        while (table.state.turn === 1 && table.state.activePlayerIds[0] !== 'ben') {
            table.act(table.active, PASS)
            builders.host()
        }
        expect(table.state.wonder.filter((owner) => owner === 'ben')).toHaveLength(2)
        expect(table.processed.filter(isPassWonder)).not.toHaveLength(0)
    })
})
