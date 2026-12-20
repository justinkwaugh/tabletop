import {
    isCascadedSystemAction,
    GameNotificationAddProjectedActionsData,
    GameNotificationReplaceProjectedActionsData,
    GameNotificationAction,
    NotificationCategory,
    Visibility,
    assertExists,
    type ActionCascadeResult,
    type Game,
    type GameAction,
    type GameNotificationData,
    type GameRuntime,
    type GameState,
    type Notification,
    omitGameState,
    type ProcessedActionReplay
} from '@tabletop/common'
import { nanoid } from 'nanoid'
import { Compile } from 'typebox/compile'
import * as Value from 'typebox/value'
import {
    NotificationDistributionMethod,
    type NotificationService
} from '../notifications/notificationService.js'
import {
    createActionResultsRepresentationForPerspective,
    projectUndoReplayForPerspective
} from './gameRepresentation.js'
import { gameTopic, userTopic } from '../notifications/topics.js'
import type { ProjectedHistoryCache } from './projectedHistoryCache.js'

export interface PrecomputedProjectedActions {
    readonly perspective: Visibility.Perspective
    readonly actions: GameAction[]
}

const addProjectedActionsValidator = Compile(GameNotificationAddProjectedActionsData)
const replaceProjectedActionsValidator = Compile(GameNotificationReplaceProjectedActionsData)

function samePerspective(left: Visibility.Perspective, right: Visibility.Perspective): boolean {
    return Visibility.perspectiveKey(left) === Visibility.perspectiveKey(right)
}

type NotificationSender = Pick<NotificationService, 'sendNotification'>

export function createGameNotification(
    action: GameNotificationAction,
    data: GameNotificationData
): Notification {
    return {
        id: nanoid(),
        type: NotificationCategory.Game,
        action,
        data: { ...data, game: omitGameState(data.game) }
    }
}

export async function publishActionResults({
    game,
    result,
    storedActions,
    priorState,
    runtime,
    visibility: registeredVisibility,
    notificationService,
    projectedHistory,
    precomputed
}: {
    game: Game
    result: ActionCascadeResult
    storedActions: GameAction[]
    priorState: GameState
    runtime?: GameRuntime
    visibility?: Visibility.GameVisibility<GameState>
    notificationService: NotificationSender
    projectedHistory?: { cache: ProjectedHistoryCache; logicVersion: string }
    precomputed?: PrecomputedProjectedActions
}): Promise<void> {
    const visibility = Visibility.getGameVisibility(game, { visibility: registeredVisibility })
    if (game.hotseat || visibility === undefined) {
        await publish({
            data: {
                game: omitGameState(game),
                actions: storedActions.filter((action) => !isCascadedSystemAction(action))
            },
            action: GameNotificationAction.AddActions,
            notificationService,
            topics: [gameTopic(game.id)]
        })
        return
    }

    const gameWithoutState = omitGameState(game)
    const publishForPerspective = async (
        perspective: Visibility.Perspective,
        topic: string
    ): Promise<void> => {
        const actions =
            precomputed !== undefined && samePerspective(perspective, precomputed.perspective)
                ? precomputed.actions
                : createActionResultsRepresentationForPerspective({
                      game,
                      result,
                      storedActions,
                      missingActions: [],
                      priorState,
                      runtime,
                      visibility,
                      perspective
                  }).actions
        await publish({
            data: {
                game: gameWithoutState,
                actions,
                perspective
            },
            action: GameNotificationAction.AddProjectedActions,
            notificationService,
            topics: [topic]
        })
        await projectedHistory?.cache.append(
            { gameId: game.id, perspective, logicVersion: projectedHistory.logicVersion },
            actions
        )
    }

    await publishForGamePerspectives({ game, publishForPerspective })
}

export async function publishUndoResults({
    game,
    actionReplay,
    actionToUndo,
    redoneActions,
    runtime,
    visibility: registeredVisibility,
    notificationService,
    precomputed
}: {
    game: Game
    actionReplay: ProcessedActionReplay
    actionToUndo: GameAction
    redoneActions: GameAction[]
    runtime?: GameRuntime
    visibility?: Visibility.GameVisibility<GameState>
    notificationService: NotificationSender
    precomputed?: {
        readonly perspective: Visibility.Perspective
        readonly actionReplay: ProcessedActionReplay
    }
}): Promise<void> {
    const visibility = Visibility.getGameVisibility(game, { visibility: registeredVisibility })
    const currentState = game.state
    assertExists(currentState, `Cannot publish an undo for Game ${game.id} without current state`)

    if (game.hotseat || visibility === undefined) {
        await publish({
            data: {
                game: omitGameState(game),
                action: actionToUndo,
                redoneActions,
                undoneActionId: actionToUndo.id,
                canonicalReplay: {
                    startIndex: actionReplay.startIndex,
                    actionIds: actionReplay.actions.map((action) => action.id),
                    userActionIds: actionReplay.actions
                        .filter((action) => !isCascadedSystemAction(action))
                        .map((action) => action.id)
                },
                checksum: currentState.actionChecksum
            },
            action: GameNotificationAction.UndoAction,
            notificationService,
            topics: [gameTopic(game.id)]
        })
        return
    }

    const gameWithoutState = omitGameState(game)
    const publishForPerspective = async (
        perspective: Visibility.Perspective,
        topic: string
    ): Promise<void> => {
        const projected =
            precomputed !== undefined && samePerspective(perspective, precomputed.perspective)
                ? { actionReplay: precomputed.actionReplay, checksum: currentState.actionChecksum }
                : projectUndoReplayForPerspective({
                      game,
                      actionReplay,
                      runtime,
                      visibility,
                      perspective
                  })
        await publish({
            data: {
                game: gameWithoutState,
                actionReplay: projected.actionReplay,
                checksum: projected.checksum,
                perspective
            },
            action: GameNotificationAction.ReplaceProjectedActions,
            notificationService,
            topics: [topic]
        })
    }

    await publishForGamePerspectives({ game, publishForPerspective })
}

async function publish({
    action,
    data,
    notificationService,
    topics
}: {
    action:
        | GameNotificationAction.AddActions
        | GameNotificationAction.AddProjectedActions
        | GameNotificationAction.ReplaceProjectedActions
        | GameNotificationAction.UndoAction
    data: GameNotificationData
    notificationService: NotificationSender
    topics: string[]
}): Promise<void> {
    if (
        action === GameNotificationAction.AddProjectedActions &&
        !addProjectedActionsValidator.Check(data)
    ) {
        Value.Assert(GameNotificationAddProjectedActionsData, data)
        throw Error('Projected action notification failed validation')
    } else if (
        action === GameNotificationAction.ReplaceProjectedActions &&
        !replaceProjectedActionsValidator.Check(data)
    ) {
        Value.Assert(GameNotificationReplaceProjectedActionsData, data)
        throw Error('Projected replacement notification failed validation')
    }
    await notificationService.sendNotification({
        notification: createGameNotification(action, data),
        topics,
        channels: [NotificationDistributionMethod.Topical]
    })
}

async function publishForGamePerspectives({
    game,
    publishForPerspective
}: {
    game: Game
    publishForPerspective: (perspective: Visibility.Perspective, topic: string) => Promise<void>
}): Promise<void> {
    await publishForPerspective({ kind: 'spectator' }, gameTopic(game.id))
    for (const player of game.players) {
        if (player.userId === undefined) {
            continue
        }
        await publishForPerspective(
            { kind: 'player', playerId: player.id },
            userTopic(player.userId)
        )
    }
}
