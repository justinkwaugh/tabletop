import type { Game, GameAction } from '@tabletop/common'
import {
    noteGameInfo,
    noteGameRuntime,
    type HydratedNoteGameState,
    type NoteGameState
} from '@tabletop/common/test-fixtures/note-game'
import { GameSession } from '../gameSession.svelte.js'
import { BridgedContext } from '../../services/bridges/bridgedContext.svelte.js'
import { HarnessAuthorizationService } from '../../harness/harnessAuthorizationService.svelte.js'
import { HarnessLibraryService } from '../../harness/harnessLibraryService.js'
import { HarnessGameService } from '../../harness/harnessGameService.svelte.js'
import { HarnessChatService } from '../../harness/harnessChatService.svelte.js'
import { DummyNotificationService } from '../../harness/dummyNotificationService.js'
import { DummyRemoteApiService } from '../../harness/dummyRemoteApiService.js'
import { DefaultColorizer } from '../../definition/gameColorizer.js'
import type { GameUIRuntime } from '../../definition/gameUiDefinition.js'
import type { RemoteApiService } from '../../services/remoteApiService.js'
import type { HostReplayLoad } from '../../network/tabletopApi.svelte.js'

const noteUiRuntime = {
    ...noteGameRuntime,
    sessionClass: GameSession,
    colorizer: new DefaultColorizer(),
    gameUI: {
        load: async () => {
            throw Error('Session test does not render a table')
        },
        mount: () => {
            throw Error('Session test does not render a table')
        }
    }
} satisfies GameUIRuntime<NoteGameState, HydratedNoteGameState>

export function openNoteSession({
    game,
    state,
    actions,
    historyComplete = true,
    api = new DummyRemoteApiService(),
    authorization = new HarnessAuthorizationService(),
    sessionClass = GameSession,
    hostReplay
}: {
    game: Game
    state: NoteGameState
    actions: GameAction[]
    historyComplete?: boolean
    api?: RemoteApiService
    authorization?: HarnessAuthorizationService
    sessionClass?: typeof GameSession<NoteGameState, HydratedNoteGameState>
    hostReplay?: HostReplayLoad
}): {
    session: GameSession<NoteGameState, HydratedNoteGameState>
    notifications: DummyNotificationService
    dispose(): void
} {
    const library = new HarnessLibraryService({
        info: { ...noteGameInfo, thumbnailUrl: '' },
        runtime: async () => noteUiRuntime
    })
    const gameService = new HarnessGameService(library, authorization)
    const chatService = new HarnessChatService()
    const bridge = new BridgedContext({
        authorizationService: authorization,
        gameService,
        chatService,
        gameId: game.id
    })
    const notifications = new DummyNotificationService()
    const session = new sessionClass({
        gameService,
        chatService,
        notificationService: notifications,
        api,
        bridgedContext: bridge,
        runtime: noteUiRuntime,
        game: structuredClone(game),
        state: structuredClone(state),
        actions: structuredClone(actions),
        historyComplete,
        ...(hostReplay ? { hostReplay } : {})
    })
    return {
        session,
        notifications,
        dispose() {
            session.dispose()
            bridge.dispose()
        }
    }
}
