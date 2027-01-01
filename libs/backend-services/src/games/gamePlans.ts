import {
    ActionSource,
    GameEngine,
    MAX_PLAN_LENGTH,
    MAX_PLAN_BYTES,
    PlanStanding,
    PlanningRole,
    asPlanned,
    nextPlanMove,
    playPlans,
    startedPlans,
    withoutHostPlanning,
    type ActionCascadeResult,
    type Game,
    type GameAction,
    type GameDefinition,
    type GamePlanning,
    type GameState,
    type PlanEditResult,
    type PlansToPlay,
    type PlayerPlan
} from '@tabletop/common'
import { Type, type Static } from 'typebox'
import * as Value from 'typebox/value'
import type { StoredPlan, WaitingPlans } from '../persistence/model/storedPlan.js'
import type { TaskService } from '../tasks/taskService.js'
import { DisallowedActionError, GameUpdateCollisionError } from './errors.js'
import type { UserIdByPlayerId } from './replayLedger.js'

/** How long others have to take a move back before a plan goes on from it. */
export const PLAN_DELAY_MS = 60_000

export const PlayPlansTask = Type.Object(
    { gameId: Type.String(), dueAt: Type.Number() },
    { additionalProperties: false }
)
export type PlayPlansTask = Static<typeof PlayPlansTask>

export type PlanDocuments = ReadonlyMap<string, StoredPlan | undefined>
export type PlanUpdate = { userId: string; plan: PlayerPlan }

export type PlanWrite =
    | {
          readonly steps: readonly GameAction[]
          /** The plan the write builds on. It has to stand still, and be of whoever holds the seat. */
          readonly basis?: { readonly userId: string; readonly revision: number }
      }
    /** The plan as it stands, without these Actions. */
    | { readonly leavingOut: ReadonlySet<string> }
export type PlanWrites = ReadonlyMap<string, PlanWrite>

export type PlanChange = {
    readonly waiting: WaitingPlans
    readonly documents: ReadonlyMap<string, StoredPlan>
    readonly updates: readonly PlanUpdate[]
    readonly newlyDueAt?: number
}

export class PlanKeeper {
    private readonly engine: GameEngine

    static forTitle(definition: GameDefinition): PlanKeeper | undefined {
        const { planning } = definition.runtime
        return planning && new PlanKeeper(definition, planning)
    }

    private constructor(
        private readonly definition: GameDefinition,
        private readonly planning: GamePlanning
    ) {
        this.engine = new GameEngine(definition.runtime)
    }

    hasPlan(state: GameState, playerId: string): boolean {
        return this.planning.standing(state, playerId) !== undefined
    }

    waitingIn(state: GameState): string[] {
        if (state.result !== undefined) return []
        return state.players
            .map(({ playerId }) => playerId)
            .filter((playerId) => this.planning.standing(state, playerId) === PlanStanding.Waits)
    }

    isForLater(state: GameState, playerId: string): boolean {
        return this.planning.isForLater?.(state, playerId) ?? false
    }

    /** Whether the Player waits, and has nothing else to do until the host has played their plan. */
    playsFor(state: GameState, playerId: string): boolean {
        return (
            this.planning.standing(state, playerId) === PlanStanding.Waits &&
            this.planning.planningState(state, playerId) !== undefined
        )
    }

    outlookOf(
        game: Game,
        state: GameState,
        playerId: string,
        plan: readonly GameAction[]
    ): 'goesOn' | 'fails' | undefined {
        const move = nextPlanMove({ engine: this.engine, game, state, playerId }, plan)
        if (move === undefined) return undefined
        return this.isFailure(move.action) ? 'fails' : 'goesOn'
    }

    private isFailure(action: GameAction): boolean {
        return this.planning.planningRole(action) === PlanningRole.Fails
    }

    /** Those whose turn came back to them, among these Actions, because their plan had failed. */
    handedBack(actions: readonly GameAction[]): string[] {
        const failures = actions.filter((action) => this.isFailure(action))
        return [...new Set(failures.flatMap(({ playerId }) => playerId ?? []))]
    }

    writesFor(changes: Parameters<typeof startedPlans>[1]): PlanWrites {
        const plans = startedPlans(this.planning, changes)
        return new Map([...plans].map(([playerId, steps]) => [playerId, { steps }]))
    }

    isPlanningAction(action: GameAction): boolean {
        return this.planning.planningRole(action) !== undefined
    }

    withoutHostPlanning(actions: readonly GameAction[]): readonly GameAction[] {
        return withoutHostPlanning(this.planning, actions)
    }

    play({
        game,
        state,
        documents,
        ...toPlay
    }: PlansToPlay & {
        game: Game
        state: GameState
        documents: PlanDocuments
    }):
        | { result: ActionCascadeResult; writes: PlanWrites; midTurnStepIds: ReadonlySet<string> }
        | undefined {
        const seats = seatsOf(game)
        const planOf = (playerId: string) =>
            planOfUser(playerId, documents.get(playerId), seats.get(playerId))
        const played = playPlans(
            { engine: this.engine, game, state },
            toPlay,
            (playerId) => planOf(playerId).steps
        )
        if (played === undefined) return undefined
        const writes = [...played.left].flatMap(([playerId, steps]): [string, PlanWrite][] => {
            const userId = seats.get(playerId)
            if (userId === undefined) return []
            return [[playerId, { steps, basis: { userId, revision: planOf(playerId).revision } }]]
        })
        return {
            result: played.result,
            writes: new Map(writes),
            midTurnStepIds: played.midTurnStepIds
        }
    }

    /** Keeps a plan small and its owner's. Whether it is any good shows when it is played. */
    checked(
        { gameId, playerId }: Pick<GameAction, 'gameId' | 'playerId'>,
        steps: readonly GameAction[] = []
    ): GameAction[] {
        const refused = (reason: string, actionId = 'plan') =>
            new DisallowedActionError({ gameId, actionId, reason })
        for (const step of steps) {
            const isOwn = step.playerId === playerId && step.gameId === gameId
            if (!isOwn || step.source !== ActionSource.User) {
                throw refused('only its own Player can plan it', step.id)
            }
            const schema = this.definition.runtime.apiActions[step.type]
            if (!this.planning.canPlan(step) || !schema || !Value.Check(schema, step)) {
                throw refused('it cannot be planned', step.id)
            }
        }
        const plan = steps.map(asPlanned)
        if (plan.length > MAX_PLAN_LENGTH) throw refused('the plan is too long')
        if (Buffer.byteLength(JSON.stringify(plan)) > MAX_PLAN_BYTES) {
            throw refused('the plan is too large')
        }
        return plan
    }
}

export function seatsOf({ players }: Pick<Game, 'players'>): UserIdByPlayerId {
    return new Map(players.flatMap(({ id, userId }) => (userId ? [[id, userId]] : [])))
}

/** The plan in a seat. To whoever takes the seat over, the plan that was made there is empty. */
export function planOfUser(
    playerId: string,
    stored: StoredPlan | undefined,
    userId: string | undefined
): PlayerPlan {
    const steps = stored !== undefined && stored.userId === userId ? stored.steps : []
    return { playerId, revision: stored?.revision ?? 0, steps }
}

/** A plan for later in the game waits whatever it holds, so it need not be read. */
export function planDocumentsNeeded(
    keeper: PlanKeeper,
    state: GameState,
    writes: PlanWrites
): string[] {
    const waiting = keeper
        .waitingIn(state)
        .filter((playerId) => !keeper.isForLater(state, playerId))
    return [...new Set([...waiting, ...writes.keys()])]
}

/**
 * What a new position means for the plans in the Game: when a plan can go on from it, or no longer
 * works, that is due a while later, and stays due for as long as it holds.
 */
export function planChange({
    keeper,
    game,
    state,
    waiting: before,
    documents,
    writes,
    now
}: {
    keeper: PlanKeeper
    game: Game
    state: GameState
    waiting: WaitingPlans
    documents: PlanDocuments
    writes: PlanWrites
    now: Date
}): PlanChange {
    const seats = seatsOf(game)
    const written = new Map<string, StoredPlan>()
    const updates: PlanUpdate[] = []
    for (const [playerId, write] of writes) {
        const userId = seats.get(playerId)
        if (userId === undefined) continue
        const prior = planOfUser(playerId, documents.get(playerId), userId)
        const { revision } = prior
        const basis = 'basis' in write ? write.basis : undefined
        if (basis && (basis.userId !== userId || basis.revision !== revision)) {
            throw new GameUpdateCollisionError({ id: game.id })
        }
        const steps =
            'leavingOut' in write
                ? prior.steps.filter(({ id }) => !write.leavingOut.has(id))
                : write.steps
        if ('leavingOut' in write && steps.length === prior.steps.length) continue
        const plan = { userId, revision: revision + 1, steps: [...steps] }
        written.set(playerId, plan)
        updates.push({ userId, plan: planOfUser(playerId, plan, userId) })
    }
    const current = new Map([...documents, ...written])
    const nextDueAt = now.getTime() + PLAN_DELAY_MS
    const waiting: WaitingPlans = {}
    let isNewlyDue = false
    for (const playerId of keeper.waitingIn(state)) {
        const { steps } = planOfUser(playerId, current.get(playerId), seats.get(playerId))
        const outlook = keeper.outlookOf(game, state, playerId, steps)
        const fails = outlook === 'fails' ? { fails: true as const } : {}
        const { dueAt, ...prior } = before[playerId] ?? {}
        const isPending =
            dueAt !== undefined && !isMissed(dueAt, now.getTime()) && prior.fails === fails.fails
        if (outlook === undefined) waiting[playerId] = {}
        else waiting[playerId] = { dueAt: isPending ? dueAt : nextDueAt, ...fails }
        isNewlyDue ||= outlook !== undefined && !isPending
    }
    return {
        waiting,
        documents: written,
        updates,
        ...(isNewlyDue ? { newlyDueAt: nextDueAt } : {})
    }
}

export type PlanEditOutcome = PlanEditResult & { readonly newlyDueAt?: number }

export function plansDueBy(waiting: WaitingPlans, time: number): string[] {
    return Object.entries(waiting).flatMap(([playerId, { dueAt }]) =>
        dueAt !== undefined && dueAt <= time ? [playerId] : []
    )
}

export function isMissed(dueAt: number, now = Date.now()): boolean {
    return dueAt + PLAN_DELAY_MS < now
}

export function firstDueAt(waiting: WaitingPlans): number | undefined {
    const times = Object.values(waiting).flatMap(({ dueAt }) => dueAt ?? [])
    return times.length > 0 ? Math.min(...times) : undefined
}

export async function enqueuePlayPlans(
    tasks: Pick<TaskService, 'createPushTask'>,
    { gameId, dueAt }: PlayPlansTask,
    now = Date.now()
): Promise<void> {
    const isOverdue = dueAt <= now
    // A task that went missing is replaced once a minute at most.
    const again = isOverdue ? `-${Math.floor(now / PLAN_DELAY_MS)}` : ''
    await tasks.createPushTask({
        queue: 'game-plans',
        path: '/games/playPlans',
        payload: { gameId, dueAt } satisfies PlayPlansTask,
        inSeconds: isOverdue ? 0 : Math.ceil((dueAt - now) / 1000),
        uniqueName: `play-plans-${gameId}-${dueAt}${again}`
    })
}
