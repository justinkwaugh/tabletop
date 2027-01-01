import { Type, type Static } from 'typebox'
import {
    TimeOffsets,
    TitleActivity,
    SeriesActivity,
    LobbyPage,
    LobbySummary,
    Bookmark,
    CanonicalActionReplay,
    ProcessedActionReplay,
    Game,
    UndoVotePreview,
    GameAction,
    GameChat,
    GameChatMessage,
    GameSyncStatus,
    PlayerPlan,
    PlayerReplayState,
    PlayerReplayUpdate,
    PendingEmailChange,
    User,
    Visibility
} from '@tabletop/common'

export type ApiResponse = Static<typeof ApiResponse>
export const ApiResponse = Type.Object({
    status: Type.String(),
    payload: Type.Optional(Type.Object({})),
    error: Type.Optional(Type.String())
})

export type UserResponse = Static<typeof UserResponse>
export const UserResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({ user: User })
        })
    ])
)

export type PendingEmailChangeResponse = Static<typeof PendingEmailChangeResponse>
export const PendingEmailChangeResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({ pending: Type.Union([PendingEmailChange, Type.Null()]) })
        })
    ])
)

export type EmailChangeRequestedResponse = Static<typeof EmailChangeRequestedResponse>
export const EmailChangeRequestedResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({ payload: Type.Object({ pending: PendingEmailChange }) })
    ])
)

export const DISCORD_AUTHORIZATION_PURPOSES = ['login', 'link', 'reauthenticate'] as const
export type DiscordAuthorizationPurpose = (typeof DISCORD_AUTHORIZATION_PURPOSES)[number]

export type DiscordAuthorizationStart = Static<typeof DiscordAuthorizationStart>
export const DiscordAuthorizationStart = Type.Object({
    state: Type.String(),
    authorizationUrl: Type.String(),
    expiresInSeconds: Type.Integer({ minimum: 1 })
})

export type ChallengeIssuedResponse = Static<typeof ChallengeIssuedResponse>
export const ChallengeIssuedResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({ expiresAt: Type.String() })
        })
    ])
)

export type PasswordSetResponse = Static<typeof PasswordSetResponse>
export const PasswordSetResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({ username: Type.Optional(Type.String()) })
        })
    ])
)

export type DiscordAuthorizationStartResponse = Static<typeof DiscordAuthorizationStartResponse>
export const DiscordAuthorizationStartResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: DiscordAuthorizationStart
        })
    ])
)

export type UsernameSearchResponse = Static<typeof UsernameSearchResponse>
export const UsernameSearchResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({ usernames: Type.Array(Type.String()) })
        })
    ])
)

export type UsersResponse = Static<typeof UsersResponse>
export const UsersResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({ users: Type.Array(User) })
        })
    ])
)

export type UndoVotePreviewResponse = Static<typeof UndoVotePreviewResponse>
export const UndoVotePreviewResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({ preview: UndoVotePreview })
        })
    ])
)

export type GameResponse = Static<typeof GameResponse>
export const GameResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({ game: Game })
        })
    ])
)

export type GameWithActionsResponse = Static<typeof GameWithActionsResponse>
export const GameWithActionsResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({
                game: Game,
                actions: Type.Array(GameAction),
                historyComplete: Type.Optional(Type.Boolean()),
                perspective: Type.Optional(Visibility.Perspective),
                hostReplaySupported: Type.Optional(Type.Literal(true)),
                replayState: Type.Optional(PlayerReplayState),
                replayRevision: Type.Optional(Type.Integer()),
                plan: Type.Optional(PlayerPlan)
            })
        })
    ])
)

export type HasActiveGamesResponse = Static<typeof HasActiveGamesResponse>
export const HasActiveGamesResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({ hasActive: Type.Boolean() })
        })
    ])
)

export type GamesResponse = Static<typeof GamesResponse>
export const GamesResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({
                games: Type.Array(Game),
                timeOffsets: Type.Optional(TimeOffsets)
            })
        })
    ])
)

export type GameList = { games: Game[]; timeOffsets: TimeOffsets }

export type TitleActivityList = { activity: TitleActivity; timeOffsets: TimeOffsets }

export type SeriesActivityList = { activity: SeriesActivity; timeOffsets: TimeOffsets }

export type LobbySummaryList = { summary: LobbySummary; timeOffsets: TimeOffsets }

export type LobbyPageList = { page: LobbyPage; timeOffsets: TimeOffsets }

export type ActionsResponse = Static<typeof ActionsResponse>
export const ActionsResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({ actions: Type.Array(GameAction) })
        })
    ])
)

export type ApplyActionResponse = Static<typeof ApplyActionResponse>
export const ApplyActionResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({
                actions: Type.Array(GameAction),
                game: Game,
                missingActions: Type.Optional(Type.Array(GameAction)),
                checksum: Type.Optional(Type.Number()),
                perspective: Type.Optional(Visibility.Perspective),
                replayUpdate: Type.Optional(PlayerReplayUpdate),
                plan: Type.Optional(PlayerPlan)
            })
        })
    ])
)

export type GameChatResponse = Static<typeof GameChatResponse>
export const GameChatResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({ chat: GameChat })
        })
    ])
)

export type GameChatMessageResponsePayload = Static<typeof GameChatMessageResponsePayload>
export const GameChatMessageResponsePayload = Type.Evaluate(
    Type.Object({
        message: GameChatMessage,
        checksum: Type.Number(),
        missedMessages: Type.Array(GameChatMessage)
    })
)

export type GameChatMessageResponse = Static<typeof GameChatMessageResponse>
export const GameChatMessageResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: GameChatMessageResponsePayload
        })
    ])
)

export type BookmarkResponse = Static<typeof BookmarkResponse>
export const BookmarkResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({ bookmark: Bookmark })
        })
    ])
)

export type TokenResponse = Static<typeof TokenResponse>
export const TokenResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({ token: Type.String() })
        })
    ])
)

export type AblyTokenRequest = Static<typeof AblyTokenRequest>
export const AblyTokenRequest = Type.Object({
    keyName: Type.String(),
    nonce: Type.String(),
    mac: Type.String(),
    timestamp: Type.Number(),
    capability: Type.String(),
    clientId: Type.Optional(Type.String()),
    ttl: Type.Optional(Type.Number())
})

export type AblyTokenResponse = Static<typeof AblyTokenResponse>
export const AblyTokenResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({ token: AblyTokenRequest })
        })
    ])
)

export type CheckSyncResponse = Static<typeof CheckSyncResponse>
export const CheckSyncResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({
                status: Type.Enum(GameSyncStatus),
                actions: Type.Array(GameAction),
                checksum: Type.Number(),
                replayUpdate: Type.Optional(PlayerReplayUpdate),
                plan: Type.Optional(PlayerPlan)
            })
        })
    ])
)

export type UndoActionResponse = Static<typeof UndoActionResponse>
export const UndoActionResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({
                // Optional until the post-rollout backend cleanup removes these legacy fields.
                undoneActions: Type.Optional(Type.Array(GameAction)),
                game: Game,
                redoneActions: Type.Optional(Type.Array(GameAction)),
                actionReplay: Type.Optional(ProcessedActionReplay),
                canonicalReplay: CanonicalActionReplay,
                checksum: Type.Number(),
                perspective: Type.Optional(Visibility.Perspective),
                replayUpdate: Type.Optional(PlayerReplayUpdate),
                plan: Type.Optional(PlayerPlan)
            })
        })
    ])
)

export type PlanEditResponse = Static<typeof PlanEditResponse>
export const PlanEditResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({ payload: Type.Object({ plan: PlayerPlan, conflict: Type.Boolean() }) })
    ])
)

export type ReplayEditResponse = Static<typeof ReplayEditResponse>
export const ReplayEditResponse = Type.Evaluate(
    Type.Intersect([
        Type.Omit(ApiResponse, ['payload']),
        Type.Object({
            payload: Type.Object({
                replayUpdate: PlayerReplayUpdate,
                conflict: Type.Optional(Type.Literal(true))
            })
        })
    ])
)
