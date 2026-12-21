import { TabletopApi, type AppContext, VisibilityService } from '@tabletop/frontend-components'
import {
    PUBLIC_API_HOST,
    PUBLIC_SSE_HOST,
    PUBLIC_ENABLE_ABLY_REALTIME,
    PUBLIC_GAME_UI_BASE_URL,
    PUBLIC_REALTIME_RELAY_HOST
} from '$env/static/public'
import { AuthorizationService } from '$lib/services/authorizationService.svelte'
import { NotificationService } from '$lib/services/notificationService.svelte'
import { GameService } from '$lib/services/gameService.svelte'
import { FollowedGames } from '$lib/services/followedGames.svelte'
import { UnreadChats } from '$lib/services/unreadChats.svelte'
import TimeDifferenceNote from '$lib/components/TimeDifferenceNote.svelte'
import { LibraryService } from '$lib/services/libraryService.svelte'
import { ManifestService } from '$lib/services/manifestService'
import { CatalogService } from '$lib/services/catalogService.svelte'
import { FRONTEND_VERSION } from '$lib/version'
import { AblyConnection } from '$lib/network/ablyConnection.svelte'
import { ChatService } from '$lib/services/chatService.svelte'
import { SseConnection } from '$lib/network/sseConnection.svelte.js'
import { RelayConnection } from '$lib/network/relayConnection'
import { closedWhileHidden, type RealtimeConnection } from '$lib/network/realtimeConnection'
import { UserPreferencesEditor } from '$lib/services/userPreferencesEditor.svelte'
import { toast } from 'svelte-sonner'
import { m } from '$lib/paraglide/messages'
import { carryDeviceLocaleToAccount } from '$lib/i18n/locale'
const api = new TabletopApi(
    PUBLIC_API_HOST,
    PUBLIC_SSE_HOST,
    FRONTEND_VERSION,
    () => authorizationService.endExpiredSession(),
    (): boolean => authorizationService.getSessionUser() !== undefined
)
console.log('Initialized API with frontend version:', FRONTEND_VERSION)
const manifestService = new ManifestService(api)
api.setGameVersionProvider(manifestService)
const catalogService = new CatalogService(api)
const libraryService = new LibraryService(manifestService, PUBLIC_GAME_UI_BASE_URL)
const authorizationService = new AuthorizationService(
    api,
    () => {
        void catalogService.whenReady()
    },
    () => {
        gameService.clear()
        followedGames.clear()
        unreadChats.clear()
    },
    (user) =>
        carryDeviceLocaleToAccount(
            user,
            (locale) => void userPreferencesEditor.updateNow({ locale })
        )
)

const visibilityService = new VisibilityService()
let realtimeConnection: RealtimeConnection

if (PUBLIC_REALTIME_RELAY_HOST) {
    realtimeConnection = new RelayConnection(api, PUBLIC_REALTIME_RELAY_HOST)
} else if (PUBLIC_ENABLE_ABLY_REALTIME) {
    realtimeConnection = closedWhileHidden(new AblyConnection(api))
} else {
    realtimeConnection = closedWhileHidden(new SseConnection({ api }))
}
const notificationService = new NotificationService(
    realtimeConnection,
    visibilityService,
    authorizationService,
    api,
    !!PUBLIC_REALTIME_RELAY_HOST
)
const unreadChats = new UnreadChats(authorizationService, notificationService, api)
const chatService = new ChatService(
    authorizationService,
    notificationService,
    api,
    (gameId, readAt) => unreadChats.markReadLocally(gameId, readAt),
    (gameId) => unreadChats.hasUnread(gameId)
)
const gameService = new GameService(libraryService, authorizationService, notificationService, api)
const followedGames = new FollowedGames(authorizationService, notificationService, api)
const userPreferencesEditor = new UserPreferencesEditor(
    () => authorizationService.getSessionUser(),
    api,
    (user) => authorizationService.setSessionUser(user),
    () => toast.error(m.preferences_save_failed())
)

const appContext: AppContext & {
    catalogService: CatalogService
    manifestService: ManifestService
    libraryService: LibraryService
    authorizationService: AuthorizationService
    notificationService: NotificationService
    gameService: GameService
    followedGames: FollowedGames
    unreadChats: UnreadChats
    userPreferencesEditor: UserPreferencesEditor
} = {
    catalogService,
    manifestService,
    libraryService,
    authorizationService,
    notificationService,
    gameService,
    followedGames,
    unreadChats,
    chatService: chatService,
    visibilityService,
    userPreferencesEditor,
    gamePaceNote: TimeDifferenceNote,
    api
}

export function getAppContext(): typeof appContext {
    return appContext
}
