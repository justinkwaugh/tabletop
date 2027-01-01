import { Compile } from 'typebox/compile'
import wretch, { type Wretch, type WretchError } from 'wretch'
import * as Value from 'typebox/value'
import { Type, type Static, type TSchema } from 'typebox'
import {
    TitlePreferenceData,
    PreferenceError,
    type PreferenceChange,
    type PreferenceResponse,
    type GameCreationOptions,
    type GameCatalogEntry,
    type AdminAssignableRole,
    assertExists,
    Bookmark,
    type BugReportRequest,
    type ContentReportRequest,
    type UserCreateRequest,
    type UserUpdateRequest,
    CanonicalActionReplay,
    ProcessedActionReplay,
    Game,
    TimeOffsets,
    TimeDifferenceNoticeQueueing,
    TimeDifferenceNoticeStatus,
    PublicGamePreview,
    GameAction,
    GameChat,
    GameChatMessage,
    UnreadChatSummary,
    GameState,
    GameSyncStatus,
    GameValidator,
    GameHistoryPage,
    TitleActivity,
    SeriesActivity,
    LOBBY_PAGE_PATHS,
    LobbyPage,
    lobbyPageQuery,
    lobbyPath,
    LobbySummary,
    type LobbyPageOptions,
    type LobbyScope,
    type PagedLobbyList,
    ACTIVITY_UNAVAILABLE,
    UserGameStats,
    SiteStatsNow,
    CharityTally,
    SiteStatsReport,
    type UtcDayRange,
    type SensitiveChangeRequest,
    type PendingEmailChange,
    type DiscordWebhookConnectResult,
    type UserTopicRegistrations,
    type AdminTopicRegistrations,
    User,
    UserPreferences,
    Visibility,
    Tournament,
    TournamentDetail,
    type CorrectTournamentResultRequest,
    type SubstituteTournamentEntrantRequest,
    type WithdrawTournamentEntrantRequest,
    TournamentList,
    League,
    LeagueAllocationPreview,
    LeagueList,
    LeagueSeasonDetail,
    LeagueState,
    type LeagueDraft,
    type LeagueSignUpOperation,
    type LeagueEntrantOperation,
    type LeagueSignUpPolicy,
    TournamentTitles,
    TournamentSchedule,
    type CommitTournamentScheduleRequest,
    type TournamentScheduleRequest,
    type TournamentDraft,
    type TournamentListQuery,
    UndoVotePreview,
    type UndoVoteTarget,
    type LocaleTag,
    type PlanEdit,
    type PlanEditResult,
    type PlayerPlan,
    type SeenPosition,
    type PlayerReplayState,
    type PlayerReplayUpdate,
    type ActionReplayContext,
    type ReplayEdit,
    type ReplayEditResult
} from '@tabletop/common'
import type {
    AblyTokenRequest,
    AblyTokenResponse,
    ApiResponse,
    ApplyActionResponse,
    BookmarkResponse,
    CheckSyncResponse,
    GameChatMessageResponse,
    GameChatMessageResponsePayload,
    GameChatResponse,
    GameResponse,
    GamesResponse,
    GameList,
    LobbyPageList,
    LobbySummaryList,
    SeriesActivityList,
    TitleActivityList,
    GameWithActionsResponse,
    HasActiveGamesResponse,
    TokenResponse,
    UndoActionResponse,
    PlanEditResponse,
    ReplayEditResponse,
    UndoVotePreviewResponse,
    UsernameSearchResponse,
    UserResponse,
    ChallengeIssuedResponse,
    PasswordSetResponse,
    PendingEmailChangeResponse,
    EmailChangeRequestedResponse,
    DiscordAuthorizationPurpose,
    DiscordAuthorizationStart,
    DiscordAuthorizationStartResponse,
    UsersResponse
} from './responseTypes.js'
import { APIError } from './errors.js'
import {
    playerPlanFromWire,
    playerReplayStateFromWire,
    playerReplayUpdateFromWire
} from './replayWire.js'
import type { Credentials } from './requestTypes.js'
import { checkVersion, resolveVersionChange, VersionChange } from './versionChecker.js'
import { toast } from 'svelte-sonner'

const DEFAULT_HOST = 'http://localhost:3000'
const ACTIVITY_TIMEOUT_MS = 10_000

export type GameLoadResult = {
    game?: Game
    actions: GameAction[]
    historyComplete?: boolean
    hostReplay?: HostReplayLoad
    plan?: PlayerPlan
}

export type HostReplayLoad = { revision: number; state?: PlayerReplayState }

export type GetGameOptions = {
    includeActions?: boolean
    hostView?: boolean
}

export type RealtimeTokenOptions = { relayStats?: boolean }

/** What else an Undo takes back or leaves, for the Player whose Action it takes back. */
export type UndoExtent = {
    /** Later Actions that stay, planned or not. */
    readonly keptActionIds?: readonly string[]
    /** Planned Actions that leave the plan. */
    readonly undoneStepIds?: readonly string[]
    /** Meant by somebody who acts as an administrator, not as a Player of the game. */
    readonly asAdmin?: boolean
}

export class TabletopApi {
    readonly supportsReproductionSeed?: boolean = true
    readonly supportsHostView?: boolean = true
    readonly supportsHostReplay?: boolean = true
    readonly supportsPlanning?: boolean = true
    readonly supportsKeepingOnUndo?: boolean = true
    private static readonly API_PREFIX = '/api/v1'
    private readonly host: string
    private readonly sseHost: string
    private readonly basePath = TabletopApi.API_PREFIX
    private readonly baseUrl: string
    private readonly baseSseUrl: string
    private wretch: Wretch
    versionChange: VersionChange | undefined = $state()
    private gameVersionProvider: GameVersionProvider | null = null

    constructor(
        host: string = DEFAULT_HOST,
        sseHost: string = DEFAULT_HOST,
        private readonly version?: string,
        private readonly onUnauthorized?: () => void,
        private readonly isSignedIn?: () => boolean
    ) {
        this.host = host
        this.sseHost = sseHost
        this.baseUrl = `${host}${this.basePath}`
        this.baseSseUrl = `${sseHost}${this.basePath}`

        const versionCheckerMiddleware = checkVersion({
            resolveExpectedVersion: () => this.version,
            headerName: 'X-Tabletop-Version',
            onVersionChange: (change) => this.recordVersionChange(change)
        })
        const gameUiVersionChecker = checkVersion({
            resolveExpectedVersion: (url) => {
                const gameId = this.resolveGameIdFromUrl(url)
                if (!gameId) {
                    return undefined
                }
                return this.gameVersionProvider?.getUiVersion(gameId)
            },
            headerName: 'X-TABLETOP-GAME-UI-VERSION',
            onVersionChange: (change) => this.recordVersionChange(change)
        })
        this.wretch = wretch()
            .url(this.baseUrl)
            .middlewares([versionCheckerMiddleware, gameUiVersionChecker])
            .options({ credentials: 'include' })
    }

    getTitlePreferences?: (titleId: string, userId: string) => Promise<PreferenceResponse> = async (
        titleId,
        userId
    ) => {
        const response = await this.wretch.get(this.preferenceUrl(titleId, userId)).res()
        return this.preferenceResponse(response)
    }

    updateTitlePreferences?: (
        titleId: string,
        userId: string,
        change: PreferenceChange,
        etag: string
    ) => Promise<PreferenceResponse> = async (titleId, _userId, change, etag) => {
        const response = await this.wretch
            .url(`/game/${encodeURIComponent(titleId)}/updateTitlePreferences`)
            .headers({ 'If-Match': etag })
            .post(change)
            .error(412, () => {
                throw new PreferenceError('Preferences changed', 412)
            })
            .res()
        return this.preferenceResponse(response)
    }

    private preferenceUrl(titleId: string, userId: string) {
        return `/game/${encodeURIComponent(titleId)}/preferences?account=${encodeURIComponent(userId)}`
    }

    private async preferenceResponse(response: Response): Promise<PreferenceResponse> {
        const body: unknown = await response.json()
        const etag = response.headers.get('ETag')
        if (
            !etag ||
            typeof body !== 'object' ||
            body === null ||
            !('payload' in body) ||
            !Compile(TitlePreferenceData).Check(body.payload)
        ) {
            throw new Error('Invalid preference response')
        }
        return { data: body.payload, etag }
    }

    async getGameCatalog(): Promise<GameCatalogEntry[]> {
        const response = await this.wretch.get('/catalog').json<{ payload: GameCatalogEntry[] }>()
        return response.payload
    }

    async getCharityTally(): Promise<CharityTally | undefined> {
        const response = await this.wretch
            .get('/pay-it-forward/tally')
            .notFound(() => undefined)
            .json<unknown>()
        if (response === undefined) return undefined
        Value.Assert(Type.Object({ payload: CharityTally }), response)
        return response.payload
    }

    async manifest<T = unknown>(): Promise<T> {
        const response = await this.wretch
            .get('/manifest')
            .unauthorized(() => {}) // 401 is okay here, we just return undefined
            .badRequest(this.handleError)
            .json<ApiResponse>()

        return response.payload as T
    }

    async getSelf(): Promise<User | undefined> {
        const response = await this.wretch
            .get('/user/self')
            .unauthorized(() => {}) // 401 is okay here, we just return undefined
            .badRequest(this.handleError)
            .json<UserResponse>()

        return response.payload.user
    }

    async login(credentials: Credentials) {
        const response = await this.wretch
            .post(credentials, '/auth/login')
            .unauthorized(this.onSignInUnauthorized)
            .badRequest(this.handleError)
            .json<UserResponse>()

        return response.payload.user
    }

    async loginGoogle(credential: string) {
        const response = await this.wretch
            .post({ credential }, '/auth/google/login')
            .unauthorized(this.onSignInUnauthorized)
            .badRequest(this.handleError)
            .json<UserResponse>()

        return response.payload.user as User
    }

    async linkGoogle(credential: string) {
        const response = await this.wretch
            .post({ credential }, '/auth/google/link')
            .unauthorized(this.on401)
            .forbidden(this.handleError)
            .badRequest(this.handleError)
            .json<UserResponse>()

        return response.payload.user as User
    }

    async beginDiscordAuthorization(
        purpose: DiscordAuthorizationPurpose
    ): Promise<DiscordAuthorizationStart> {
        const response = await this.wretch
            .post(undefined, `/auth/discord/begin/${purpose}`)
            .unauthorized(this.on401)
            .forbidden(this.handleError)
            .badRequest(this.handleError)
            .json<DiscordAuthorizationStartResponse>()

        return response.payload
    }

    async loginDiscord(code: string, state: string): Promise<User> {
        const response = await this.wretch
            .post({ code, state }, '/auth/discord/login')
            .unauthorized(this.handleError)
            .badRequest(this.handleError)
            .json<UserResponse>()

        return response.payload.user
    }

    async linkDiscord(code: string, state: string): Promise<User> {
        const response = await this.wretch
            .post({ code, state }, '/auth/discord/link')
            .unauthorized(this.handleError)
            .forbidden(this.handleError)
            .badRequest(this.handleError)
            .json<UserResponse>()

        return response.payload.user
    }

    async reauthenticateDiscord(code: string, state: string): Promise<void> {
        await this.wretch
            .post({ code, state }, '/auth/discord/reauthenticate')
            .unauthorized(this.handleError)
            .badRequest(this.handleError)
            .json()
    }

    async reauthenticateWithPassword(password: string): Promise<void> {
        await this.wretch
            .post({ password }, '/auth/reauthenticate')
            .unauthorized(this.onPasswordReauthenticationUnauthorized)
            .error(429, this.onReauthenticationRateLimit)
            .badRequest(this.handleError)
            .json()
    }

    async reauthenticateGoogle(credential: string): Promise<void> {
        await this.wretch
            .post({ credential }, '/auth/google/reauthenticate')
            .unauthorized(this.handleError)
            .badRequest(this.handleError)
            .json()
    }

    async logout() {
        await this.wretch.get('/auth/logout').json()
    }

    async logoutAll() {
        await this.wretch.post(undefined, '/auth/logoutAll').unauthorized(this.on401).json()
    }

    async deleteOwnAccount(): Promise<void> {
        await this.wretch
            .post(undefined, '/user/delete')
            .unauthorized(this.on401)
            .forbidden(this.handleError)
            .badRequest(this.handleError)
            .json()
    }

    async searchUsernames(query: string): Promise<string[]> {
        const response = await this.wretch
            .post({ query: query.trim() }, `/user/usernameSearch`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<UsernameSearchResponse>()

        return response.payload.usernames
    }

    async createUser(request: UserCreateRequest): Promise<User> {
        const response = await this.wretch
            .post(request, '/user/create')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<UserResponse>()
        return response.payload.user
    }

    async updateUser(request: UserUpdateRequest): Promise<User> {
        const response = await this.wretch
            .post(request, '/user/update')
            .unauthorized(this.on401)
            .forbidden(this.handleError)
            .badRequest(this.handleError)
            .json<UserResponse>()

        return response.payload.user
    }

    async updateUserPreferences(userId: string, preferences: UserPreferences): Promise<User> {
        const response = await this.wretch
            .post({ userId, preferences }, '/user/updatePreferences')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<UserResponse>()

        return response.payload.user
    }

    async pendingEmailChange(): Promise<PendingEmailChange | undefined> {
        const response = await this.wretch
            .get('/user/email/change')
            .unauthorized(this.on401)
            .json<PendingEmailChangeResponse>()
        const pending = response.payload.pending
        return pending ? { ...pending, expiresAt: new Date(pending.expiresAt) } : undefined
    }

    async requestEmailChange(email: string): Promise<PendingEmailChange> {
        const response = await this.wretch
            .post({ email }, '/user/email/change')
            .unauthorized(this.on401)
            .forbidden(this.handleError)
            .badRequest(this.handleError)
            .json<EmailChangeRequestedResponse>()
        const pending = response.payload.pending
        return { ...pending, expiresAt: new Date(pending.expiresAt) }
    }

    async confirmEmailChange(email: string, code: string): Promise<User> {
        const response = await this.wretch
            .post({ email, code }, '/user/email/change/confirm')
            .unauthorized(this.on401)
            .forbidden(this.handleError)
            .badRequest(this.handleError)
            .json<UserResponse>()
        return response.payload.user
    }

    async cancelEmailChange(): Promise<void> {
        await this.wretch.delete('/user/email/change').unauthorized(this.on401).json()
    }

    async updateUserTimeZone(
        timeZone: string,
        { onlyIfUnset = false }: { onlyIfUnset?: boolean } = {}
    ): Promise<User> {
        const response = await this.wretch
            .post({ timeZone, onlyIfUnset }, '/user/updateTimeZone')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<UserResponse>()

        return response.payload.user
    }

    async updateUserSeenLocale(locale: LocaleTag): Promise<User> {
        const response = await this.wretch
            .post({ locale }, '/user/updateSeenLocale')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<UserResponse>()

        return response.payload.user
    }

    async unlinkExternalAccount(externalId: string): Promise<User> {
        const response = await this.wretch
            .post({ externalId }, '/user/unlinkExternalAccount')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<UserResponse>()

        return response.payload.user
    }

    // Authorized by the emailed Set Password Challenge alone: no session is held or established
    async setPassword({
        password,
        challenge
    }: {
        password: string
        challenge: string
    }): Promise<string | undefined> {
        const response = await this.wretch
            .post({ password, challenge }, '/user/setPassword')
            .badRequest(this.handleError)
            .json<PasswordSetResponse>()
        return response.payload.username
    }

    async sendVerificationEmail(): Promise<Date> {
        const response = await this.wretch
            .post(undefined, '/user/resendEmailVerification')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<ChallengeIssuedResponse>()
        return new Date(response.payload.expiresAt)
    }

    async sendSensitiveChangeChallenge(request: SensitiveChangeRequest): Promise<Date> {
        const response = await this.wretch
            .post(request, '/user/sendEmailAuthVerification')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<ChallengeIssuedResponse>()
        return new Date(response.payload.expiresAt)
    }

    async sendPasswordResetEmail(email: string): Promise<Date> {
        const response = await this.wretch
            .post({ email }, '/user/email/sendPasswordReset')
            .badRequest(this.handleError)
            .json<ChallengeIssuedResponse>()
        return new Date(response.payload.expiresAt)
    }

    async verifyEmail(code: string): Promise<User> {
        const response = await this.wretch
            .post({ code }, '/user/email/verify')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<UserResponse>()

        return response.payload.user
    }

    async hasActiveGames(): Promise<boolean> {
        const response = await this.wretch
            .get('/games/hasActive')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<HasActiveGamesResponse>()

        return response.payload.hasActive
    }

    async getMyGames(scope?: 'current'): Promise<Game[]> {
        return (await this.getMyGameList(scope)).games
    }

    async getMyGameList(scope?: 'current'): Promise<GameList> {
        const response = await this.wretch
            .get(scope ? `/games/mine?scope=${scope}` : '/games/mine')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<GamesResponse>()

        return this.gameList(response)
    }

    async getFollowedGames(): Promise<Game[]> {
        const response = await this.wretch
            .get('/games/followed')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<GamesResponse>()

        return response.payload.games.map((game) => this.validateGame(game))
    }

    async followGame(gameId: string): Promise<void> {
        await this.wretch
            .post({ gameId }, '/game/follow')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<void>()
    }

    async unfollowGame(gameId: string): Promise<void> {
        await this.wretch
            .post({ gameId }, '/game/unfollow')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<void>()
    }

    async getMyGameHistory(before?: string): Promise<GameHistoryPage> {
        const params = new URLSearchParams()
        if (before) params.set('before', before)
        const response = await this.wretch
            .get(`/games/history?${params}`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<unknown>()
        Value.Assert(Type.Object({ payload: Type.Unknown() }), response)
        Value.Convert(GameHistoryPage, response.payload)
        Value.Assert(GameHistoryPage, response.payload)
        return response.payload
    }

    async getMyGameStats(): Promise<UserGameStats> {
        const response = await this.wretch
            .get('/games/stats')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<unknown>()
        Value.Assert(Type.Object({ payload: UserGameStats }), response)
        return response.payload
    }

    async getOpenGames(titleId: string): Promise<Game[]> {
        return (await this.getOpenGameList(titleId)).games
    }

    async getOpenGameList(titleId: string): Promise<GameList> {
        const response = await this.wretch
            .get(`/games/open/${titleId}`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<GamesResponse>()

        return this.gameList(response)
    }

    async getTitleActivity(titleId: string): Promise<TitleActivity> {
        return (await this.getTitleActivityList(titleId)).activity
    }

    async getTitleActivityList(titleId: string): Promise<TitleActivityList> {
        const { value, timeOffsets } = await this.requestActivity(
            `/games/activity/${encodeURIComponent(titleId)}`,
            'activity',
            TitleActivity,
            'Games of this title are temporarily unavailable'
        )
        return { activity: value, timeOffsets }
    }

    async getSeriesActivity(seriesId: string): Promise<SeriesActivity> {
        return (await this.getSeriesActivityList(seriesId)).activity
    }

    async getSeriesActivityList(seriesId: string): Promise<SeriesActivityList> {
        const { value, timeOffsets } = await this.requestActivity(
            `/games/series-activity/${encodeURIComponent(seriesId)}`,
            'activity',
            SeriesActivity,
            'Games of this series are temporarily unavailable'
        )
        return { activity: value, timeOffsets }
    }

    async getLobbySummary(scope: LobbyScope): Promise<LobbySummaryList> {
        const { value, timeOffsets } = await this.requestActivity(
            `/games${lobbyPath(scope)}/summary`,
            'summary',
            LobbySummary,
            'Games are temporarily unavailable'
        )
        return { summary: value, timeOffsets }
    }

    async getLobbyPage(
        scope: LobbyScope,
        list: PagedLobbyList,
        options: LobbyPageOptions
    ): Promise<LobbyPageList> {
        const query = new URLSearchParams(lobbyPageQuery(options)).toString()
        const { value, timeOffsets } = await this.requestActivity(
            `/games${lobbyPath(scope)}/${LOBBY_PAGE_PATHS[list]}${query ? `?${query}` : ''}`,
            'page',
            LobbyPage,
            'Games are temporarily unavailable'
        )
        return { page: value, timeOffsets }
    }

    private gameList(response: GamesResponse): GameList {
        return {
            games: response.payload.games.map((game) => this.validateGame(game)),
            timeOffsets: this.timeOffsets(response.payload.timeOffsets)
        }
    }

    // A backend that doesn't show time differences sends no offsets.
    private timeOffsets(offsets: unknown): TimeOffsets {
        if (offsets === undefined) return {}
        Value.Assert(TimeOffsets, offsets)
        return offsets
    }

    private async requestActivity<T extends TSchema>(
        path: string,
        key: 'activity' | 'summary' | 'page',
        schema: T,
        unavailableMessage: string
    ): Promise<{ value: Static<T>; timeOffsets: TimeOffsets }> {
        const request = new AbortController()
        const timeout = setTimeout(() => request.abort(), ACTIVITY_TIMEOUT_MS)
        try {
            const response = await this.wretch
                .options({ signal: request.signal })
                .get(path)
                .unauthorized(this.on401)
                .badRequest(this.handleError)
                .error(503, this.handleError)
                .json<unknown>()
            Value.Assert(
                Type.Object({ payload: Type.Record(Type.String(), Type.Unknown()) }),
                response
            )
            const value = Value.Default(schema, Value.Convert(schema, response.payload[key]))
            Value.Assert(schema, value)
            return { value, timeOffsets: this.timeOffsets(response.payload.timeOffsets) }
        } catch (error) {
            if (request.signal.aborted)
                throw new APIError({
                    name: ACTIVITY_UNAVAILABLE,
                    message: unavailableMessage
                })
            throw error
        } finally {
            clearTimeout(timeout)
        }
    }

    listTournaments(query: TournamentListQuery) {
        const params = new URLSearchParams({ scope: query.scope })
        if (query.after) params.set('after', query.after)
        if (query.titleId) params.set('titleId', query.titleId)
        return this.requestCompetition(`/tournaments/?${params}`, TournamentList)
    }

    listTournamentTitles() {
        return this.requestCompetition('/tournaments/titles', TournamentTitles)
    }

    getTournament(id: string) {
        return this.requestCompetition(`/tournaments/${encodeURIComponent(id)}`, TournamentDetail)
    }
    correctTournamentResult(id: string, request: CorrectTournamentResultRequest) {
        return this.requestCompetition(
            `/tournaments/${encodeURIComponent(id)}/results/correct`,
            Tournament,
            'POST',
            request
        )
    }
    withdrawTournamentEntrant(id: string, request: WithdrawTournamentEntrantRequest) {
        return this.requestCompetition(
            `/tournaments/${encodeURIComponent(id)}/entrants/withdraw`,
            Tournament,
            'POST',
            request
        )
    }
    substituteTournamentEntrant(id: string, request: SubstituteTournamentEntrantRequest) {
        return this.requestCompetition(
            `/tournaments/${encodeURIComponent(id)}/entrants/substitute`,
            Tournament,
            'POST',
            request
        )
    }
    rebuildTournamentStandings(id: string, revision: number) {
        return this.requestCompetition(
            `/tournaments/${encodeURIComponent(id)}/standings/rebuild`,
            Tournament,
            'POST',
            { revision }
        )
    }
    getTournamentSchedule(id: string) {
        return this.requestCompetition(
            `/tournaments/${encodeURIComponent(id)}/schedule`,
            TournamentSchedule
        )
    }
    previewTournamentSchedule(id: string, request: TournamentScheduleRequest) {
        return this.requestCompetition(
            `/tournaments/${encodeURIComponent(id)}/schedule/preview`,
            TournamentSchedule,
            'POST',
            request
        )
    }
    commitTournamentSchedule(id: string, request: CommitTournamentScheduleRequest) {
        return this.requestCompetition(
            `/tournaments/${encodeURIComponent(id)}/schedule`,
            TournamentSchedule,
            'POST',
            request
        )
    }
    createTournament(id: string, draft: TournamentDraft) {
        return this.requestCompetition('/tournaments/', Tournament, 'POST', { id, draft })
    }
    updateTournament(tournament: Tournament, draft: TournamentDraft) {
        return this.requestCompetition(
            `/tournaments/${encodeURIComponent(tournament.id)}`,
            Tournament,
            'PUT',
            {
                draft,
                revision: tournament.revision
            }
        )
    }
    actOnTournament(
        id: string,
        operation: 'publish' | 'cancel' | 'lock' | 'start' | 'leave' | 'pause' | 'resume' | 'retry'
    ) {
        return this.requestCompetition(
            `/tournaments/${encodeURIComponent(id)}/${operation}`,
            Tournament,
            'POST',
            {}
        )
    }
    joinTournament(id: string) {
        return this.requestCompetition(
            `/tournaments/${encodeURIComponent(id)}/join`,
            Tournament,
            'POST',
            {}
        )
    }
    listLeagues() {
        return this.requestCompetition('/leagues/', LeagueList)
    }
    getLeague(id: string, season?: number) {
        const path = `/leagues/${encodeURIComponent(id)}`
        return this.requestCompetition(
            season === undefined ? path : `${path}/seasons/${season}`,
            LeagueSeasonDetail
        )
    }
    previewLeagueAllocation(id: string) {
        return this.requestCompetition(
            `/leagues/${encodeURIComponent(id)}/preview`,
            LeagueAllocationPreview
        )
    }
    createLeague(id: string, draft: LeagueDraft) {
        return this.requestCompetition('/leagues/', League, 'POST', { id, draft })
    }
    updateLeague(league: League, draft: LeagueDraft) {
        return this.requestCompetition(
            `/leagues/${encodeURIComponent(league.id)}/update`,
            League,
            'POST',
            { draft, revision: league.revision }
        )
    }
    scheduleLeagueSignUp(id: string, operation: LeagueSignUpOperation, closesAt: number) {
        return this.requestCompetition(
            `/leagues/${encodeURIComponent(id)}/${operation}`,
            LeagueState,
            'POST',
            { closesAt }
        )
    }
    updateLeagueSignUpPolicy(id: string, policy: LeagueSignUpPolicy) {
        return this.requestCompetition(
            `/leagues/${encodeURIComponent(id)}/signUp/policy`,
            League,
            'POST',
            policy
        )
    }
    cancelLeagueSeason(id: string) {
        return this.requestCompetition(
            `/leagues/${encodeURIComponent(id)}/seasons/cancel`,
            LeagueState,
            'POST',
            {}
        )
    }
    actOnLeague(id: string, operation: LeagueEntrantOperation) {
        return this.requestCompetition(
            `/leagues/${encodeURIComponent(id)}/${operation}`,
            LeagueState,
            'POST',
            {}
        )
    }
    async getPublicGamePreview(gameId: string): Promise<PublicGamePreview | undefined> {
        const response = await this.wretch
            .get(`/game/public/${encodeURIComponent(gameId)}`)
            .notFound(() => undefined)
            .json<{ payload: unknown } | undefined>()
        return response ? Value.Parse(PublicGamePreview, response.payload) : undefined
    }

    async getGame(
        gameId: string,
        options: GetGameOptions = {}
    ): Promise<GameLoadResult & { game: Game }> {
        const query = new URLSearchParams()
        if (options.hostView) query.set('view', 'host')
        if (options.includeActions === false) query.set('includeActions', 'false')
        const path = `/game/get/${gameId}${query.size ? `?${query}` : ''}`
        const response = await this.wretch
            .get(path)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<GameWithActionsResponse>()

        if (options.hostView && response.payload.perspective !== undefined) {
            throw new Error('Host View request returned a projected Game')
        }
        const game = this.validateGame(response.payload.game)
        const actions = this.convertGameActions(response.payload.actions)
        const { hostReplaySupported, replayState, replayRevision } = response.payload

        return {
            game: game,
            actions,
            historyComplete: response.payload.historyComplete,
            ...(hostReplaySupported === true && replayRevision !== undefined
                ? {
                      hostReplay: {
                          revision: replayRevision,
                          ...(replayState ? { state: playerReplayStateFromWire(replayState) } : {})
                      }
                  }
                : {}),
            ...this.planIn(response.payload)
        }
    }

    async updateGame(game: Partial<Game>): Promise<Game> {
        const response = await this.wretch
            .post({ game }, '/game/update')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<GameResponse>()

        return this.validateGame(response.payload.game)
    }

    async deleteGame(gameId: string): Promise<void> {
        await this.wretch
            .post({ gameId }, '/game/delete')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<void>()
    }

    async reportBug(report: BugReportRequest): Promise<void> {
        await this.wretch
            .post(report, '/game/reportBug')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .error(429, () => {
                throw new APIError({
                    name: 'RateLimited',
                    message: 'Too many bug reports were sent recently'
                })
            })
            .json<void>()
    }

    async reportContent(report: ContentReportRequest): Promise<void> {
        await this.wretch
            .post(report, '/game/report')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .error(429, () => {
                throw new APIError({
                    name: 'RateLimited',
                    message: 'Too many reports were sent recently. Try again in a few minutes.'
                })
            })
            .error(503, () => {
                throw new APIError({
                    name: 'ReportingUnavailable',
                    message: 'Reporting is not available on this site.'
                })
            })
            .json<void>()
    }

    async checkInvitation(token: string): Promise<Game> {
        const response = await this.wretch
            .get(`/invitation/token/${token}`)
            .notFound(() => {
                throw new APIError({
                    name: 'InvitationNotFound',
                    message: 'The invitation was expired or not found'
                })
            })
            .unauthorized(() => {
                throw new APIError({
                    name: 'Unauthorized',
                    message: 'You are not authorized to view this invitation'
                })
            })
            .badRequest(this.handleError)
            .json<GameResponse>()

        return this.validateGame(response.payload.game)
    }

    async joinGame(gameId: string): Promise<Game> {
        const response = await this.wretch
            .post({ gameId }, '/game/join')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<GameResponse>()

        return this.validateGame(response.payload.game)
    }

    async declineGame(gameId: string): Promise<Game> {
        const response = await this.wretch
            .post({ gameId }, '/game/decline')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<GameResponse>()

        return this.validateGame(response.payload.game)
    }

    /** Game Specific Endpoints */

    async createGame(game: Partial<Game>, options?: GameCreationOptions): Promise<Game> {
        const response = await this.titleRequest(game.typeId!)
            .post({ game, options }, `/game/${game.typeId}/create`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<GameResponse>()

        return this.validateGame(response.payload.game)
    }

    async forkGame(game: Partial<Game>, actionIndex: number, name: string): Promise<Game> {
        const response = await this.titleRequest(game.typeId!)
            .post({ gameId: game.id, actionIndex, name }, `/game/${game.typeId}/fork`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<GameResponse>()

        return this.validateGame(response.payload.game)
    }

    async startGame(game: Game): Promise<Game> {
        const response = await this.titleRequest(game.typeId!)
            .post({ gameId: game.id }, `/game/${game.typeId}/start`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<GameResponse>()

        return this.validateGame(response.payload.game)
    }

    async applyAction(
        game: Game,
        action: GameAction,
        replayContext?: ActionReplayContext,
        plan?: readonly GameAction[],
        seen?: SeenPosition
    ): Promise<{
        actions: GameAction[]
        game: Game
        missingActions?: GameAction[]
        checksum?: number
        replayUpdate?: PlayerReplayUpdate
        plan?: PlayerPlan
    }> {
        const response = await this.titleRequest(game.typeId!)
            .post(
                {
                    gameId: game.id,
                    action,
                    ...(replayContext ? { replayContext } : {}),
                    ...(plan ? { plan } : {}),
                    ...(seen ? { seen } : {})
                },
                `/game/${game.typeId}/action/${action.type}`
            )
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<ApplyActionResponse>()

        const responseGame = this.validateGame(response.payload.game)
        const actions = this.convertGameActions(response.payload.actions)
        const missingActions = response.payload.missingActions
            ? this.convertGameActions(response.payload.missingActions)
            : undefined

        return {
            actions,
            game: responseGame,
            missingActions,
            checksum: response.payload.checksum,
            ...this.replayUpdateIn(response.payload),
            ...this.planIn(response.payload)
        }
    }

    async undoAction(
        game: Game,
        actionId: string,
        { keptActionIds = [], undoneStepIds = [], asAdmin = false }: UndoExtent = {}
    ): Promise<{
        actionReplay?: ProcessedActionReplay
        canonicalReplay: CanonicalActionReplay
        game: Game
        checksum: number
        undoneActions?: GameAction[]
        redoneActions?: GameAction[]
        perspective?: Visibility.Perspective
        replayUpdate?: PlayerReplayUpdate
        plan?: PlayerPlan
    }> {
        const response = await this.titleRequest(game.typeId!)
            .post(
                {
                    gameId: game.id,
                    actionId,
                    ...(undoneStepIds.length > 0 ? { undoneStepIds } : {}),
                    ...(keptActionIds.length > 0 ? { keptActionIds } : {}),
                    ...(asAdmin ? { asAdmin } : {})
                },
                `/game/${game.typeId}/undo${keptActionIds.length > 0 ? '/keeping' : ''}`
            )
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<UndoActionResponse>()

        const responseGame = this.validateGame(response.payload.game)
        const canonicalReplay = Value.Convert(
            CanonicalActionReplay,
            response.payload.canonicalReplay
        )
        Value.Assert(CanonicalActionReplay, canonicalReplay)
        const actionReplay = response.payload.actionReplay
            ? Value.Convert(ProcessedActionReplay, response.payload.actionReplay)
            : {
                  startIndex: canonicalReplay.startIndex,
                  actions: canonicalReplay.actions
              }
        Value.Assert(ProcessedActionReplay, actionReplay)
        // Game UI bundles are deployed separately and may still use the legacy undo contract.
        const undoneActions = response.payload.undoneActions
            ? this.convertGameActions(response.payload.undoneActions)
            : undefined
        const redoneActions = response.payload.redoneActions
            ? this.convertGameActions(response.payload.redoneActions)
            : undefined
        const perspective = response.payload.perspective
            ? Value.Parse(Visibility.Perspective, response.payload.perspective)
            : undefined

        return {
            actionReplay,
            canonicalReplay,
            game: responseGame,
            checksum: response.payload.checksum,
            undoneActions,
            redoneActions,
            perspective,
            ...this.replayUpdateIn(response.payload),
            ...this.planIn(response.payload)
        }
    }

    async editPlan(
        game: Pick<Game, 'id' | 'typeId'>,
        { expectedRevision, steps }: PlanEdit
    ): Promise<PlanEditResult> {
        const response = await this.titleRequest(game.typeId)
            .post({ gameId: game.id, expectedRevision, steps }, `/game/${game.typeId}/plan`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<PlanEditResponse>()

        const { plan, conflict } = response.payload
        return { plan: playerPlanFromWire(plan), conflict }
    }

    /** Has the host play the User's plan as far as it goes. What it plays arrives like any move. */
    async playPlan(game: Pick<Game, 'id' | 'typeId'>): Promise<void> {
        await this.titleRequest(game.typeId)
            .post({ gameId: game.id }, `/game/${game.typeId}/plan/play`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .res()
    }

    async editReplay(
        gameId: string,
        expectedRevision: number,
        { kind, ...change }: ReplayEdit
    ): Promise<ReplayEditResult> {
        const response = await this.wretch
            .post({ expectedRevision, ...change }, `/game/${gameId}/replay/${kind}`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<ReplayEditResponse>()

        return {
            replayUpdate: playerReplayUpdateFromWire(response.payload.replayUpdate),
            conflict: response.payload.conflict === true
        }
    }

    /** End of Game Specific Endpoints */

    async previewUndoVote(game: Game, target: UndoVoteTarget | number): Promise<UndoVotePreview> {
        const named = typeof target === 'number' ? { actionIndex: target } : target
        const response = await this.titleRequest(game.typeId)
            .post({ gameId: game.id, ...named }, `/game/${game.typeId}/vote/undo/preview`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<UndoVotePreviewResponse>()

        const preview = Value.Convert(UndoVotePreview, response.payload.preview)
        Value.Assert(UndoVotePreview, preview)
        return preview
    }

    async openUndoVote(game: Game, actionIndex: number, targetActionId: string): Promise<Game> {
        return this.postVote(game, 'undo/open', { actionIndex, targetActionId })
    }

    async requestCall(game: Game, declaredWinnerId?: string): Promise<Game> {
        return this.postVote(game, 'call', { declaredWinnerId })
    }

    async approveVote(game: Game, voteId: string): Promise<Game> {
        return this.postVote(game, 'approve', { voteId })
    }

    async declineVote(game: Game, voteId: string): Promise<Game> {
        return this.postVote(game, 'decline', { voteId })
    }

    async withdrawVote(game: Game, voteId: string): Promise<Game> {
        return this.postVote(game, 'withdraw', { voteId })
    }

    private async postVote(
        game: Game,
        route: VoteRoute,
        body:
            | { actionIndex: number; targetActionId: string }
            | { declaredWinnerId?: string }
            | { voteId: string }
    ): Promise<Game> {
        const response = await this.titleRequest(game.typeId)
            .post({ gameId: game.id, ...body }, `/game/${game.typeId}/vote/${route}`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<GameResponse>()

        return this.validateGame(response.payload.game)
    }

    private titleRequest(typeId: string) {
        return this.wretch.headers({
            'X-TABLETOP-GAME-LOGIC-VERSION': this.getGameLogicVersion(typeId),
            'X-TABLETOP-GAME-UI-VERSION': this.getGameUiVersion(typeId)
        })
    }

    async checkSync(
        gameId: string,
        checksum: number,
        index: number,
        replayRevision?: number
    ): Promise<{
        status: GameSyncStatus
        actions: GameAction[]
        checksum: number
        replayUpdate?: PlayerReplayUpdate
        plan?: PlayerPlan
    }> {
        const response = await this.wretch
            .post(
                {
                    gameId,
                    checksum,
                    index,
                    ...(replayRevision === undefined ? {} : { replayRevision })
                },
                `/game/checkSync`
            )
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<CheckSyncResponse>()

        const actions = this.convertGameActions(response.payload.actions)

        return {
            status: response.payload.status,
            actions,
            checksum: response.payload.checksum,
            ...this.replayUpdateIn(response.payload),
            ...this.planIn(response.payload)
        }
    }

    async getGameChat(gameId: string): Promise<GameChat> {
        const response = await this.wretch
            .get(`/chat/game/${gameId}`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<GameChatResponse>()

        const chat = Value.Convert(GameChat, response.payload.chat) as GameChat
        if (!Value.Check(GameChat, chat)) {
            throw new Error('Invalid GameChat format')
        }

        return chat
    }

    async sendGameChatMessage(
        gameChatMessage: GameChatMessage,
        gameId: string,
        checksum: number
    ): Promise<GameChatMessageResponsePayload> {
        const {
            payload: { message, checksum: newChecksum, missedMessages }
        } = await this.wretch
            .post({ message: gameChatMessage, gameId, checksum }, '/chat/message')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<GameChatMessageResponse>()

        const sentMessage = Value.Convert(GameChatMessage, message) as GameChatMessage
        if (!Value.Check(GameChatMessage, sentMessage)) {
            throw new Error('Invalid GameChatMessageResponse format')
        }

        return {
            message: sentMessage,
            checksum: newChecksum,
            missedMessages: missedMessages.map(
                (message) => Value.Convert(GameChatMessage, message) as GameChatMessage
            )
        }
    }

    async getGameChatBookmark(gameId: string): Promise<Bookmark> {
        const response = await this.wretch
            .get(`/chat/bookmark/${gameId}`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<BookmarkResponse>()

        const bookmark = Value.Convert(Bookmark, response.payload.bookmark) as Bookmark

        return bookmark
    }

    async setGameChatBookmark(lastReadTimestamp: Date, gameId: string): Promise<void> {
        await this.wretch
            .post({ gameId, lastReadTimestamp }, '/chat/bookmark')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<void>()
    }

    async getUnreadChatSummary(): Promise<UnreadChatSummary> {
        const response = await this.wretch
            .get('/chat/unread')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<{ status: string; payload: UnreadChatSummary }>()

        const converted = Value.Convert(UnreadChatSummary, response.payload) as UnreadChatSummary
        return {
            active: converted.active,
            finished: converted.finished.map((entry) => ({
                game: this.validateGame(entry.game),
                timestamp: entry.timestamp
            }))
        }
    }

    async getSseToken(): Promise<string> {
        const response = await this.wretch
            .get('/sse/token')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<TokenResponse>()

        return response.payload.token
    }

    async getRealtimeToken(
        gameIds: string[],
        { relayStats = false }: RealtimeTokenOptions = {}
    ): Promise<string> {
        const params = new URLSearchParams(gameIds.map((gameId) => ['game', gameId]))
        if (relayStats) params.set('relayStats', 'true')
        const response = await this.wretch
            .get(`/realtime/token?${params}`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<TokenResponse>()

        return response.payload.token
    }

    async getAblyToken(gameIds: string[] = []): Promise<AblyTokenRequest> {
        const params = new URLSearchParams(gameIds.map((gameId) => ['game', gameId]))
        const response = await this.wretch
            .get(`/auth/ably/token?${params}`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<AblyTokenResponse>()

        return response.payload.token
    }

    async subscribeToPushNotifications(subscription: PushSubscription) {
        await this.wretch
            .post({ subscription: subscription.toJSON() }, '/notification/webpush/subscribe')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .res()
    }

    async unsubscribeFromPushNotifications(endpoint: string) {
        await this.wretch
            .post({ endpoint }, '/notification/webpush/unsubscribe')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .res()
    }

    async getTopicRegistrations(): Promise<UserTopicRegistrations> {
        const response = await this.wretch
            .get('/notification/registrations')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<{ payload: { registrations: UserTopicRegistrations } }>()
        return response.payload.registrations
    }

    async disconnectDiscordBot(): Promise<void> {
        await this.wretch
            .post({}, '/notification/discord/disconnect')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .res()
    }

    /** A one-time t.me link that connects the chat which opens it; it works for an hour. */
    async createTelegramLink(): Promise<string> {
        const response = await this.wretch
            .post({}, '/notification/telegram/link')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<{ payload: { url: string } }>()
        return response.payload.url
    }

    async disconnectTelegram(): Promise<void> {
        await this.wretch
            .post({}, '/notification/telegram/disconnect')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .res()
    }

    async connectDiscordWebhook(url: string): Promise<DiscordWebhookConnectResult> {
        const response = await this.wretch
            .post({ url }, '/notification/discord-webhook/connect')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<{ payload: { result: DiscordWebhookConnectResult } }>()
        return response.payload.result
    }

    async disconnectDiscordWebhook(): Promise<void> {
        await this.wretch
            .post({}, '/notification/discord-webhook/disconnect')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .res()
    }

    async searchUsers(query: string): Promise<User[]> {
        const response = await this.wretch
            .get(`/admin/users/search?query=${encodeURIComponent(query.trim())}`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<UsersResponse>()

        return response.payload.users
    }

    async getUserNotificationsAsAdministrator(userId: string): Promise<AdminTopicRegistrations> {
        const response = await this.wretch
            .get(`/admin/users/${encodeURIComponent(userId)}/notifications`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<{ payload: { registrations: AdminTopicRegistrations } }>()

        return response.payload.registrations
    }

    async getUserGamesAsAdministrator(userId: string): Promise<Game[]> {
        const response = await this.wretch
            .get(`/admin/users/${encodeURIComponent(userId)}/games`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<GamesResponse>()

        return response.payload.games.map((game) => this.validateGame(game))
    }

    async getTimeDifferenceNotice(): Promise<TimeDifferenceNoticeStatus> {
        const response = await this.wretch
            .get('/admin/users/time-difference-notice')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<unknown>()
        return this.validPayload(TimeDifferenceNoticeStatus, response)
    }

    async queueTimeDifferenceNotice(): Promise<TimeDifferenceNoticeQueueing> {
        const response = await this.wretch
            .post({}, '/admin/users/time-difference-notice')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<unknown>()
        return this.validPayload(TimeDifferenceNoticeQueueing, response)
    }

    private validPayload<T extends TSchema>(schema: T, response: unknown): Static<T> {
        Value.Assert(Type.Object({ payload: Type.Unknown() }), response)
        const payload = Value.Convert(schema, response.payload)
        Value.Assert(schema, payload)
        return payload
    }

    async assignUserRoles(userId: string, roles: AdminAssignableRole[]): Promise<User> {
        const response = await this.wretch
            .post({ roles }, `/admin/users/${encodeURIComponent(userId)}/roles`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<UserResponse>()

        return response.payload.user
    }

    async renameUser(userId: string, username: string): Promise<User> {
        return this.moderateUser(userId, 'username', { username })
    }

    async banUser(userId: string): Promise<User> {
        return this.moderateUser(userId, 'ban', {})
    }

    async unbanUser(userId: string): Promise<User> {
        return this.moderateUser(userId, 'unban', {})
    }

    async deleteUser(userId: string): Promise<User> {
        return this.moderateUser(userId, 'delete', {})
    }

    async redactGameChatMessage(gameId: string, messageId: string): Promise<void> {
        await this.wretch
            .post(
                {},
                `/admin/games/${encodeURIComponent(gameId)}/chat/${encodeURIComponent(messageId)}/redact`
            )
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<void>()
    }

    async renameGameAsAdministrator(gameId: string, name: string): Promise<Game> {
        const response = await this.wretch
            .post({ name }, `/admin/games/${encodeURIComponent(gameId)}/rename`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<GameResponse>()

        return this.validateGame(response.payload.game)
    }

    async handOverSeatAsAdministrator(
        gameId: string,
        playerId: string,
        username: string
    ): Promise<Game> {
        const response = await this.wretch
            .post(
                { username },
                `/admin/games/${encodeURIComponent(gameId)}/players/${encodeURIComponent(playerId)}/handover`
            )
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<GameResponse>()

        return this.validateGame(response.payload.game)
    }

    async emailUserAsAdministrator(
        userId: string,
        message: string,
        gameId: string | undefined
    ): Promise<void> {
        await this.wretch
            .post(
                { message, ...(gameId ? { gameId } : {}) },
                `/admin/users/${encodeURIComponent(userId)}/email`
            )
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<void>()
    }

    private async moderateUser(userId: string, operation: string, body: object): Promise<User> {
        const response = await this.wretch
            .post(body, `/admin/users/${encodeURIComponent(userId)}/${operation}`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<UserResponse>()

        return response.payload.user
    }

    async getActiveGamesForTitle(titleId: string): Promise<Game[]> {
        const response = await this.wretch
            .get(`/admin/games/active?titleId=${encodeURIComponent(titleId)}`)
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<GamesResponse>()

        return response.payload.games.map((game) => this.validateGame(game))
    }

    async getSiteStatsReport(range: UtcDayRange): Promise<SiteStatsReport> {
        const response = await this.wretch
            .get(
                `/admin/stats/report?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`
            )
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<unknown>()
        Value.Assert(Type.Object({ payload: SiteStatsReport }), response)
        return response.payload
    }

    async getSiteStatsNow(): Promise<SiteStatsNow> {
        const response = await this.wretch
            .get('/admin/stats/now')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<unknown>()
        Value.Assert(Type.Object({ payload: SiteStatsNow }), response)
        return response.payload
    }

    async startSiteStatsRollup(): Promise<string> {
        const response = await this.wretch
            .post({}, '/admin/stats/rollup')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<unknown>()
        Value.Assert(Type.Object({ payload: Type.Object({ runId: Type.String() }) }), response)
        return response.payload.runId
    }

    async setGameState(state: GameState): Promise<void> {
        await this.wretch
            .post({ state }, '/admin/setGameState')
            .unauthorized(this.on401)
            .badRequest(this.handleError)
            .json<void>()
    }

    getEventSource(path: string): EventSource {
        return new EventSource(`${this.baseSseUrl}${path}`, {
            withCredentials: true
        })
    }

    setGameVersionProvider(provider: GameVersionProvider | null) {
        this.gameVersionProvider = provider
    }

    private async requestCompetition<T extends TSchema>(
        path: string,
        schema: T,
        method = 'GET',
        body?: object
    ): Promise<Static<T>> {
        const request = body === undefined ? this.wretch : this.wretch.json(body)
        const data = await request
            .url(path)
            .options({ cache: 'no-store' })
            .catcherFallback(this.handleError)
            .fetch(method)
            .unauthorized(this.on401)
            .json<unknown>()
        Value.Assert(Type.Object({ status: Type.Literal('ok'), payload: Type.Unknown() }), data)
        Value.Assert(schema, data.payload)
        return data.payload
    }

    private getGameLogicVersion(gameId: string): string {
        const version = this.gameVersionProvider?.getLogicVersion(gameId)
        assertExists(version, `No logic version found for game ID: ${gameId}`)
        return version
    }

    private getGameUiVersion(gameId: string): string {
        const version = this.gameVersionProvider?.getUiVersion(gameId)
        assertExists(version, `No UI version found for game ID: ${gameId}`)
        return version
    }

    private resolveGameIdFromUrl(url: string): string | null {
        const raw = url.split('?')[0] ?? ''
        let pathname = raw
        if (raw.startsWith('http://') || raw.startsWith('https://')) {
            try {
                pathname = new URL(raw).pathname
            } catch {
                return null
            }
        } else if (!raw.startsWith('/')) {
            pathname = `/${raw}`
        }
        const match = pathname.match(/\/game\/([^/]+)(?:\/|$)/)
        return match?.[1] ?? null
    }

    private recordVersionChange(change: VersionChange): void {
        if (
            this.versionChange === VersionChange.MajorUpgrade ||
            this.versionChange === VersionChange.Rollback ||
            (this.versionChange === VersionChange.MinorUpgrade &&
                change === VersionChange.PatchUpgrade)
        )
            return
        this.versionChange = change
    }

    private handleError = async (error: WretchError) => {
        if (error.json?.error.name && error.json?.error.message) {
            const apiError = new APIError({
                name: error.json.error.name,
                message: error.json.error.message,
                metadata: error.json.error.metadata
            })
            if (apiError.name === 'GameVersionMismatch') {
                const metadata = apiError.metadata as
                    { requestedVersion?: string; serverVersion?: string } | undefined
                const requestedVersion = metadata?.requestedVersion
                const serverVersion = metadata?.serverVersion
                if (requestedVersion && serverVersion) {
                    const change = resolveVersionChange(requestedVersion, serverVersion)
                    if (change) {
                        this.recordVersionChange(change)
                    }
                }
            }
            throw apiError
        } else {
            throw new APIError({ name: 'UnknownError', message: 'An unknown error occurred' })
        }
    }

    private onSignInUnauthorized = async (error: WretchError) => {
        if (error.json?.error?.name === 'AccountUnavailableError') {
            return this.handleError(error)
        }
        throw error
    }

    private onPasswordReauthenticationUnauthorized = async (error: WretchError) => {
        if (error.json?.error?.name === 'ReauthenticationFailedError') {
            return this.handleError(error)
        }
        return this.on401()
    }

    private onReauthenticationRateLimit = (error: WretchError) => {
        const retryAfter = error.response?.headers.get('retry-after')
        throw new APIError({
            name: 'ReauthenticationRateLimitError',
            message: retryAfter
                ? `Too many confirmation attempts. Try again in ${retryAfter} seconds.`
                : 'Too many confirmation attempts. Please wait before trying again.'
        })
    }

    private on401 = async () => {
        // Signing out ends the session before the site stops the requests that need it
        if (this.isSignedIn?.() === false) {
            throw new APIError({ name: 'Unauthorized', message: 'No one is signed in' })
        }
        this.onUnauthorized?.()
        toast.error('Your session has timed out.  Rerouting to login page.')
        window.location.reload()
        // let the window reload
        await new Promise((r) => setTimeout(r, 60000))
    }

    private validateGame(game: Game): Game {
        const clone = structuredClone(game)
        const validGame = GameValidator.Default(GameValidator.Convert(clone)) as Game
        if (!GameValidator.Check(validGame)) {
            throw new APIError({
                name: 'InvalidGameData',
                message: 'The game data received from the server is invalid',
                metadata: { game, errors: GameValidator.Errors(clone) }
            })
        }
        return validGame
    }

    private convertGameActions(actions: GameAction[]): GameAction[] {
        return actions.map((action) => {
            const convertedAction = Value.Convert(GameAction, action)
            Value.Assert(GameAction, convertedAction)
            return convertedAction
        })
    }

    private planIn({ plan }: { plan?: PlayerPlan }): { plan?: PlayerPlan } {
        return plan ? { plan: playerPlanFromWire(plan) } : {}
    }

    private replayUpdateIn(payload: { replayUpdate?: PlayerReplayUpdate }): {
        replayUpdate?: PlayerReplayUpdate
    } {
        return payload.replayUpdate
            ? { replayUpdate: playerReplayUpdateFromWire(payload.replayUpdate) }
            : {}
    }
}

type VoteRoute = 'undo/open' | 'call' | 'approve' | 'decline' | 'withdraw'

export type TabletopApiPublic = Pick<TabletopApi, keyof TabletopApi>

export type GameVersionProvider = {
    getLogicVersion(gameId: string): string | undefined
    getUiVersion(gameId: string): string | undefined
}
