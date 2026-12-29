import {
    ActionSource,
    actionTiming,
    assertExists,
    PlanStanding,
    foreseePlan,
    nextPlanMove,
    planProgress,
    type GameAction
} from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { BuildingType, SchoolSite } from '../components/buildings.js'
import { goodsOf } from '../components/goods.js'
import { Module } from '../components/modules.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { isSkipPhase } from '../actions/phases.js'
import { undecidedOn } from '../model/conflicts.js'
import { Phase } from '../model/phases.js'
import { Position, from } from '../testing/position.js'
import { engine, type Move, type Table } from '../testing/table.js'
import { ActionType } from './actions.js'
import { heldUpBy, RoadsAndBoatsPlanning } from './planning.js'
import { MachineState } from './states.js'

// Ann comes first, on the tile with the goods that ben wants. Cleo stands aside.
function corridor({ phase = Phase.Movement, seats = 3, wood = 1 } = {}) {
    const position = new Position({ rows: [[0, 'p p p p p p p p p p']], phase }, seats)
    const ann = position.transporter('ann', Kind.Donkey, '1,0/0')
    const ben = position.transporter('ben', Kind.Donkey, '1,0/0')
    const second = position.transporter('ben', Kind.Donkey, '9,0/0')
    if (seats > 2) position.transporter('cleo', Kind.Donkey, '5,0/0')
    position.drop('1,0/0', { trunks: wood })
    const load = (transporterId: string): Move => ({
        type: ActionType.MoveGoods,
        transporterId,
        from: '1,0/0',
        to: transporterId,
        goods: goodsOf({ trunks: 1 })
    })
    return { table: position.table, position, ann, ben, second, load }
}

// Ben can build in two places, and ann could still come to the first.
function builders() {
    const position = new Position({ rows: [[0, 'w p p p p p p p w']], phase: Phase.Building }, 2)
    position.transporter('ann', Kind.Donkey, '0,0/0')
    const [first, second] = ['0,0/0', '8,0/0'].map((place) => {
        position.transporter('ben', Kind.Donkey, place)
        position.drop(place, { boards: 1 })
        const payment = [from(place, { boards: 1 })]
        return { type: ActionType.Build, building: BuildingType.Woodcutter, place, payment }
    })
    return { table: position.table, first, second }
}

let steps = 0
function planned({ state }: Table, playerId: string, move: Move): GameAction {
    steps += 1
    return {
        id: `p${steps}`,
        gameId: state.gameId,
        source: ActionSource.User,
        playerId,
        simultaneousGroupId: `turn-${state.turn}`,
        ...move
    }
}

const contextOf = ({ game, state }: Table, playerId: string) => ({ engine, game, state, playerId })
const end = (phase: Phase): Move => ({ type: ActionType.EndPhase, phase })
const plan: Move = { type: ActionType.PlanAhead }
const endPlan: Move = { type: ActionType.EndPlan }

describe('planning ahead', () => {
    it('plays at once what nobody holds up, and plans the rest', () => {
        const { table, ben, load } = corridor()
        const context = contextOf(table, 'ben')
        const held = planned(table, 'ben', load(ben))
        expect(actionTiming(context, [], held)).toBe('planned')
        const free = planned(table, 'ben', {
            type: ActionType.EndPhase,
            phase: Phase.Movement
        })
        expect(actionTiming(context, [], free)).toBe('now')
        expect(actionTiming(context, [held], free)).toBe('planned')
    })

    it('finishes with the end of a phase only', () => {
        const { table, ben, load } = corridor()
        const planning = new RoadsAndBoatsPlanning()
        const ends = [Phase.Movement, Phase.Building].map((phase) =>
            planned(table, 'ben', end(phase))
        )
        expect(ends.map((step) => planning.finishes(step))).toEqual([true, true])
        expect(planning.finishes(planned(table, 'ben', load(ben)))).toBe(false)
    })

    it('refuses what would not work even with everybody else done', () => {
        const { table, ben } = corridor()
        const nonsense = planned(table, 'ben', {
            type: ActionType.MoveGoods,
            transporterId: ben,
            from: '1,0/0',
            to: ben,
            goods: goodsOf({ gold: 1 })
        })
        expect(actionTiming(contextOf(table, 'ben'), [], nonsense)).toHaveProperty('invalid')
    })

    it('lets the planner play on while they wait', () => {
        const { table, second } = corridor()
        table.act('ben', plan)
        expect(table.state.activePlayerIds).not.toContain('ben')
        const far = { type: ActionType.Move, transporterId: second, geese: 0 }
        table.act('ben', { ...far, path: [{ place: '8,0/0' }] })
        expect(table.hydrated.transporter(second).place).toBe('8,0/0')
        expect(table.state.activePlayerIds).not.toContain('ben')
    })

    it('foresees the rest of the turn without playing on for anybody else', () => {
        const { table } = corridor({ wood: 0 })
        table.act('ben', plan)
        const steps = [planned(table, 'ben', end(Phase.Movement))]
        const foreseen = foreseePlan(contextOf(table, 'ben'), steps)
        expect(foreseen?.broken).toBeUndefined()
        const last = foreseen?.outcomes.at(-1)
        expect(last?.processedActions.filter(isSkipPhase)).toHaveLength(1)
        const byId = (id: string) => last?.state.players.find(({ playerId }) => playerId === id)
        expect(byId('ben')).toMatchObject({ phase: Phase.Wonder })
        expect(byId('ann')).toMatchObject({ phase: Phase.Movement })
        expect(last?.state.activePlayerIds).toEqual(['ann', 'cleo'])
        expect(last?.state.machineState).toBe(MachineState.Working)
    })

    it('plays a planned Action once the ground is clear', () => {
        const { table, ben, load } = corridor()
        const step = planned(table, 'ben', load(ben))
        table.act('ben', plan)
        expect(planProgress(contextOf(table, 'ben'), [step])).toMatchObject({ kind: 'held' })
        table.act('ann', end(Phase.Movement))
        table.act('ann', end(Phase.Building))
        expect(planProgress(contextOf(table, 'ben'), [step])).toMatchObject({ kind: 'play' })
    })

    it('stops at an Action that somebody else has made impossible', () => {
        const { table, ann, ben, load } = corridor()
        const step = planned(table, 'ben', load(ben))
        table.act('ben', plan)
        table.act('ann', load(ann))
        expect(planProgress(contextOf(table, 'ben'), [step])).toMatchObject({ kind: 'broken' })
        const foreseen = foreseePlan(contextOf(table, 'ben'), [step])
        expect(foreseen).toMatchObject({ outcomes: [], broken: step })
    })

    it('goes on waiting when it was handed back and has something to wait for', () => {
        const { table, ben, load } = corridor()
        const step = planned(table, 'ben', load(ben))
        table.act('ben', plan)
        table.act('ben', endPlan)
        expect(table.state.activePlayerIds).toContain('ben')
        expect(nextPlanMove(contextOf(table, 'ben'), [step])?.action).toMatchObject({
            type: ActionType.PlanAhead,
            source: ActionSource.User,
            simultaneousGroupId: 'turn-1',
            goesOn: true
        })
    })

    it('goes on once somebody has produced where it leads', () => {
        const position = new Position({ rows: [[0, 'p p p p p p p p']] }, 3)
        const donkey = position.transporter('ann', Kind.Donkey, '2,0/0')
        position.transporter('ben', Kind.Donkey, '7,0/0')
        position.transporter('cleo', Kind.Donkey, '1,0/0')
        position.drop('1,0/0', { trunks: 1 })
        const { table } = position
        table.edit((state) => state.getPlayerState('cleo').startTurn(Phase.Production))
        const path = [{ place: '1,0/0' }]
        const move = { type: ActionType.Move, transporterId: donkey, geese: 0, path }
        const step = planned(table, 'ann', move)
        expect(actionTiming(contextOf(table, 'ann'), [], step)).toBe('planned')
        table.act('ann', plan)
        expect(nextPlanMove(contextOf(table, 'ann'), [step])).toBeUndefined()
        table.act('cleo', end(Phase.Production))
        expect(nextPlanMove(contextOf(table, 'ann'), [step])?.action).toEqual(step)
    })

    it('plays at once what does not touch the building it has planned', () => {
        const { table, first, second } = builders()
        const [held, free] = [first, second].map((move) => planned(table, 'ben', move))
        const context = contextOf(table, 'ben')
        expect(actionTiming(context, [], held)).toBe('planned')
        expect(actionTiming(context, [held], free)).toBe('now')
    })

    it('names whom a planned Action waits for', () => {
        const { table, ben, second, load } = corridor()
        const held = planned(table, 'ben', load(ben))
        const context = contextOf(table, 'ben')
        const state = foreseePlan(context, [held])?.start
        assertExists(state, 'Ben can plan ahead')
        expect(heldUpBy({ ...context, state }, held)).toEqual(['ann'])
        const path = [{ place: '8,0/0' }]
        const free = { type: ActionType.Move, transporterId: second, geese: 0, path }
        expect(heldUpBy({ ...context, state }, planned(table, 'ben', free))).toEqual([])
    })

    it('leaves an exchange to answer with a turn that is planned to its end', () => {
        const { table } = corridor()
        const steps = [Phase.Movement, Phase.Building].map((phase) =>
            planned(table, 'ben', end(phase))
        )
        const lastOf = () => foreseePlan(contextOf(table, 'ben'), steps)?.outcomes.at(-1)?.state
        table.act('ben', plan)
        expect(lastOf()?.activePlayerIds).not.toContain('ben')
        table.edit((state) => {
            const [ann, ben] = state.transporters
            state.exchanges.push({
                id: 'asked',
                fromId: 'ann',
                toId: 'ben',
                transporterId: ann.id,
                otherId: ben.id,
                handovers: []
            })
            for (const player of state.players) player.acceptsOrder = true
        })
        expect(lastOf()?.activePlayerIds).toContain('ben')
    })

    it('drops the end of a phase that has ended by itself', () => {
        const { table } = corridor()
        table.act('ben', plan)
        const steps = [planned(table, 'ben', end(Phase.Movement))]
        table.act('ben', end(Phase.Movement))
        expect(planProgress(contextOf(table, 'ben'), steps)).toEqual({ kind: 'over' })
        expect(nextPlanMove(contextOf(table, 'ben'), steps)).toMatchObject({
            action: { type: ActionType.EndPlan },
            rest: []
        })
    })
})

describe('whoever plans ahead', () => {
    it('lets the order of play stand up to the wonder', () => {
        const { table } = corridor()
        table.edit((state) => {
            for (const player of state.players) player.acceptsOrder = false
        })
        expect(table.player('ben').acceptsOrder).toBe(false)
        table.act('ben', plan)
        table.act('cleo', { type: ActionType.LetOrderStand })
        table.act('ben', end(Phase.Movement))
        expect(table.player('ben').acceptsOrder).toBe(true)
        expect(() => table.act('ben', { type: ActionType.CallForOrder })).toThrow()
    })

    it('chooses a place when somebody else asks for a new order', () => {
        const { table } = corridor()
        table.edit((state) => {
            state.getPlayerState('cleo').acceptsOrder = false
        })
        table.act('ben', plan)
        table.act('cleo', { type: ActionType.CallForOrder })
        expect(table.state.machineState).toBe(MachineState.SettingOrder)
        expect(planProgress(contextOf(table, 'ben'), [])).toEqual({ kind: 'paused' })
        expect(nextPlanMove(contextOf(table, 'ben'), [])).toBeUndefined()
        expect(table.player('ben').plansAhead).toBe(PlanStanding.Waits)
    })

    it('starts the next turn without a plan', () => {
        const { table } = corridor()
        table.act('ben', plan)
        table.edit((state) => state.getPlayerState('ben').startTurn(Phase.Production))
        expect(table.player('ben').plansAhead).toBeUndefined()
        expect(table.player('ben').acceptsOrder).toBe(false)
    })

    it('has the production behind them', () => {
        const { table } = corridor({ phase: Phase.Production })
        const { planning } = engine.runtime
        expect(planning?.planningState(table.state, 'ben')).toBeUndefined()
        expect(() => table.act('ben', plan)).toThrow('another phase')
    })

    // There is one of each kind, so the other tile that still has room for it counts too.
    it('waits for whoever could still build the only business school of a kind', () => {
        const position = new Position({
            rows: [[0, 'w p p w']],
            phase: Phase.Building,
            config: { [Module.Management]: true }
        })
        position.transporter('ann', Kind.Donkey, '3,0/0')
        position.transporter('ben', Kind.Donkey, '0,0/0')
        position.drop('0,0/0', { boards: 2 })
        const { table } = position
        const step = planned(table, 'ben', {
            type: ActionType.Build,
            building: BuildingType.BusinessSchool,
            place: '0,0/0',
            payment: [from('0,0/0', { boards: 2 })],
            school: SchoolSite.Woods
        })
        expect(actionTiming(contextOf(table, 'ben'), [], step)).toBe('planned')
        expect(heldUpBy(contextOf(table, 'ben'), step)).toEqual(['ann'])
    })

    it('is asked about the order of the wonder like anybody else', () => {
        const { table } = corridor({ wood: 0 })
        table.act('ben', plan)
        table.edit((state) => state.getPlayerState('ben').startPhase(Phase.Wonder))
        expect(table.player('ben').plansAhead).toBe(PlanStanding.CalledBack)
        expect(table.player('ben').acceptsOrder).toBe(false)
    })

    it('can still ask for an order in the wonder that others have to wait for', () => {
        const { table } = corridor()
        table.act('ben', plan)
        expect(undecidedOn(table.hydrated, Phase.Building)).not.toContain('ben')
        expect(undecidedOn(table.hydrated, Phase.Wonder)).toContain('ben')
    })

    // Nobody can reach the ground of a docked boat, yet it cannot take on goods before the last wall.
    it('waits where nobody is in the way of anything they could do on their own', () => {
        const position = new Position({ rows: [[0, 's p p p p p p']], phase: Phase.Building })
        position.transporter('ann', Kind.Raft, '0,0/0')
        const boat = position.transporter('ben', Kind.Raft, '1,0/0', { dock: 3 })
        position.drop('1,0/0', { trunks: 1 })
        const { table } = position
        const step = planned(table, 'ben', {
            type: ActionType.MoveGoods,
            transporterId: boat,
            from: '1,0/0',
            to: boat,
            goods: goodsOf({ trunks: 1 })
        })
        expect(actionTiming(contextOf(table, 'ben'), [], step)).toBe('planned')
        table.act('ben', plan)
        expect(planProgress(contextOf(table, 'ben'), [step]).kind).toBe('held')
    })

    it('waits only once, so that no second plan takes the place of the first', () => {
        const { table } = corridor()
        table.act('ben', plan)
        expect(() => table.act('ben', plan)).toThrow('already waits for their plan')
    })

    it('is not called back by anything but the host', () => {
        const { table } = corridor()
        table.act('ben', plan)
        table.act('ann', end(Phase.Movement))
        table.act('ann', end(Phase.Building))
        expect(table.player('ben').isWaiting).toBe(true)
        expect(table.state.activePlayerIds).toEqual(['cleo'])
    })

    it('is the one to act once everybody waits', () => {
        const { table } = corridor()
        for (const playerId of ['ann', 'ben', 'cleo']) table.act(playerId, plan)
        expect(table.state.activePlayerIds).toEqual(['ann', 'ben', 'cleo'])
        expect(table.player('ben').isWaiting).toBe(true)
        table.act('ben', endPlan)
        expect(table.state.activePlayerIds).toEqual(['ben'])
    })

    it('sees what became of a plan before their phase ends by itself', () => {
        const { table } = corridor({ phase: Phase.Building, seats: 2 })
        table.act('ben', plan)
        table.edit((state) => {
            state.getPlayerState('ben').begun = false
        })
        table.act('ann', end(Phase.Building))
        expect(table.player('ben').phase).toBe(Phase.Building)
        table.act('ben', { ...endPlan, failed: true })
        expect(table.player('ben').phase).toBe(Phase.Building)
        expect(table.state.activePlayerIds).toContain('ben')
    })

    it('is done with a phase that has nothing left for them once the plan is over', () => {
        const { table } = corridor({ seats: 2, wood: 0 })
        table.act('ann', end(Phase.Movement))
        table.act('ben', plan)
        table.act('ben', end(Phase.Movement))
        expect(table.player('ben').phase).toBe(Phase.Building)
        table.act('ben', endPlan)
        expect(table.processed).toContainEqual(
            expect.objectContaining({
                type: ActionType.SkipPhase,
                playerId: 'ben',
                phase: Phase.Building
            })
        )
    })

    it('plays with others at more than one screen', () => {
        const { table } = corridor()
        table.edit((state) => {
            state.oneAtATime = true
        })
        expect(engine.runtime.planning?.planningState(table.state, 'ben')).toBeUndefined()
    })
})
