import type {
    BugReportRequest,
    ContentReportRequest,
    AdminAssignableRole,
    Bookmark,
    GameCatalogEntry,
    CharityTally,
    GameHistoryPage,
    TitleActivity,
    SeriesActivity,
    LobbyPageOptions,
    LobbyScope,
    PagedLobbyList,
    UserGameStats,
    CanonicalActionReplay,
    Game,
    PublicGamePreview,
    GameAction,
    GameChat,
    GameChatMessage,
    GameState,
    GameSyncStatus,
    ProcessedActionReplay,
    User,
    UserCreateRequest,
    UserUpdateRequest,
    UserPreferences,
    Visibility,
    Tournament,
    TournamentDetail,
    TournamentList,
    TournamentTitles,
    TournamentSchedule,
    UndoVotePreview,
    UndoVoteTarget,
    League,
    LeagueAllocationPreview,
    LeagueList,
    LeagueSeasonDetail,
    LeagueState,
    SensitiveChangeRequest,
    PendingEmailChange,
    SiteStatsNow,
    SiteStatsReport,
    UtcDayRange,
    DiscordWebhookConnectResult,
    UserTopicRegistrations,
    AdminTopicRegistrations,
    LocaleTag,
    TimeDifferenceNoticeQueueing,
    TimeDifferenceNoticeStatus,
    ReplayEdit,
    PlanEdit,
    PlanEditResult,
    ReplayEditResult
} from '@tabletop/common'
import type {
    GameVersionProvider,
    GetGameOptions,
    RealtimeTokenOptions,
    UndoExtent
} from '$lib/network/tabletopApi.svelte.js'
import type { Credentials } from '$lib/network/requestTypes.js'
import type {
    AblyTokenRequest,
    DiscordAuthorizationPurpose,
    DiscordAuthorizationStart,
    GameChatMessageResponsePayload,
    GameList,
    LobbyPageList,
    LobbySummaryList,
    SeriesActivityList,
    TitleActivityList
} from '$lib/network/responseTypes.js'
import type { VersionChange } from '$lib/network/versionChecker.js'
import type { RemoteApiService } from '$lib/services/remoteApiService.js'

export class DummyRemoteApiService implements RemoteApiService {
    async getPublicGamePreview(_gameId: string): Promise<PublicGamePreview | undefined> {
        return this.fail('getPublicGamePreview')
    }

    readonly supportsHostView?: boolean = true
    readonly supportsHostReplay?: boolean = false
    readonly supportsPlanning?: boolean = false
    readonly supportsKeepingOnUndo?: boolean = false
    private fail(method: string): never {
        throw new Error(`DummyRemoteApiService.${method} is not implemented`)
    }

    get versionChange(): VersionChange | undefined {
        return
    }

    set versionChange(_value: VersionChange | undefined) {
        return
    }

    async getGameCatalog(): Promise<GameCatalogEntry[]> {
        return this.fail('getGameCatalog')
    }

    async getCharityTally(): Promise<CharityTally | undefined> {
        return this.fail('getCharityTally')
    }

    async getMyGameHistory(): Promise<GameHistoryPage> {
        return this.fail('getMyGameHistory')
    }

    async getMyGameStats(): Promise<UserGameStats> {
        return this.fail('getMyGameStats')
    }

    async correctTournamentResult(): Promise<Tournament> {
        return this.fail('correctTournamentResult')
    }

    async withdrawTournamentEntrant(): Promise<Tournament> {
        return this.fail('withdrawTournamentEntrant')
    }

    async substituteTournamentEntrant(): Promise<Tournament> {
        return this.fail('substituteTournamentEntrant')
    }

    async rebuildTournamentStandings(): Promise<Tournament> {
        return this.fail('rebuildTournamentStandings')
    }

    async listTournaments(): Promise<TournamentList> {
        return this.fail('listTournaments')
    }

    async listTournamentTitles(): Promise<TournamentTitles> {
        return this.fail('listTournamentTitles')
    }

    async getTournament(): Promise<TournamentDetail> {
        return this.fail('getTournament')
    }

    async getTournamentSchedule(): Promise<TournamentSchedule> {
        return this.fail('getTournamentSchedule')
    }

    async previewTournamentSchedule(): Promise<TournamentSchedule> {
        return this.fail('previewTournamentSchedule')
    }

    async commitTournamentSchedule(): Promise<TournamentSchedule> {
        return this.fail('commitTournamentSchedule')
    }

    async createTournament(): Promise<Tournament> {
        return this.fail('createTournament')
    }

    async updateTournament(): Promise<Tournament> {
        return this.fail('updateTournament')
    }

    async actOnTournament(): Promise<Tournament> {
        return this.fail('actOnTournament')
    }

    async joinTournament(): Promise<Tournament> {
        return this.fail('joinTournament')
    }

    async listLeagues(): Promise<LeagueList> {
        return this.fail('listLeagues')
    }

    async getLeague(): Promise<LeagueSeasonDetail> {
        return this.fail('getLeague')
    }

    async previewLeagueAllocation(): Promise<LeagueAllocationPreview> {
        return this.fail('previewLeagueAllocation')
    }

    async createLeague(): Promise<League> {
        return this.fail('createLeague')
    }

    async updateLeague(): Promise<League> {
        return this.fail('updateLeague')
    }

    async scheduleLeagueSignUp(): Promise<LeagueState> {
        return this.fail('scheduleLeagueSignUp')
    }

    async updateLeagueSignUpPolicy(): Promise<League> {
        return this.fail('updateLeagueSignUpPolicy')
    }

    async cancelLeagueSeason(): Promise<LeagueState> {
        return this.fail('cancelLeagueSeason')
    }

    async actOnLeague(): Promise<LeagueState> {
        return this.fail('actOnLeague')
    }

    async getSelf(): Promise<User | undefined> {
        return this.fail('getSelf')
    }

    async manifest<T = unknown>(): Promise<T> {
        return this.fail('manifest')
    }

    setGameVersionProvider(_provider: GameVersionProvider | null) {
        this.fail('setGameVersionProvider')
    }

    async login(_credentials: Credentials): Promise<User> {
        return this.fail('login')
    }

    async loginGoogle(_credential: string): Promise<User> {
        return this.fail('loginGoogle')
    }

    async linkGoogle(_credential: string): Promise<User> {
        return this.fail('linkGoogle')
    }

    async beginDiscordAuthorization(
        _purpose: DiscordAuthorizationPurpose
    ): Promise<DiscordAuthorizationStart> {
        return this.fail('beginDiscordAuthorization')
    }

    async loginDiscord(_code: string, _state: string): Promise<User> {
        return this.fail('loginDiscord')
    }

    async linkDiscord(_code: string, _state: string): Promise<User> {
        return this.fail('linkDiscord')
    }

    async reauthenticateDiscord(_code: string, _state: string): Promise<void> {
        return this.fail('reauthenticateDiscord')
    }

    async reauthenticateWithPassword(_password: string): Promise<void> {
        return this.fail('reauthenticateWithPassword')
    }

    async reauthenticateGoogle(_credential: string): Promise<void> {
        return this.fail('reauthenticateGoogle')
    }

    async logout(): Promise<void> {
        return this.fail('logout')
    }

    async deleteOwnAccount(): Promise<void> {
        return this.fail('deleteOwnAccount')
    }

    async logoutAll(): Promise<void> {
        return this.fail('logoutAll')
    }

    async searchUsernames(_query: string): Promise<string[]> {
        return this.fail('searchUsernames')
    }

    async createUser(_request: UserCreateRequest): Promise<User> {
        return this.fail('createUser')
    }

    async updateUser(_request: UserUpdateRequest): Promise<User> {
        return this.fail('updateUser')
    }

    async updateUserPreferences(_userId: string, _preferences: UserPreferences): Promise<User> {
        return this.fail('updateUserPreferences')
    }

    async updateUserTimeZone(
        _timeZone: string,
        _options?: { onlyIfUnset?: boolean }
    ): Promise<User> {
        return this.fail('updateUserTimeZone')
    }

    async updateUserSeenLocale(_locale: LocaleTag): Promise<User> {
        return this.fail('updateUserSeenLocale')
    }

    async unlinkExternalAccount(_externalId: string): Promise<User> {
        return this.fail('unlinkExternalAccount')
    }

    async setPassword({
        password: _password,
        challenge: _challenge
    }: {
        password: string
        challenge: string
    }): Promise<string | undefined> {
        return this.fail('setPassword')
    }

    async sendVerificationEmail(): Promise<Date> {
        return this.fail('sendVerificationEmail')
    }

    async sendSensitiveChangeChallenge(_request: SensitiveChangeRequest): Promise<Date> {
        return this.fail('sendSensitiveChangeChallenge')
    }

    async pendingEmailChange(): Promise<PendingEmailChange | undefined> {
        return this.fail('pendingEmailChange')
    }

    async requestEmailChange(_email: string): Promise<PendingEmailChange> {
        return this.fail('requestEmailChange')
    }

    async confirmEmailChange(_email: string, _code: string): Promise<User> {
        return this.fail('confirmEmailChange')
    }

    async cancelEmailChange(): Promise<void> {
        return this.fail('cancelEmailChange')
    }

    async sendPasswordResetEmail(_email: string): Promise<Date> {
        return this.fail('sendPasswordResetEmail')
    }

    async verifyEmail(_code: string): Promise<User> {
        return this.fail('verifyEmail')
    }

    async hasActiveGames(): Promise<boolean> {
        return this.fail('hasActiveGames')
    }

    async getTimeDifferenceNotice(): Promise<TimeDifferenceNoticeStatus> {
        return this.fail('getTimeDifferenceNotice')
    }

    async queueTimeDifferenceNotice(): Promise<TimeDifferenceNoticeQueueing> {
        return this.fail('queueTimeDifferenceNotice')
    }

    async getMyGames(): Promise<Game[]> {
        return this.fail('getMyGames')
    }

    async getFollowedGames(): Promise<Game[]> {
        return this.fail('getFollowedGames')
    }

    async followGame(_gameId: string): Promise<void> {
        return this.fail('followGame')
    }

    async unfollowGame(_gameId: string): Promise<void> {
        return this.fail('unfollowGame')
    }

    async getMyGameList(): Promise<GameList> {
        return this.fail('getMyGameList')
    }

    async getOpenGames(_titleId: string): Promise<Game[]> {
        return this.fail('getOpenGames')
    }

    async getOpenGameList(_titleId: string): Promise<GameList> {
        return this.fail('getOpenGameList')
    }

    async getTitleActivity(_titleId: string): Promise<TitleActivity> {
        return this.fail('getTitleActivity')
    }

    async getTitleActivityList(_titleId: string): Promise<TitleActivityList> {
        return this.fail('getTitleActivityList')
    }

    async getSeriesActivity(_seriesId: string): Promise<SeriesActivity> {
        return this.fail('getSeriesActivity')
    }

    async getSeriesActivityList(_seriesId: string): Promise<SeriesActivityList> {
        return this.fail('getSeriesActivityList')
    }

    async getLobbySummary(_scope: LobbyScope): Promise<LobbySummaryList> {
        return this.fail('getLobbySummary')
    }

    async getLobbyPage(
        _scope: LobbyScope,
        _list: PagedLobbyList,
        _options: LobbyPageOptions
    ): Promise<LobbyPageList> {
        return this.fail('getLobbyPage')
    }

    async getGame(
        _gameId: string,
        _options?: GetGameOptions
    ): Promise<{ game: Game; actions: GameAction[] }> {
        return this.fail('getGame')
    }

    async createGame(_game: Partial<Game>): Promise<Game> {
        return this.fail('createGame')
    }

    async forkGame(_game: Partial<Game>, _actionIndex: number, _name: string): Promise<Game> {
        return this.fail('forkGame')
    }

    async updateGame(_game: Partial<Game>): Promise<Game> {
        return this.fail('updateGame')
    }

    async deleteGame(_gameId: string): Promise<void> {
        return this.fail('deleteGame')
    }

    async reportBug(_report: BugReportRequest): Promise<void> {
        return this.fail('reportBug')
    }

    async reportContent(_report: ContentReportRequest): Promise<void> {
        return this.fail('reportContent')
    }

    async checkInvitation(_token: string): Promise<Game> {
        return this.fail('checkInvitation')
    }

    async joinGame(_gameId: string): Promise<Game> {
        return this.fail('joinGame')
    }

    async declineGame(_gameId: string): Promise<Game> {
        return this.fail('declineGame')
    }

    async startGame(_game: Game): Promise<Game> {
        return this.fail('startGame')
    }

    async applyAction(
        _game: Game,
        _action: GameAction
    ): Promise<{ actions: GameAction[]; game: Game; missingActions?: GameAction[] }> {
        return this.fail('applyAction')
    }

    async undoAction(
        _game: Game,
        _actionId: string,
        _extent?: UndoExtent
    ): Promise<{
        actionReplay?: ProcessedActionReplay
        canonicalReplay: CanonicalActionReplay
        game: Game
        checksum: number
        perspective?: Visibility.Perspective
    }> {
        return this.fail('undoAction')
    }

    async previewUndoVote(_game: Game, _target: UndoVoteTarget | number): Promise<UndoVotePreview> {
        return this.fail('previewUndoVote')
    }

    async openUndoVote(_game: Game, _actionIndex: number, _targetActionId: string): Promise<Game> {
        return this.fail('openUndoVote')
    }

    async requestCall(_game: Game, _declaredWinnerId?: string): Promise<Game> {
        return this.fail('requestCall')
    }

    async approveVote(_game: Game, _voteId: string): Promise<Game> {
        return this.fail('approveVote')
    }

    async declineVote(_game: Game, _voteId: string): Promise<Game> {
        return this.fail('declineVote')
    }

    async withdrawVote(_game: Game, _voteId: string): Promise<Game> {
        return this.fail('withdrawVote')
    }

    async checkSync(
        _gameId: string,
        _checksum: number,
        _index: number
    ): Promise<{ status: GameSyncStatus; actions: GameAction[]; checksum: number }> {
        return this.fail('checkSync')
    }

    async editReplay(
        _gameId: string,
        _expectedRevision: number,
        _edit: ReplayEdit
    ): Promise<ReplayEditResult> {
        return this.fail('editReplay')
    }

    async editPlan(_game: Pick<Game, 'id'>, _edit: PlanEdit): Promise<PlanEditResult> {
        return this.fail('editPlan')
    }

    async playPlan(_game: Pick<Game, 'id'>): Promise<void> {
        return this.fail('playPlan')
    }

    async getGameChat(_gameId: string): Promise<GameChat> {
        return this.fail('getGameChat')
    }

    async sendGameChatMessage(
        _gameChatMessage: GameChatMessage,
        _gameId: string,
        _checksum: number
    ): Promise<GameChatMessageResponsePayload> {
        return this.fail('sendGameChatMessage')
    }

    async getGameChatBookmark(_gameId: string): Promise<Bookmark> {
        return this.fail('getGameChatBookmark')
    }

    async setGameChatBookmark(_lastReadTimestamp: Date, _gameId: string): Promise<void> {
        return this.fail('setGameChatBookmark')
    }

    async getSseToken(): Promise<string> {
        return this.fail('getSseToken')
    }

    async getRealtimeToken(_gameIds: string[], _options?: RealtimeTokenOptions): Promise<string> {
        return this.fail('getRealtimeToken')
    }

    async getAblyToken(_gameIds?: string[]): Promise<AblyTokenRequest> {
        return this.fail('getAblyToken')
    }

    async subscribeToPushNotifications(_subscription: PushSubscription): Promise<void> {
        return this.fail('subscribeToPushNotifications')
    }

    async unsubscribeFromPushNotifications(_endpoint: string): Promise<void> {
        return this.fail('unsubscribeFromPushNotifications')
    }

    async getTopicRegistrations(): Promise<UserTopicRegistrations> {
        return this.fail('getTopicRegistrations')
    }

    async disconnectDiscordBot(): Promise<void> {
        return this.fail('disconnectDiscordBot')
    }

    async createTelegramLink(): Promise<string> {
        return this.fail('createTelegramLink')
    }

    async disconnectTelegram(): Promise<void> {
        return this.fail('disconnectTelegram')
    }

    async connectDiscordWebhook(_url: string): Promise<DiscordWebhookConnectResult> {
        return this.fail('connectDiscordWebhook')
    }

    async disconnectDiscordWebhook(): Promise<void> {
        return this.fail('disconnectDiscordWebhook')
    }

    async searchUsers(_query: string): Promise<User[]> {
        return this.fail('searchUsers')
    }

    async getUserNotificationsAsAdministrator(_userId: string): Promise<AdminTopicRegistrations> {
        return this.fail('getUserNotificationsAsAdministrator')
    }

    async getUserGamesAsAdministrator(_userId: string): Promise<Game[]> {
        return this.fail('getUserGamesAsAdministrator')
    }

    async assignUserRoles(_userId: string, _roles: AdminAssignableRole[]): Promise<User> {
        return this.fail('assignUserRoles')
    }

    async renameUser(_userId: string, _username: string): Promise<User> {
        return this.fail('renameUser')
    }

    async banUser(_userId: string): Promise<User> {
        return this.fail('banUser')
    }

    async deleteUser(_userId: string): Promise<User> {
        return this.fail('deleteUser')
    }

    async redactGameChatMessage(_gameId: string, _messageId: string): Promise<void> {
        return this.fail('redactGameChatMessage')
    }

    async renameGameAsAdministrator(_gameId: string, _name: string): Promise<Game> {
        return this.fail('renameGameAsAdministrator')
    }

    async handOverSeatAsAdministrator(
        _gameId: string,
        _playerId: string,
        _username: string
    ): Promise<Game> {
        return this.fail('handOverSeatAsAdministrator')
    }

    async emailUserAsAdministrator(
        _userId: string,
        _message: string,
        _gameId: string | undefined
    ): Promise<void> {
        return this.fail('emailUserAsAdministrator')
    }

    async unbanUser(_userId: string): Promise<User> {
        return this.fail('unbanUser')
    }

    async getActiveGamesForTitle(_titleId: string): Promise<Game[]> {
        return this.fail('getActiveGamesForTitle')
    }

    async getSiteStatsReport(_range: UtcDayRange): Promise<SiteStatsReport> {
        return this.fail('getSiteStatsReport')
    }

    async getSiteStatsNow(): Promise<SiteStatsNow> {
        return this.fail('getSiteStatsNow')
    }

    async startSiteStatsRollup(): Promise<string> {
        return this.fail('startSiteStatsRollup')
    }

    async setGameState(_state: GameState): Promise<void> {
        return this.fail('setGameState')
    }

    getEventSource(_path: string): EventSource {
        return this.fail('getEventSource')
    }
}
