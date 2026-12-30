import { describe, expect, it } from 'vitest'
import { PlanStanding, PlanningRole } from '../definition/gamePlanning.js'
import type { GameAction } from './gameAction.js'
import {
    actionTiming,
    createPlanningAction,
    foreseePlan,
    nextPlanMove,
    planProgress,
    playPlans,
    startedPlans,
    unplayedSteps,
    withoutHostPlanning
} from './plannedActions.js'
import {
    createPavingGame,
    done,
    pave,
    pavingGameRuntime,
    type PavingGameState
} from './tests/pavingGame.js'

function table() {
    const { engine, game, state: initial } = createPavingGame()
    let state: PavingGameState = initial
    const act = (action: GameAction) => {
        state = engine.executeCanonicalAction({ action, state, game }).updatedState
    }
    const context = (playerId: string) => ({ engine, game, state, playerId })
    const startPlan = (playerId: string) =>
        act(createPlanningAction(context(playerId), PlanningRole.Starts))
    const playPlan = (playerId: string, plan: readonly GameAction[]) => {
        const played: GameAction[] = []
        let rest = plan
        for (;;) {
            const move = nextPlanMove(context(playerId), rest)
            if (move === undefined) return { played, rest }
            act(move.action)
            played.push(move.action)
            rest = move.rest
        }
    }
    return { act, context, startPlan, playPlan }
}

const typesOf = (actions: readonly GameAction[]) => actions.map(({ type }) => type)

describe('An Action where others may stand in the way', () => {
    it('is played at once when nobody does', () => {
        const { context } = table()
        expect(actionTiming(context('p2'), [], pave('d', 'p2'))).toBe('now')
    })

    it('is planned when somebody holds it up', () => {
        const { context } = table()
        expect(actionTiming(context('p2'), [], pave('a', 'p2'))).toBe('planned')
    })

    it('is played at once beside a plan that it does not touch', () => {
        const { context, startPlan } = table()
        startPlan('p2')
        expect(actionTiming(context('p2'), [pave('a', 'p2')], pave('d', 'p2'))).toBe('now')
    })

    it('is planned when it would change what the plan before it comes to', () => {
        const { context, startPlan } = table()
        startPlan('p2')
        expect(actionTiming(context('p2'), [pave('a', 'p2')], done('p2'))).toBe('planned')
    })

    it('is refused where neither the game nor the plan allows it', () => {
        const { act, context } = table()
        act(pave('d', 'p1'))
        expect(actionTiming(context('p2'), [], pave('d', 'p2'))).toEqual({
            invalid: 'That field is paved'
        })
    })
})

describe('Plans that are played together', () => {
    const plans: Record<string, GameAction[]> = { p2: [pave('a', 'p2'), pave('d', 'p2')] }
    const play = (failing: string[]) => {
        const { act, context, startPlan } = table()
        startPlan('p2')
        for (const action of [pave('d', 'p1'), done('p1')]) act(action)
        const played = playPlans(
            context('p2'),
            { playerIds: ['p2'], failing },
            (playerId) => plans[playerId]
        )
        return typesOf(played?.result.processedActions ?? [])
    }

    it('leave nothing of a plan whose Player has finished', () => {
        const { context, startPlan } = table()
        startPlan('p2')
        const plan = [pave('d', 'p2'), done('p2'), pave('e', 'p2')]
        const played = playPlans(context('p2'), { playerIds: ['p2'] }, () => plan)
        expect(typesOf(played?.result.processedActions ?? [])).toEqual(['pave', 'done'])
        expect(played?.left.get('p2')).toEqual([])
    })

    it('hand a turn back only to those whose failure has had its time', () => {
        expect(play([])).toEqual(['pave'])
        expect(play(['p2'])).toEqual(['pave', 'endPlan'])
    })
})

describe('A plan for later', () => {
    function late(plans: PlanStanding) {
        const { act, context, startPlan } = table()
        if (plans === PlanStanding.Waits) startPlan('p2')
        act(pave('d', 'p1'))
        const { state, ...rest } = context('p2')
        return { ...rest, state: { ...state, late: ['p2'], plans: { p2: plans } } }
    }
    const plan = [pave('d', 'p2')]

    it('waits for its time even while it would not work', () => {
        const waiting = late(PlanStanding.Waits)
        expect(planProgress(waiting, plan)).toEqual({ kind: 'held', step: plan[0] })
        expect(nextPlanMove(waiting, plan)).toBeUndefined()
        const { state } = waiting
        expect(planProgress({ ...waiting, state: { ...state, late: [] } }, plan).kind).toBe(
            'broken'
        )
    })

    it('waits again when it was handed back', () => {
        const move = nextPlanMove(late(PlanStanding.CalledBack), plan)
        expect(move).toMatchObject({ action: { type: 'planAhead', goesOn: true }, rest: plan })
    })

    it('leaves a Player waiting who has planned nothing yet', () => {
        expect(planProgress(late(PlanStanding.Waits), [])).toEqual({ kind: 'paused' })
    })
})

describe('A Player who wants to be asked first', () => {
    const [asking, finishing] = [{ ...pave('d', 'p2'), after: 0 }, done('p2')]
    const plan = [asking, finishing]

    it('gets the turn back before the Action, and has not finished', () => {
        const { act, context, startPlan } = table()
        startPlan('p2')
        act(pave('e', 'p3'))
        expect(planProgress(context('p2'), plan)).toEqual({ kind: 'asks', step: asking })
        const { action, rest } = nextPlanMove(context('p2'), plan) ?? {}
        expect(action).toMatchObject({ type: 'endPlan', failed: true })
        expect(rest).toEqual([asking])
        if (action) act(action)
        expect(nextPlanMove(context('p2'), [asking])).toBeUndefined()
    })

    it('is not asked as long as there is no reason to', () => {
        const { context, startPlan } = table()
        const planning = pavingGameRuntime.planning
        startPlan('p2')
        expect(planProgress(context('p2'), plan)).toEqual({ kind: 'play', step: asking })
        const { state } = context('p2')
        expect(planning && unplayedSteps(planning, state, 'p2', plan)).toEqual(plan)
    })
})

describe('The Actions that plan', () => {
    const { context } = table()
    const { planning } = context('p2').engine.runtime
    if (!planning) throw Error('Expected a title that plans')
    const make = (role: PlanningRole) => createPlanningAction(context('p2'), role)

    it('are no moves of their Player, apart from the one that starts a plan', () => {
        const start = make(PlanningRole.Starts)
        const roles = [PlanningRole.GoesOn, PlanningRole.Ends, PlanningRole.Fails]
        const move = pave('d', 'p2')
        const actions = [start, move, ...roles.map(make)]
        expect(withoutHostPlanning(planning, actions)).toEqual([start, move])
        expect(withoutHostPlanning(undefined, actions)).toEqual(actions)
    })

    it('start a plan with what comes along, and leave it empty when they are undone', () => {
        const actions = [make(PlanningRole.Starts)]
        const plan = [pave('a', 'p2')]
        expect(startedPlans(planning, { actions, plan })).toEqual(new Map([['p2', plan]]))
        expect(startedPlans(planning, { undone: actions })).toEqual(new Map([['p2', []]]))
        expect(startedPlans(planning, { actions: [make(PlanningRole.GoesOn)], plan }).size).toBe(0)
    })
})

describe('A plan', () => {
    it('shows the position as if all of it had been played', () => {
        const { context, startPlan } = table()
        startPlan('p2')
        const foreseen = foreseePlan(context('p2'), [pave('a', 'p2'), pave('c', 'p2')])
        expect(foreseen?.broken).toBeUndefined()
        expect(foreseen?.outcomes.at(-1)?.state.paved).toEqual({ a: 'p2', c: 'p2' })
        expect(context('p2').state.paved).toEqual({})
    })

    it('waits until those in the way are done, and is then played as far as it goes', () => {
        const { act, context, startPlan, playPlan } = table()
        const plan = [pave('a', 'p2'), pave('b', 'p2'), pave('c', 'p2')]
        startPlan('p2')
        expect(planProgress(context('p2'), plan)).toEqual({ kind: 'held', step: plan[0] })
        expect(nextPlanMove(context('p2'), plan)).toBeUndefined()
        act(done('p1'))
        expect(planProgress(context('p2'), plan)).toEqual({ kind: 'play', step: plan[0] })
        expect(playPlan('p2', plan)).toEqual({ played: plan.slice(0, 2), rest: [plan[2]] })
    })

    it('keeps what still works and shows the Action that does not', () => {
        const { act, context, startPlan } = table()
        const plan = [pave('a', 'p2'), pave('b', 'p2'), pave('d', 'p2')]
        startPlan('p2')
        act(pave('b', 'p1'))
        const foreseen = foreseePlan(context('p2'), plan)
        expect(foreseen?.outcomes.map(({ step }) => step.id)).toEqual(['p2-a'])
        expect(foreseen?.broken).toEqual(plan[1])
        expect(planProgress(context('p2'), plan).kind).toBe('held')
        expect(planProgress(context('p2'), plan.slice(1)).kind).toBe('broken')
    })

    it('hands the turn back once an Action no longer works', () => {
        const { act, context, startPlan, playPlan } = table()
        const plan = [pave('a', 'p2'), pave('b', 'p2')]
        startPlan('p2')
        for (const step of [pave('b', 'p1'), done('p1')]) act(step)
        const { played, rest } = playPlan('p2', plan)
        expect(typesOf(played)).toEqual(['pave', 'endPlan'])
        expect(played.at(-1)).toMatchObject({ failed: true })
        expect(rest).toEqual([plan[1]])
        expect(context('p2').state.activePlayerIds).toContain('p2')
    })

    it('hands the turn back once it is played', () => {
        const { act, context, startPlan, playPlan } = table()
        startPlan('p2')
        expect(context('p2').state.activePlayerIds).not.toContain('p2')
        act(done('p1'))
        const { played, rest } = playPlan('p2', [pave('a', 'p2')])
        expect(typesOf(played)).toEqual(['pave', 'endPlan'])
        expect(rest).toEqual([])
        expect(context('p2').state.activePlayerIds).toContain('p2')
    })

    it('has its Player wait again when it was handed back and works after all', () => {
        const { act, context, startPlan, playPlan } = table()
        startPlan('p2')
        playPlan('p2', [])
        const plan = [pave('a', 'p2')]
        const { played, rest } = playPlan('p2', plan)
        expect(played).toMatchObject([{ type: 'planAhead', goesOn: true }])
        expect(rest).toEqual(plan)
        expect(context('p2').state.activePlayerIds).not.toContain('p2')
        act(done('p1'))
        expect(typesOf(playPlan('p2', rest).played)).toEqual(['pave', 'endPlan'])
    })

    it('ends with the round', () => {
        const { act, context, startPlan } = table()
        startPlan('p2')
        for (const playerId of ['p1', 'p3', 'p2']) act(done(playerId))
        expect(context('p2').state.round).toBe(2)
        expect(planProgress(context('p2'), [pave('a', 'p2')])).toEqual({ kind: 'over' })
        expect(nextPlanMove(context('p2'), [pave('a', 'p2')])).toBeUndefined()
    })
})
