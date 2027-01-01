import * as Value from 'typebox/value'
import { nanoid } from 'nanoid'
import {
    PlanStanding,
    PlanningRole,
    type GamePlanning,
    type PlanningAction
} from '../definition/gamePlanning.js'
import type { Game } from '../model/game.js'
import type { GameState, HydratedGameState } from '../model/gameState.js'
import { assert } from '../../util/assertions.js'
import type { Perspective } from '../visibility/valueProjector.js'
import { unprocessed } from './actionReplay.js'
import { withoutActionPositions } from './commutation.js'
import { ActionSource, type GameAction } from './gameAction.js'
import type { ActionCascadeResult, CanonicalActionTransition, GameEngine } from './gameEngine.js'

export type PlanContext<
    T extends GameState = GameState,
    U extends HydratedGameState<T> = HydratedGameState<T>
> = {
    engine: GameEngine<T, U>
    game: Game
    state: T
    playerId: string
    perspective?: Perspective
}

export type PlannedOutcome<T extends GameState = GameState> = {
    /** The planned Action as it was given, whose id the played Action keeps. */
    readonly step: GameAction
    readonly processedActions: readonly GameAction[]
    readonly state: T
}

export type PlanForesight<T extends GameState = GameState> = {
    readonly start: T
    readonly outcomes: readonly PlannedOutcome<T>[]
    /** The first planned Action that no longer works. Everything after it waits for the Player. */
    readonly broken?: GameAction
}

export type PlanProgress =
    | { kind: 'over' }
    /** The game is about something else first, and the plan has to wait for that. */
    | { kind: 'paused' }
    | { kind: 'play' | 'held' | 'asks' | 'broken'; step: GameAction }

type Attempt<T extends GameState> =
    { ok: true; outcome: PlannedOutcome<T> } | { ok: false; reason: string }

function attempt<T extends GameState>(
    step: GameAction,
    execute: (action: GameAction) => ActionCascadeResult<T>
): Attempt<T> {
    try {
        const { processedActions, updatedState } = execute(unprocessed(step))
        return { ok: true, outcome: { step, processedActions, state: updatedState } }
    } catch (error) {
        return { ok: false, reason: error instanceof Error ? error.message : String(error) }
    }
}

function attemptNow<T extends GameState, U extends HydratedGameState<T>>(
    { engine, game, state, perspective }: PlanContext<T, U>,
    step: GameAction
): Attempt<T> {
    return attempt(step, (action) => engine.execute({ action, state, game, perspective }))
}

/** Never canonical, for a position to plan in is not one the game itself could reach. */
function attemptPlanned<T extends GameState, U extends HydratedGameState<T>>(
    { engine, game, perspective }: PlanContext<T, U>,
    state: T,
    step: GameAction
): Attempt<T> {
    return attempt(step, (action) => engine.executeAction({ action, state, game, perspective }))
}

export function foreseePlan<T extends GameState, U extends HydratedGameState<T>>(
    context: PlanContext<T, U>,
    plan: readonly GameAction[]
): PlanForesight<T> | undefined {
    const { planning } = context.engine.runtime
    const start = planning?.planningState(context.state, context.playerId)
    if (planning === undefined || start === undefined) return undefined
    const outcomes: PlannedOutcome<T>[] = []
    let state = start
    for (const step of plan) {
        if (planning.isOvertaken(state, step)) continue
        const attempted = attemptPlanned(context, state, step)
        if (!attempted.ok) return { start, outcomes, broken: step }
        outcomes.push(attempted.outcome)
        state = attempted.outcome.state
    }
    return { start, outcomes }
}

export function planProgress<T extends GameState, U extends HydratedGameState<T>>(
    context: PlanContext<T, U>,
    plan: readonly GameAction[]
): PlanProgress {
    const { engine, state, playerId } = context
    const { planning } = engine.runtime
    if (planning?.standing(state, playerId) === undefined) return { kind: 'over' }
    const start = planning.planningState(state, playerId)
    if (start === undefined) return { kind: 'paused' }
    const step = plan.find((candidate) => !planning.isOvertaken(state, candidate))
    const isForLater = planning.isForLater?.(state, playerId) ?? false
    if (step === undefined) return { kind: isForLater ? 'paused' : 'over' }
    if (isForLater) return { kind: 'held', step }
    if (isAskedFirst(planning, state, playerId, step)) return { kind: 'asks', step }
    if (attemptNow(context, step).ok) return { kind: 'play', step }
    return { kind: attemptPlanned(context, start, step).ok ? 'held' : 'broken', step }
}

const HOST_FIELDS = ['metadata', 'index', 'createdAt', 'updatedAt', 'undoPatch', 'forwardPatch']

/** An Action as a plan keeps it, without what the host adds to it once it is played. */
export function asPlanned(action: GameAction): GameAction {
    const step: GameAction = structuredClone(action)
    for (const [field, value] of Object.entries(step)) {
        if (value === undefined || HOST_FIELDS.includes(field)) Reflect.deleteProperty(step, field)
    }
    return step
}

type Asking<T extends GameState> = Pick<GamePlanning<T>, 'asksFirst' | 'isForLater'>

export function isAskedFirst<T extends GameState>(
    planning: Asking<T>,
    state: T,
    playerId: string,
    step: GameAction
): boolean {
    if (planning.isForLater?.(state, playerId)) return false
    return planning.asksFirst?.(state, step) ?? false
}

/** What is left of a plan. A Player who is to be asked first has not finished after all. */
export function unplayedSteps<T extends GameState>(
    planning: Asking<T> & Pick<GamePlanning<T>, 'finishes' | 'isOvertaken'>,
    state: T,
    playerId: string,
    plan: readonly GameAction[]
): readonly GameAction[] {
    const left = plan.filter((step) => !planning.isOvertaken(state, step))
    const next = left.at(0)
    return next !== undefined && isAskedFirst(planning, state, playerId, next)
        ? left.filter((step) => !planning.finishes(step))
        : left
}

export type PlanMove = {
    readonly action: GameAction
    readonly rest: readonly GameAction[]
}

/**
 * The Action that takes a plan on in the real position: the next planned one, or one that has the
 * Player wait for it or hands the turn back. Undefined when the plan has to wait. Played again and
 * again it always comes to an end.
 */
export function nextPlanMove<T extends GameState, U extends HydratedGameState<T>>(
    context: PlanContext<T, U>,
    plan: readonly GameAction[]
): PlanMove | undefined {
    const { engine, state, playerId } = context
    const { planning } = engine.runtime
    const standing = planning?.standing(state, playerId)
    if (planning === undefined || standing === undefined) return undefined
    const isWaiting = standing === PlanStanding.Waits
    if (isWaiting && planning.isForLater?.(state, playerId)) return undefined
    const as = (role: PlanningRole, rest = plan): PlanMove => ({
        action: createPlanningAction(context, role),
        rest
    })
    const progress = planProgress(context, plan)
    switch (progress.kind) {
        case 'paused':
            return undefined
        case 'over':
            return isWaiting ? as(PlanningRole.Ends, []) : undefined
        case 'play':
            return { action: progress.step, rest: plan.slice(plan.indexOf(progress.step) + 1) }
        case 'held':
            return !isWaiting && state.activePlayerIds.includes(playerId)
                ? as(PlanningRole.GoesOn)
                : undefined
        case 'asks':
            return isWaiting
                ? as(PlanningRole.Fails, unplayedSteps(planning, state, playerId, plan))
                : undefined
        case 'broken':
            return isWaiting ? as(PlanningRole.Fails) : undefined
    }
}

const MAX_MOVES_AT_ONCE = 400

export type PlansToPlay = {
    readonly playerIds: readonly string[]
    /** Those whose plans may go on from what the others' plans have done. */
    readonly followers?: readonly string[]
    /** Those who get their turn back for a failure. For others its cause may yet be taken back. */
    readonly failing?: readonly string[]
}

export type PlansPlayed<T extends GameState = GameState> = {
    readonly result: ActionCascadeResult<T>
    /** Nothing for those whose moves have put an end to their planning. */
    readonly left: ReadonlyMap<string, readonly GameAction[]>
    /** The planned Actions among them, without those that finished a turn or a part of it. */
    readonly midTurnStepIds: ReadonlySet<string>
}

export function playPlans<T extends GameState, U extends HydratedGameState<T>>(
    { engine, game, state: before }: Pick<PlanContext<T, U>, 'engine' | 'game' | 'state'>,
    { playerIds, followers = [], failing = [] }: PlansToPlay,
    planOf: (playerId: string) => readonly GameAction[]
): PlansPlayed<T> | undefined {
    const { planning } = engine.runtime
    const left = new Map<string, readonly GameAction[]>()
    const midTurnStepIds = new Set<string>()
    const transitions: CanonicalActionTransition<T>[] = []
    let state = before
    const goOn = (playerId: string): boolean => {
        const context = { engine, game, state, playerId }
        const move = nextPlanMove(context, left.get(playerId) ?? planOf(playerId))
        if (move === undefined) return false
        const { action, rest } = move
        const isFailure = planning?.planningRole(action) === PlanningRole.Fails
        if (isFailure && !failing.includes(playerId)) return false
        const { actionCascade, updatedState } = engine.executeCanonicalAction({
            action,
            state,
            game
        })
        assert(transitions.length < MAX_MOVES_AT_ONCE, 'The plans never come to an end')
        transitions.push(...actionCascade.transitions)
        if (planning?.planningRole(action) === undefined && !planning?.finishes(action)) {
            midTurnStepIds.add(action.id)
        }
        const isOver = planning?.standing(updatedState, playerId) === undefined
        left.set(playerId, isOver ? [] : rest)
        state = updatedState
        return true
    }
    for (let count = -1; count < transitions.length;) {
        count = transitions.length
        for (const playerId of before.turnManager.turnOrder) {
            const isFollower = left.size > 0 && followers.includes(playerId)
            while ((isFollower || playerIds.includes(playerId)) && goOn(playerId));
        }
    }
    if (transitions.length === 0) return undefined
    return {
        result: {
            processedActions: transitions.map(({ action }) => action),
            updatedState: state,
            actionCascade: { before, transitions }
        },
        left,
        midTurnStepIds
    }
}

export type ActionTiming = 'now' | 'planned' | { invalid: string }

/**
 * Whether an Action a Player takes where they plan can be played at once. That needs a position
 * that allows it, and a plan that comes to the same with the Action before it as after it.
 */
export function actionTiming<T extends GameState, U extends HydratedGameState<T>>(
    context: PlanContext<T, U>,
    plan: readonly GameAction[],
    action: GameAction
): ActionTiming {
    const { planning } = context.engine.runtime
    const now = attemptNow(context, action)
    const foreseen = planning?.canPlan(action) ? foreseePlan(context, plan) : undefined
    if (planning === undefined || foreseen === undefined) {
        return now.ok ? 'now' : { invalid: now.reason }
    }
    const working = foreseen.outcomes.map(({ step }) => step)
    if (now.ok && working.length === 0) return 'now'
    const after = attemptPlanned(context, foreseen.outcomes.at(-1)?.state ?? foreseen.start, action)
    if (!after.ok) return now.ok ? 'now' : { invalid: after.reason }
    if (!now.ok) return 'planned'
    const before = foreseePlan(context, [action, ...working])
    const last = before?.broken ? undefined : before?.outcomes.at(-1)
    return last !== undefined && isSamePosition(planning, last.state, after.outcome.state)
        ? 'now'
        : 'planned'
}

function isSamePosition(
    { unordered }: Pick<GamePlanning, 'unordered'>,
    one: GameState,
    other: GameState
): boolean {
    const inOneOrder = (state: GameState) =>
        Object.fromEntries(
            Object.entries(withoutActionPositions(state)).map(([name, value]) => [
                name,
                unordered.includes(name) && Array.isArray(value) ? sorted(value) : value
            ])
        )
    return Value.Equal(inOneOrder(one), inOneOrder(other))
}

function sorted(values: readonly unknown[]): unknown[] {
    return values
        .map((value) => ({ value, key: JSON.stringify(value) }))
        .toSorted((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
        .map(({ value }) => value)
}

/**
 * What the plans of those are who start one with `actions`, and of those whose start is `undone`:
 * the `plan` that came along, and nothing.
 */
export function startedPlans(
    planning: Pick<GamePlanning, 'planningRole'>,
    {
        actions = [],
        undone = [],
        plan = []
    }: {
        actions?: readonly GameAction[]
        undone?: readonly GameAction[]
        plan?: readonly GameAction[]
    }
): ReadonlyMap<string, readonly GameAction[]> {
    const starters = (among: readonly GameAction[]) =>
        among
            .filter((action) => planning.planningRole(action) === PlanningRole.Starts)
            .flatMap(({ playerId }) => playerId ?? [])
    const plans = new Map<string, readonly GameAction[]>()
    for (const playerId of starters(undone)) plans.set(playerId, [])
    for (const playerId of starters(actions)) plans.set(playerId, plan)
    return plans
}

/** Leaves out what the host records to have a plan go on or end, which is no move of its Player. */
export function withoutHostPlanning(
    planning: Pick<GamePlanning, 'planningRole'> | undefined,
    actions: readonly GameAction[]
): readonly GameAction[] {
    if (planning === undefined) return actions
    return actions.filter((action) => {
        const role = planning.planningRole(action)
        return role === undefined || role === PlanningRole.Starts
    })
}

export function createPlanningAction<T extends GameState, U extends HydratedGameState<T>>(
    { engine, game, state, playerId }: PlanContext<T, U>,
    role: PlanningRole
): GameAction {
    const { planning } = engine.runtime
    if (planning === undefined) throw Error('This title does not plan ahead')
    const action: PlanningAction = planning.planningAction(state, role)
    return { ...action, id: nanoid(), gameId: game.id, playerId, source: ActionSource.User }
}
