import { expect, vi } from 'vitest'
import { Firestore } from '@google-cloud/firestore'
import {
    ActionSource,
    GameEngine,
    GameStatus,
    PlayerStatus,
    Role,
    UserStatus,
    type ActionReplayContext,
    type Game,
    type GameAction,
    type GameDefinition,
    type GameState,
    type SeenPosition,
    type User,
    movesPlay
} from '@tabletop/common'
import {
    SyntheticDefinition as Definition,
    SyntheticRuntime,
    type Draw,
    type Note,
    type PlaceBid,
    type Step,
    type Tally
} from './syntheticGame.js'
import { GameService } from '../gameService.js'
import { FirestoreGameStore } from '../../persistence/firestore/gameStore.js'
import { RedisCacheService } from '../../cache/cacheService.js'
import { UserService } from '../../users/userService.js'
import { TokenService } from '../../tokens/tokenService.js'
import { UpdateValidationResult } from '../../persistence/stores/validator.js'
import { scanUndoActionPrefix } from '../../persistence/stores/undoActionWindow.js'
import type { TaskService } from '../../tasks/taskService.js'
import type { NotificationService } from '../../notifications/notificationService.js'
import { noGameFollows } from './noGameFollows.js'
import { TurnReminderTask } from '../turnReminders.js'
import * as Value from 'typebox/value'
import { planChange, planDocumentsNeeded, planOfUser, type PlanChange } from '../gamePlans.js'
import type { PlanCommit } from '../../persistence/stores/gameStore.js'
import {
    NO_WAITING_PLANS,
    type StoredPlan,
    type WaitingPlans
} from '../../persistence/model/storedPlan.js'
import {
    playerReplayState,
    replayPlanForActions,
    replayPlanForEdit,
    replayPlanForSupersede,
    replayPlanForUndo,
    validHolder,
    type ReplayLedgerChange,
    type ReplayPlayerUpdate
} from '../replayLedger.js'
import {
    NO_REPLAY_METADATA,
    type GameReplayMetadata,
    type StoredPlayerReplay
} from '../../persistence/model/storedReplay.js'

export function syntheticUser(id: string): User {
    return { id, status: UserStatus.Active, roles: [Role.User], externalIds: [] }
}

type Table = { definition: GameDefinition; game: Game; state: GameState }

function syntheticTable({
    activeSeats = 1,
    playerIds = ['p1', 'p2', 'p3']
}: { activeSeats?: number; playerIds?: string[] } = {}): Table {
    const game = SyntheticRuntime.initializer.initializeGame(
        {
            id: 'standing',
            typeId: Definition.info.id,
            ownerId: 'p1',
            seed: 7,
            config: {},
            players: playerIds.map((id) => ({
                id,
                userId: id,
                name: id,
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
    game.status = GameStatus.Started
    const engine = new GameEngine(SyntheticRuntime)
    const initial = SyntheticRuntime.initializer.initializeGameState(game, {
        ...engine.generateUninitializedState(game),
        systemVersion: 3,
        protectedPrng: { seed: 3, invocations: 0 }
    })
    const firstPlayerId = initial.turnManager.startNextTurn(0)
    const waitingPlayerIds = game.players
        .map((player) => player.id)
        .filter((playerId) => playerId !== firstPlayerId)
    initial.activePlayerIds = [firstPlayerId, ...waitingPlayerIds].slice(0, activeSeats)
    return { definition: Definition, game, state: initial.dehydrate() }
}

export function createSyntheticHost(
    seats: { activeSeats?: number; playerIds?: string[] } = {},
    { definition, game, ...started }: Table = syntheticTable(seats)
) {
    let { state } = started
    const actions: GameAction[] = []
    const store = new FirestoreGameStore(
        RedisCacheService.prototype,
        new Firestore({ projectId: 'out-of-turn-unit-test' })
    )
    let writes = 0
    const nextWriteTime = () => new Date(Date.UTC(2026, 0, 1) + ++writes)
    // The replay ledger the Firestore store keeps on the game document and beside it.
    let replayMetadata: GameReplayMetadata = NO_REPLAY_METADATA
    const replayDocuments = new Map<string, StoredPlayerReplay>()
    const replayReads: string[][] = []
    const replaySeats = () =>
        new Map(
            game.players.flatMap((player) => (player.userId ? [[player.id, player.userId]] : []))
        )
    const readReplayDocuments = (playerIds: string[]) => {
        if (playerIds.length > 0) replayReads.push(playerIds)
        return new Map(
            playerIds.map((playerId) => [playerId, structuredClone(replayDocuments.get(playerId))])
        )
    }
    const commitReplayChange = (change: ReplayLedgerChange | undefined): ReplayPlayerUpdate[] => {
        if (!change) return []
        replayMetadata = structuredClone(change.metadata)
        for (const [playerId, stored] of change.documents) {
            if (stored === null) replayDocuments.delete(playerId)
            else replayDocuments.set(playerId, structuredClone(stored))
        }
        return structuredClone(change.updates)
    }
    let waitingPlans: WaitingPlans = NO_WAITING_PLANS
    const planDocuments = new Map<string, StoredPlan>()
    const planReads: string[] = []
    const readPlanDocuments = (playerIds: readonly string[]) => {
        planReads.push(...playerIds)
        return new Map(
            playerIds.map((playerId) => [playerId, structuredClone(planDocuments.get(playerId))])
        )
    }
    const changePlans = (plans: PlanCommit | undefined, newState: GameState) => {
        if (!plans) return undefined
        const { keeper, writes } = plans
        return planChange({
            keeper,
            game: currentGame(false),
            state: newState,
            waiting: waitingPlans,
            documents: readPlanDocuments(planDocumentsNeeded(keeper, newState, writes)),
            writes,
            now: new Date()
        })
    }
    const commitPlanChange = (change: PlanChange | undefined) => {
        if (!change) return
        waitingPlans = structuredClone(change.waiting)
        for (const [playerId, plan] of change.documents) {
            planDocuments.set(playerId, structuredClone(plan))
        }
    }
    const currentGame = (withState: boolean) =>
        structuredClone({ ...game, state: withState ? state : undefined })
    vi.spyOn(store, 'findGameById').mockImplementation(async (_id, withState) =>
        currentGame(withState === true)
    )
    vi.spyOn(store, 'findActionsForGame').mockImplementation(async () => structuredClone(actions))
    vi.spyOn(store, 'findActionRangeForGame').mockImplementation(async ({ startIndex, endIndex }) =>
        structuredClone(actions.slice(startIndex, endIndex))
    )
    vi.spyOn(store, 'readGameData').mockImplementation(async (gameId, read) => {
        const loaded = await store.findGameById(gameId, true)
        if (!loaded) return undefined
        return read({
            game: loaded,
            waitingPlans: structuredClone(waitingPlans),
            plans: async (playerIds) => readPlanDocuments(playerIds),
            playerReplay: async (playerId, knownRevision) => {
                const holder = validHolder(replayMetadata, replaySeats(), playerId, {
                    actionCount: state.actionCount,
                    now: new Date()
                })
                if (!holder) return { revision: replayMetadata.epoch }
                if (knownRevision !== undefined && holder.revision <= knownRevision) {
                    return { revision: holder.revision }
                }
                const [document] = readReplayDocuments([playerId]).values()
                return {
                    state: playerReplayState(playerId, holder, document),
                    revision: holder.revision
                }
            },
            actions: () => store.findActionsForGame(loaded),
            actionRange: (startIndex, endIndex) =>
                store.findActionRangeForGame({ game: loaded, startIndex, endIndex }),
            undoWindow: async (actionId) => {
                const target = actions.find((action) => action.id === actionId)
                if (!target || target.index === undefined) return undefined
                const { startIndex } = scanUndoActionPrefix({
                    targetAction: target,
                    precedingActions: actions.slice(0, target.index).toReversed(),
                    followingAction: target,
                    startIndex: target.index
                })
                return {
                    targetAction: structuredClone(target),
                    startIndex,
                    actions: structuredClone(actions.slice(startIndex))
                }
            }
        })
    })
    vi.spyOn(store, 'addActionsToGame').mockImplementation(
        async ({
            game: existing,
            actions: added,
            state: newState,
            validator,
            replayContext,
            plans
        }) => {
            const gameUpdates = {}
            const relatedActions: GameAction[] = []
            const result = await validator(
                currentGame(false),
                structuredClone(state),
                newState,
                added,
                gameUpdates,
                relatedActions
            )
            expect(result).toBe(UpdateValidationResult.Proceed)
            const priorState = state
            const change = changePlans(plans, newState)
            const replayPlan = replayPlanForActions({
                metadata: replayMetadata,
                seats: replaySeats(),
                actions: plans ? plans.keeper.withoutHostPlanning(added) : added,
                context: replayContext,
                gameEnded: newState.result !== undefined,
                moment: { actionCount: newState.actionCount, now: new Date() }
            })
            const replayUpdates = commitReplayChange(
                replayPlan?.finish(readReplayDocuments(replayPlan.reads))
            )
            commitPlanChange(change)
            actions.push(...structuredClone(added))
            state = structuredClone(newState)
            Object.assign(game, gameUpdates, { updatedAt: nextWriteTime() })
            if (movesPlay(added)) game.lastActionAt = game.updatedAt
            if (newState.result && !priorState.result) {
                game.status = GameStatus.Finished
                game.result = newState.result
                game.winningPlayerIds = [...newState.winningPlayerIds]
            }
            return {
                storedActions: structuredClone(added),
                updatedGame: { ...existing, ...game, state: structuredClone(state) },
                relatedActions,
                priorState,
                replayUpdates,
                planChange: change
            }
        }
    )
    vi.spyOn(store, 'undoActionsFromGame').mockImplementation(
        async ({ actions: undone, redoneActions, state: newState, validator, replay, plans }) => {
            const gameUpdates = {}
            const result = await validator(
                currentGame(false),
                structuredClone(state),
                structuredClone(undone),
                newState,
                gameUpdates
            )
            expect(result).toBe(UpdateValidationResult.Proceed)
            const priorState = state
            const change = changePlans(plans, newState)
            const moment = { actionCount: newState.actionCount, now: new Date() }
            const replayPlan =
                replay?.kind === 'supersede'
                    ? replayPlanForSupersede({
                          metadata: replayMetadata,
                          seats: replaySeats(),
                          firstRemovedIndex: replay.firstRemovedIndex,
                          removedCount: replay.removedCount,
                          moment
                      })
                    : replay &&
                      replayPlanForUndo({
                          metadata: replayMetadata,
                          seats: replaySeats(),
                          capture: replay.capture,
                          rollback: replay.rollback,
                          moment
                      })
            const replayUpdates = commitReplayChange(
                replayPlan?.finish(readReplayDocuments(replayPlan.reads))
            )
            commitPlanChange(change)
            const undoneIds = new Set(undone.map((action) => action.id))
            const retained = actions.filter((action) => !undoneIds.has(action.id))
            const redone = redoneActions.map((action, offset) => ({
                ...structuredClone(action),
                index: retained.length + offset
            }))
            actions.splice(0, actions.length, ...retained, ...redone)
            state = structuredClone(newState)
            Object.assign(game, gameUpdates, { updatedAt: nextWriteTime() })
            if (replay?.kind !== 'supersede') game.lastActionAt = game.updatedAt
            return {
                undoneActions: structuredClone(undone),
                updatedGame: { ...game, ...gameUpdates, state: structuredClone(state) },
                redoneActions: redone,
                priorState,
                replayUpdates,
                planChange: change
            }
        }
    )
    vi.spyOn(store, 'editPlayerReplay').mockImplementation(
        async ({ playerId, userId, expectedRevision, edit }) => {
            const plan = replayPlanForEdit({
                metadata: replayMetadata,
                seats: replaySeats(),
                playerId,
                userId,
                expectedRevision,
                edit,
                now: new Date()
            })
            const { change, ...result } = plan.finish(readReplayDocuments(plan.reads))
            commitReplayChange(change)
            return result
        }
    )
    vi.spyOn(store, 'findWaitingPlans').mockImplementation(async () =>
        structuredClone(waitingPlans)
    )
    vi.spyOn(store, 'editPlan').mockImplementation(
        async ({ playerId, userId, keeper, expectedRevision, steps }) => {
            const current = planOfUser(playerId, planDocuments.get(playerId), userId)
            if (current.revision !== expectedRevision) return { plan: current, conflict: true }
            const basis = { userId, revision: expectedRevision }
            const writes = new Map([[playerId, { steps, basis }]])
            const change = changePlans({ keeper, writes }, state)
            commitPlanChange(change)
            return {
                plan: planOfUser(playerId, planDocuments.get(playerId), userId),
                conflict: false,
                newlyDueAt: change?.newlyDueAt
            }
        }
    )
    vi.spyOn(store, 'updateGame').mockImplementation(async ({ fields, validator }) => {
        const existing = currentGame(false)
        const fieldsToUpdate = structuredClone(fields)
        if (validator?.(existing, fieldsToUpdate) === UpdateValidationResult.Cancel) {
            return [existing, [], existing]
        }
        Object.assign(game, fieldsToUpdate, { updatedAt: nextWriteTime() })
        return [currentGame(false), Object.keys(fieldsToUpdate), existing]
    })
    vi.spyOn(UserService.prototype, 'getUser').mockResolvedValue(undefined)
    const unused = vi.fn(async () => {
        throw Error('Unexpected dependency call')
    })
    const tasks: TaskService = {
        createPushTask: unused,
        sendVerificationEmail: unused,
        sendEmailChangeVerificationEmail: unused,
        sendPasswordResetEmail: unused,
        sendAuthVerificationEmail: unused,
        sendAccountChangeNotificationEmail: unused,
        sendContentReportEmail: unused,
        sendGameInvitationEmail: unused,
        sendGameEndEmail: unused,
        sendGameStartedEmail: unused
    }
    const notifications: NotificationService = {
        addTopicTransport: vi.fn(),
        addTopicListener: unused,
        removeTopicListener: unused,
        addTransport: vi.fn(),
        registerNotificationSubscription: unused,
        unregisterNotificationSubscription: unused,
        hasUserDirectSubscription: unused,
        sendNotification: vi.fn(async () => {})
    }
    const service = new GameService(
        store,
        UserService.prototype,
        TokenService.prototype,
        tasks,
        notifications,
        RedisCacheService.prototype,
        { [definition.info.id]: definition },
        noGameFollows
    )
    const step = (id: string, playerId: string): Step => ({
        id,
        gameId: game.id,
        type: 'step',
        source: ActionSource.User,
        playerId,
        index: state.actionCount
    })
    const draw = (id: string, playerId: string): Draw => ({
        id,
        gameId: game.id,
        type: 'draw',
        source: ActionSource.User,
        playerId,
        revealsInfo: true,
        index: state.actionCount
    })
    const bid = (
        id: string,
        playerId: string,
        amount: number,
        simultaneousGroupId?: string
    ): PlaceBid => ({
        id,
        gameId: game.id,
        type: 'bid',
        source: ActionSource.User,
        playerId,
        amount,
        index: state.actionCount,
        ...(simultaneousGroupId ? { simultaneousGroupId } : {})
    })
    const note = (
        id: string,
        playerId: string,
        text: string,
        index = state.actionCount,
        supersedesActionId?: string
    ): Note => ({
        id,
        gameId: game.id,
        type: 'note',
        source: ActionSource.User,
        playerId,
        outOfTurn: true,
        supersedable: true,
        text,
        index,
        ...(supersedesActionId ? { supersedesActionId } : {})
    })
    const tally = (
        id: string,
        playerId: string,
        index = state.actionCount,
        options: { board?: true } = {}
    ): Tally => ({
        id,
        gameId: game.id,
        type: 'tally',
        source: ActionSource.User,
        playerId,
        outOfTurn: true,
        sequenced: true,
        index,
        ...options
    })
    const apply = (action: GameAction, replayContext?: ActionReplayContext, seen?: SeenPosition) =>
        service.applyActionToGame({
            definition,
            action,
            user: syntheticUser(action.playerId!),
            replayContext,
            seen
        })
    const undo = (
        actionId: string,
        by: string | User,
        capturesReplay = false,
        extent: Pick<
            Parameters<GameService['undoAction']>[0],
            'keptActionIds' | 'undoneStepIds' | 'asAdmin'
        > = {}
    ) =>
        service.undoAction({
            definition,
            gameId: game.id,
            actionId,
            ...extent,
            user: typeof by === 'string' ? syntheticUser(by) : by,
            capturesReplay
        })
    const summary = () => actions.map((action) => `${action.index}:${action.id}`)
    return {
        game,
        store,
        tasks,
        notifications,
        service,
        step,
        draw,
        bid,
        note,
        tally,
        apply,
        undo,
        summary,
        actions: () => actions,
        state: () => state,
        replay: {
            metadata: () => replayMetadata,
            documents: () => replayDocuments,
            reads: () => replayReads
        },
        plans: {
            waiting: () => waitingPlans,
            documents: () => planDocuments,
            reads: () => planReads
        }
    }
}

/** Gives every Player an account and records the turn reminders the host schedules. */
export function recordTurnReminders(host: Pick<ReturnType<typeof createSyntheticHost>, 'tasks'>) {
    const cached = new Map<string, unknown>()
    vi.spyOn(UserService.prototype, 'getUser').mockImplementation(async (id) => syntheticUser(id))
    vi.spyOn(RedisCacheService.prototype, 'set').mockImplementation(async (key, value) => {
        cached.set(key, value)
    })
    vi.mocked(host.tasks.createPushTask).mockResolvedValue()
    const reminders = () =>
        vi
            .mocked(host.tasks.createPushTask)
            .mock.calls.map(([{ payload }]) => payload)
            .filter((payload) => Value.Check(TurnReminderTask, payload))
    const reminderTimings = () =>
        reminders().map(({ userId, reminderIndex, delay }) => ({ userId, reminderIndex, delay }))
    const chainFor = (userId: string) => cached.get(`turn-notification-${userId}-standing`)
    const forgetReminders = () => vi.mocked(host.tasks.createPushTask).mockClear()
    return { reminders, reminderTimings, chainFor, forgetReminders }
}
