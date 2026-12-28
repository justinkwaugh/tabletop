import { tick } from 'svelte'
import * as Value from 'typebox/value'
import {
    ActionSource,
    GameStorage,
    GameSyncStatus,
    GameNotificationAction,
    NotificationCategory,
    Role,
    UserStatus,
    Visibility,
    assert,
    assertExists,
    createAction,
    type GameAction,
    type Game,
    type GameState,
    type HydratedGameState
} from '@tabletop/common'
import {
    PrivateHandHost,
    playPrivateHand,
    runtime,
    refillRuntime,
    turnEndRuntime,
    info,
    PlaySchema,
    DrawSchema,
    p1,
    p2,
    spectator,
    CanonicalValidator,
    SharedValidator,
    HydratedPrivateHandState,
    type SharedState
} from '@tabletop/common/test-fixtures/private-hand'
import { GameSession } from '../gameSession.svelte.js'
import type { LocalSelection } from '../localSelections.js'
import type { PresentedTransition } from '../transitionPresenter.js'
import { BridgedContext } from '../../services/bridges/bridgedContext.svelte.js'
import { HarnessAuthorizationService } from '../../harness/harnessAuthorizationService.svelte.js'
import { HarnessLibraryService } from '../../harness/harnessLibraryService.js'
import { HarnessGameService } from '../../harness/harnessGameService.svelte.js'
import { HarnessChatService } from '../../harness/harnessChatService.svelte.js'
import { DummyNotificationService } from '../../harness/dummyNotificationService.js'
import { DummyRemoteApiService } from '../../harness/dummyRemoteApiService.js'
import { DefaultColorizer } from '../../definition/gameColorizer.js'
import type { GameUIRuntime } from '../../definition/gameUiDefinition.js'
import { NotificationChannel, NotificationEventType } from '../../services/notificationService.js'

export class PrivateHandSession extends GameSession<SharedState, HydratedPrivateHandState> {
    animationHold?: Promise<void>
    keepsSelectionsOnOtherActions = false
    registerLocalSelection(selection: LocalSelection) {
        this.localSelections.register(selection)
    }
    protected override keepsLocalSelections(transition: PresentedTransition): boolean {
        return this.keepsSelectionsOnOtherActions && transition.kind === 'other-action'
    }
    override async onGameStateChange() {
        await this.animationHold
    }
    play(cardId: string) {
        return this.applyAction(this.createPlayerAction(PlaySchema, { cardId }))
    }
    draw() {
        return this.applyAction(this.createPlayerAction(DrawSchema, { revealsInfo: true }))
    }
}

export const uiRuntime = {
    ...runtime,
    sessionClass: PrivateHandSession,
    colorizer: new DefaultColorizer(),
    gameUI: {
        load: async () => {
            throw Error('Session test does not render a table')
        },
        mount: () => {
            throw Error('Session test does not render a table')
        }
    }
} satisfies GameUIRuntime<SharedState, HydratedPrivateHandState>

class Authorization extends HarnessAuthorizationService {
    constructor(private readonly perspective: Visibility.Perspective) {
        super()
    }
    getSessionUser() {
        return {
            id: this.perspective.kind === 'player' ? this.perspective.playerId : 'spectator',
            roles: [Role.User],
            status: UserStatus.Active,
            externalIds: []
        }
    }
}

class Remote extends DummyRemoteApiService {
    submissions = 0
    undos = 0
    pendingAcceptance?: Promise<void>
    onSubmit?: () => void
    pendingUndo?: Promise<void>
    pendingHistory?: Promise<void>
    pendingSync?: Promise<void>
    syncChecks = 0
    failSync = false
    failHistory = false

    constructor(
        private readonly host: PrivateHandHost,
        private readonly perspective: Visibility.Perspective
    ) {
        super()
    }
    async getGame(_id: string, options?: { hostView?: boolean }) {
        const history = this.host.history(options?.hostView ? undefined : this.perspective)
        if (this.failHistory) throw Error('History unavailable')
        await this.pendingHistory
        return {
            game: { ...structuredClone(this.host.game), state: history.currentState },
            actions: [...history.actions]
        }
    }
    async checkSync(_id?: string, checksum?: number) {
        this.syncChecks++
        await this.pendingSync
        if (this.failSync) throw Error('Sync unavailable')
        return {
            status:
                checksum === undefined || checksum === this.host.state.actionChecksum
                    ? GameSyncStatus.InSync
                    : GameSyncStatus.OutOfSync,
            checksum: this.host.state.actionChecksum,
            actions: []
        }
    }
    async applyAction(_game: Game, action: GameAction) {
        this.submissions += 1
        this.onSubmit?.()
        await this.pendingAcceptance
        assert(
            this.perspective.kind === 'player' && action.playerId === this.perspective.playerId,
            'Wrong acting player'
        )
        const result = this.host.apply(action)
        assertExists(runtime.visibility, 'Expected private-hand visibility')
        const projected = Visibility.projectActionCascade(result.actionCascade, {
            visibility: runtime.visibility,
            perspective: this.perspective,
            replay: { game: this.host.game, runtime: this.host.engine.runtime }
        })
        return {
            game: structuredClone(this.host.game),
            actions: [...projected.actions],
            perspective: this.perspective
        }
    }
    async undoAction(_game: Game, actionId: string) {
        this.undos += 1
        await this.pendingUndo
        this.host.undo(actionId)
        const history = this.host.history(this.perspective)
        const actionReplay = { startIndex: 0, actions: [...history.actions] }
        return {
            game: structuredClone(this.host.game),
            actionReplay,
            canonicalReplay: {
                ...actionReplay,
                userActions: history.actions.filter((a) => a.source === ActionSource.User)
            },
            checksum: this.host.state.actionChecksum,
            perspective: this.perspective
        }
    }
}

function client(
    host: PrivateHandHost,
    perspective: Visibility.Perspective = p1,
    transformActions?: (actions: readonly GameAction[]) => void,
    options: {
        historyComplete?: boolean
        pendingHistory?: Promise<void>
        pendingSync?: Promise<void>
        failHistory?: boolean
        modernNotifications?: boolean
    } = {}
) {
    host.game.storage = GameStorage.Remote
    const authorization = new Authorization(perspective)
    const library = new HarnessLibraryService({
        info: { ...info, thumbnailUrl: '' },
        runtime: async () => ({ ...uiRuntime, ...host.engine.runtime, sessionClass: GameSession })
    })
    const gameService = new HarnessGameService(library, authorization)
    const chatService = new HarnessChatService()
    class Notifications extends DummyNotificationService {
        readonly synchronizesOnSubscribe = options.modernNotifications ?? false
        isUserChannelReady() {
            return false
        }
    }
    const notifications = new Notifications()
    const api = new Remote(host, perspective)
    api.pendingHistory = options.pendingHistory
    api.pendingSync = options.pendingSync
    api.failHistory = options.failHistory ?? false
    const bridge = new BridgedContext({
        authorizationService: authorization,
        gameService,
        chatService,
        gameId: host.game.id
    })
    const history = host.history(perspective)
    transformActions?.(history.actions)
    const session = new PrivateHandSession({
        gameService,
        chatService,
        notificationService: notifications,
        api,
        bridgedContext: bridge,
        runtime: { ...uiRuntime, ...host.engine.runtime },
        game: structuredClone(host.game),
        state: history.currentState,
        actions: options.historyComplete === false ? [] : [...history.actions],
        historyComplete: options.historyComplete
    })
    session.listenToGame()
    return {
        session,
        api,
        notifications,
        authorization,
        chatService,
        async notify(result: ReturnType<PrivateHandHost['apply']>) {
            assertExists(runtime.visibility, 'Expected private-hand visibility')
            const projected = Visibility.projectActionCascade(result.actionCascade, {
                visibility: runtime.visibility,
                perspective,
                replay: { game: host.game, runtime: host.engine.runtime }
            })
            await notifications.emit({
                eventType: NotificationEventType.Data,
                channel: NotificationChannel.User,
                notification: {
                    id: 'delivery',
                    type: NotificationCategory.Game,
                    action: GameNotificationAction.AddProjectedActions,
                    data: {
                        game: structuredClone(host.game),
                        actions: [...projected.actions],
                        perspective
                    }
                }
            })
        },
        dispose() {
            session.dispose()
            bridge.dispose()
        }
    }
}

export async function settle<T extends GameState, U extends HydratedGameState<T> & T>(
    session: GameSession<T, U>
) {
    await tick()
    await session.waitForVisibleTransitionSettled()
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
    await tick()
}

export async function runPrivateHandPlayAndUndo() {
    const host = new PrivateHandHost()
    const c = client(host)
    try {
        await settle(c.session)
        assert(c.session.validActionTypes.includes('play'), 'Owner cannot discover play')
        assert(Value.Equal(c.session.gameState.choices('p1'), ['r1']), 'Owner choices differ')
        assert(c.session.gameState.getPlayerState('p2').hand === undefined, 'Other hand leaked')
        let accept: (() => void) | undefined
        c.api.pendingAcceptance = new Promise<void>((resolve) => {
            accept = resolve
        })
        const received = new Promise<void>((resolve) => {
            c.api.onSubmit = resolve
        })
        const pending = c.session.play('r1')
        await received
        assert(host.state.players[0].hand.cards.length === 2, 'Host accepted too early')
        assert(c.session.actions.length === 1, 'Owner play was not optimistic')
        await settle(c.session)
        const optimisticState = c.session.gameState
        assertExists(accept, 'Expected acceptance control')
        accept()
        await pending
        await settle(c.session)
        assert(
            c.session.gameState === optimisticState,
            'Matching patches replaced the optimistic state'
        )
        assert(
            c.session.actions.every((action) => action.forwardPatch !== undefined),
            'Authoritative patches were not retained'
        )
        assert(
            Value.Equal(c.session.gameState.dehydrate(), host.history(p1).currentState),
            'Accepted state differs'
        )
        await c.session.history.goToBeginning()
        await settle(c.session)
        assert(
            c.session.gameState.getPlayerState('p1').knownHand().cards.length === 2,
            'History lost owner hand'
        )
        await c.session.history.goToEnd()
        await settle(c.session)
        const undoAcceptance = Promise.withResolvers<void>()
        c.api.pendingUndo = undoAcceptance.promise
        const undo = c.session.undo()
        await settle(c.session)
        assert(Number(c.session.actions.length) === 0, 'Undo was not optimistic')
        assert(
            c.session.gameState.getPlayerState('p1').knownHand().cards.length === 2,
            'Undo did not restore the visible hand before acceptance'
        )
        assert(host.actions.length === 1, 'Host accepted Undo too early')
        undoAcceptance.resolve()
        await undo
        await settle(c.session)
        assert(c.api.undos === 1, 'Undo did not reach host')
        assert(
            Value.Equal(c.session.gameState.dehydrate(), host.history(p1).currentState),
            'Undo differs'
        )
        return { optimistic: true, history: true, undo: true }
    } finally {
        c.dispose()
    }
}

export async function runPrivateHandDelivery() {
    const host = new PrivateHandHost()
    const owner = client(host, p1),
        opponent = client(host, p2),
        observer = client(host, spectator)
    try {
        await settle(owner.session)
        const result = host.apply({
            id: 'draw-card',
            gameId: host.game.id,
            source: ActionSource.User,
            playerId: 'p1',
            type: 'draw',
            revealsInfo: true
        })
        await Promise.all([owner.notify(result), opponent.notify(result), observer.notify(result)])
        for (const c of [owner, opponent, observer]) await settle(c.session)
        assert(
            owner.session.gameState.getPlayerState('p1').knownHand().cards.length === 3,
            'Owner did not receive drawn card'
        )
        assert(
            opponent.session.gameState.getPlayerState('p1').hand === undefined,
            'Drawn card leaked to opponent'
        )
        assert(
            observer.session.gameState.players.every((p) => p.hand === undefined),
            'Spectator received a hand'
        )
        assert(observer.session.validActionTypes.length === 0, 'Spectator can act')
        for (const c of [owner, opponent, observer]) {
            assert(c.session.gameState.drawPile.items.length === 0, 'Deck order leaked')
            assert(c.session.gameState.secretBonus === undefined, 'Secret scalar leaked')
            assert(
                c.session.gameState.actionChecksum === host.state.actionChecksum,
                'Delivery checksum differs'
            )
        }
        return { owner: true, opponent: true, spectator: true }
    } finally {
        owner.dispose()
        opponent.dispose()
        observer.dispose()
    }
}

function pendingSelection() {
    const record = { pending: true, undone: 0, cleared: 0 }
    const selection: LocalSelection = {
        hasManual: () => record.pending,
        undo: () => {
            if (!record.pending) return false
            record.pending = false
            record.undone++
            return true
        },
        clear: () => {
            record.pending = false
            record.cleared++
        }
    }
    return { record, selection }
}

function drawFor(host: PrivateHandHost, id: string) {
    return host.apply({
        id,
        gameId: host.game.id,
        source: ActionSource.User,
        playerId: 'p1',
        type: 'draw',
        revealsInfo: true
    })
}

export async function runLocalSelectionLifetime() {
    const host = new PrivateHandHost()
    const owner = client(host, p1),
        opponent = client(host, p2)
    try {
        await settle(owner.session)
        await settle(opponent.session)

        const undone = pendingSelection()
        opponent.session.registerLocalSelection(undone.selection)
        assert(opponent.session.hasLocalSelection, 'A pending selection is not reported')
        await opponent.session.undo()
        assert(undone.record.undone === 1, 'Undo did not pop the local selection')
        assert(opponent.api.undos === 0, 'Undo reached committed history past a selection')
        assert(!opponent.session.hasLocalSelection, 'A popped selection is still reported')

        const cleared = pendingSelection()
        opponent.session.registerLocalSelection(cleared.selection)
        const first = drawFor(host, 'draw-cleared')
        await Promise.all([owner.notify(first), opponent.notify(first)])
        await settle(opponent.session)
        assert(cleared.record.cleared > 0, "Another player's action left the selection standing")

        return { undo: true, cleared: true }
    } finally {
        owner.dispose()
        opponent.dispose()
    }
}

export async function runLocalSelectionKeptByTitle() {
    const host = new PrivateHandHost()
    const owner = client(host, p1),
        opponent = client(host, p2)
    try {
        await settle(opponent.session)
        opponent.session.keepsSelectionsOnOtherActions = true
        const kept = pendingSelection()
        opponent.session.registerLocalSelection(kept.selection)
        const draw = drawFor(host, 'draw-kept')
        await Promise.all([owner.notify(draw), opponent.notify(draw)])
        await settle(opponent.session)
        assert(kept.record.pending, 'A title that keeps selections lost one to another action')
        return { kept: true }
    } finally {
        owner.dispose()
        opponent.dispose()
    }
}

export async function runLocalSelectionOwnAction() {
    const c = client(new PrivateHandHost())
    try {
        await settle(c.session)
        c.session.keepsSelectionsOnOtherActions = true
        const own = pendingSelection()
        c.session.registerLocalSelection(own.selection)
        await c.session.play('r1')
        await settle(c.session)
        assert(own.record.cleared > 0, "The player's own action left the selection standing")
        return { ownAction: true }
    } finally {
        c.dispose()
    }
}

export async function runSpectatorChatReadPosition() {
    const host = new PrivateHandHost()
    const owner = client(host, p1),
        observer = client(host, spectator)
    try {
        for (const c of [owner, observer]) {
            c.chatService.setGame(host.game)
            await settle(c.session)
        }
        assert(
            observer.session.currentGameChat?.messages.length === 4,
            'Spectator chat fixture has no messages'
        )
        assert(!observer.session.isChatParticipant, 'Spectator counts as chat participant')
        assert(!observer.chatService.hasUnreadMessages, 'Spectator chat service tracks unread')
        assert(!observer.session.hasUnreadMessages, 'Spectator sees unread indicator')
        await observer.session.markChatRead()
        await observer.session.advanceChatReadPosition(new Date())
        await settle(observer.session)
        assert(!observer.session.hasUnreadMessages, 'Spectator read position changed state')

        assert(owner.session.isChatParticipant, 'Player is not a chat participant')
        assert(owner.session.hasUnreadMessages, 'Player misses unread indicator')
        await owner.session.markChatRead()
        await settle(owner.session)
        assert(!owner.session.hasUnreadMessages, 'Player read position did not advance')
        return { spectator: true, player: true }
    } finally {
        owner.dispose()
        observer.dispose()
    }
}

export async function runPrivateHandDrawAndReload() {
    const host = new PrivateHandHost()
    const c = client(host)
    try {
        await settle(c.session)
        await c.session.draw()
        await settle(c.session)
        assert(c.api.submissions === 1, 'Draw did not reach host')
        assert(
            Value.Equal(c.session.gameState.dehydrate(), host.history(p1).currentState),
            'Draw differs'
        )
        assert(c.session.undoableAction === undefined, 'Revealing draw permits Undo')
        const refreshed = client(host)
        try {
            await settle(refreshed.session)
            assert(
                Value.Equal(
                    refreshed.session.gameState.dehydrate(),
                    c.session.gameState.dehydrate()
                ),
                'Reload differs'
            )
        } finally {
            refreshed.dispose()
        }
        return { authoritative: true, reload: true }
    } finally {
        c.dispose()
    }
}

export async function runPrivateHandExploration() {
    const host = new PrivateHandHost()
    const openingPlay = {
        id: 'play-one',
        gameId: host.game.id,
        source: ActionSource.User,
        playerId: 'p1',
        type: 'play',
        cardId: 'r1'
    }
    host.apply(openingPlay)
    const c = client(host, p2)
    try {
        await settle(c.session)
        await c.session.startExploring()
        await settle(c.session)
        const exploration = c.session.explorations.getCurrentExploration()
        assertExists(exploration, 'Expected hypothetical context')
        assert(CanonicalValidator.Check(exploration.state), 'Population is incomplete')
        assert(
            Value.Equal(exploration.state.players[1].hand, host.state.players[1].hand),
            'Known hand changed'
        )
        assert(
            exploration.state.explorationState?.checkpoint?.undoLimit === 1,
            'Patched history permits Undo'
        )
        assert(c.session.undoableAction === undefined, 'Inherited Undo crosses projection')
        await c.session.play('r2')
        await settle(c.session)
        assert(c.api.submissions === 0, 'Exploration changed hosted game')
        assert(
            CanonicalValidator.Check(c.session.gameState.dehydrate()),
            'Exploration action lost complete state'
        )
        assert(host.actions.length === 1, 'Exploration changed host history')
        const sampledState = exploration.state
        const comparableSample = { ...sampledState, explorationState: undefined }
        for (let pass = 0; pass < 3; pass++) {
            await c.session.history.goToBeginning()
            await settle(c.session)
            assert(
                c.session.history.visibleContext.state.players[0].hand === undefined,
                'History exposed a hypothetical hand'
            )
            await c.session.history.goToActionIndex(host.actions.length - 1)
            await settle(c.session)
            assert(
                c.session.history.visibleContext.state.drawPile.items.length === 0,
                'Source History exposed the hypothetical deck'
            )
            await c.session.history.goToActionIndex(sampledState.actionCount - 1)
            await settle(c.session)
            assert(
                Value.Equal(
                    { ...c.session.history.visibleContext.state, explorationState: undefined },
                    comparableSample
                ),
                'History changed the sampled future'
            )
        }
        c.session.history.goToEnd()
        await settle(c.session)
        await c.session.explorations.saveExploration('Private-hand sample')
        const id = exploration.game.id
        c.session.explorations.endExploring()
        await settle(c.session)
        await c.session.startExploring()
        await settle(c.session)
        await c.session.explorations.switchExploration(id)
        await settle(c.session)
        assert(c.session.isExploring, 'Saved Exploration is not active')
        const loaded = c.session.explorations.getCurrentExploration()
        assertExists(loaded, 'Saved Exploration did not load')
        assert(Value.Equal(loaded.state, sampledState), 'Saved Exploration changed its sample')
        await c.session.history.goToBeginning()
        await settle(c.session)
        await c.session.history.goToActionIndex(loaded.state.actionCount - 1)
        await settle(c.session)
        assert(
            Value.Equal(
                { ...c.session.history.visibleContext.state, explorationState: undefined },
                comparableSample
            ),
            'Reloaded History changed the sampled future'
        )
        return {
            complete: true,
            knownHand: true,
            hypotheticalPlay: true,
            savedSample: true,
            historyRoundTrip: true
        }
    } finally {
        c.dispose()
    }
}

export async function runExplorationUndoPastSystemAction() {
    const host = new PrivateHandHost(turnEndRuntime)
    playPrivateHand(host, 'turn', 2)
    const ownPlay = host.actions[2]
    const c = client(host, p2)
    try {
        await settle(c.session)
        await c.session.startExploring()
        await settle(c.session)
        const explored = () => {
            const context = c.session.explorations.getCurrentExploration()
            assertExists(context, 'Expected hypothetical context')
            return context.state
        }
        const cascaded = host.actions[3].source === ActionSource.System
        const limitedToOwnPlay = explored().explorationState?.checkpoint?.undoLimit === 2
        const undoOffered = c.session.undoableAction?.id === ownPlay.id
        await c.session.undo()
        await settle(c.session)
        return {
            cascaded,
            limitedToOwnPlay,
            undoOffered,
            undone: explored().actionCount === 2,
            complete: CanonicalValidator.Check(explored()),
            stopsAtOpponentPlay: c.session.undoableAction === undefined,
            hostedGameUntouched: c.api.submissions === 0 && host.actions.length === 4
        }
    } finally {
        c.dispose()
    }
}

export async function runPrivateHandHostView() {
    const host = new PrivateHandHost()
    const c = client(host)
    try {
        await settle(c.session)
        await c.session.setPrivilegedGameViewEnabled(true)
        await settle(c.session)
        assert(c.session.isViewingHost, 'Host View is unavailable')
        assert(CanonicalValidator.Check(c.session.gameState.dehydrate()), 'Host View lost secrets')
        await c.session.startExploring()
        await settle(c.session)
        assert(
            CanonicalValidator.Check(c.session.gameState.dehydrate()),
            'Host Exploration lost secrets'
        )
        assert(
            SharedValidator.Check(c.session.gameState.dehydrate()),
            'Shared validator rejects host state'
        )
        return { hostView: true, hostExploration: true }
    } finally {
        c.dispose()
    }
}

export async function runPrivateHandProtectedFallback() {
    const host = new PrivateHandHost(refillRuntime)
    const c = client(host)
    try {
        await settle(c.session)
        let accept: (() => void) | undefined
        c.api.pendingAcceptance = new Promise<void>((resolve) => {
            accept = resolve
        })
        const received = new Promise<void>((resolve) => {
            c.api.onSubmit = resolve
        })
        const pending = c.session.play('r1')
        await received
        assert(c.session.actions.length === 0, 'Protected refill was committed optimistically')
        assert(host.actions.length === 0, 'Host accepted too early')
        assertExists(accept, 'Expected acceptance control')
        accept()
        await pending
        await settle(c.session)
        assert(
            Value.Equal(c.session.gameState.dehydrate(), host.history(p1).currentState),
            'Authoritative fallback differs'
        )
        assert(
            c.session.gameState.getPlayerState('p1').knownHand().cards.length === 2,
            'Host did not refill the hand'
        )
        assert(c.session.undoableAction === undefined, 'Refill reveal permits Undo')
        return { fallback: true, ownerReceivesCard: true, undoBlocked: true }
    } finally {
        c.dispose()
    }
}

class SimultaneousHost extends PrivateHandHost {
    constructor() {
        super({
            ...runtime,
            stateHandlers: {
                playing: {
                    ...runtime.stateHandlers.playing,
                    onAction(action, context) {
                        action.simultaneousGroupId = 'round'
                        context.gameState.activePlayerIds = ['p1', 'p2']
                        context.gameState.turnManager.turnCounts.p1 = context.gameState.table.length
                        return 'playing'
                    }
                }
            }
        })
        this.state.activePlayerIds = ['p1', 'p2']
    }

    play(id: string, playerId: string, cardId: string) {
        return this.apply(
            createAction(PlaySchema, {
                id,
                playerId,
                cardId,
                gameId: this.game.id,
                source: ActionSource.User,
                type: 'play'
            })
        )
    }

    override history(perspective?: Visibility.Perspective) {
        return super.history(this.game.protectedInformation === true ? perspective : undefined)
    }

    override undo(actionId: string) {
        const index = this.actions.findIndex((action) => action.id === actionId)
        const target = this.actions[index]
        assertExists(target, 'Unknown Undo target')
        const retained = this.actions
            .slice(index + 1)
            .filter(
                (action) =>
                    action.playerId !== target.playerId &&
                    action.simultaneousGroupId === target.simultaneousGroupId
            )
        super.undo(actionId)
        for (const original of retained) {
            const action = structuredClone(original)
            delete action.index
            delete action.undoPatch
            this.apply(action)
        }
    }
}

export async function runOptimisticUndoScenario(
    mode:
        | 'simultaneous'
        | 'fallback'
        | 'rejection'
        | 'host'
        | 'acting-player'
        | 'perspective-change'
        | 'notification'
        | 'legacy'
        | 'animation'
) {
    const host = new SimultaneousHost()
    if (mode === 'legacy') {
        delete host.game.protectedInformation
        host.state.systemVersion = 2
    }
    if (mode === 'host') {
        host.apply(
            createAction(DrawSchema, {
                id: 'first',
                gameId: host.game.id,
                source: ActionSource.User,
                playerId: 'p1',
                type: 'draw',
                revealsInfo: true
            })
        )
    } else {
        host.play('first', 'p1', 'r1')
    }
    if (
        mode === 'simultaneous' ||
        mode === 'fallback' ||
        mode === 'legacy' ||
        mode === 'animation'
    ) {
        host.play('second', 'p2', 'r2')
        host.play('third', 'p2', 'b2')
    }
    const c = client(
        host,
        p1,
        mode === 'fallback'
            ? (actions) => {
                  const action = actions[1]
                  assertExists(action, 'Expected retained Action')
                  action.forwardPatch = [{ op: 'remove', path: '/missing/field' }]
              }
            : undefined
    )
    try {
        await settle(c.session)
        if (mode === 'host') {
            c.authorization.adminCapabilitiesEnabled = true
            await settle(c.session)
        }
        if (mode === 'host' || mode === 'acting-player' || mode === 'perspective-change') {
            await c.session.setPrivilegedGameViewEnabled(true)
            if (mode === 'acting-player') c.session.setViewAsActingPlayer(true)
            await settle(c.session)
        }
        const animatedActions: GameAction[] = []
        const animation = Promise.withResolvers<void>()
        const animationStarted = Promise.withResolvers<void>()
        c.session.addGameStateChangeListener(async ({ action, from, to }) => {
            if (action !== undefined) animatedActions.push(action)
            if (mode === 'animation' && from?.actionCount === 3 && to.actionCount === 2) {
                animationStarted.resolve()
                await animation.promise
            }
        })
        const before = c.session.gameState.dehydrate()
        const acceptance = Promise.withResolvers<void>()
        c.api.pendingUndo = acceptance.promise
        const pending = c.session.undo()
        if (mode === 'animation') {
            await animationStarted.promise
            acceptance.resolve()
            await new Promise<void>((resolve) => setTimeout(resolve, 0))
            animation.resolve()
        }
        await settle(c.session)
        assert(c.api.undos === 1, 'Undo did not reach host')
        if (mode !== 'animation') {
            assert(c.session.processingActions, 'Pending Undo permits another submission')
        }
        if (mode === 'fallback') {
            assert(
                Value.Equal(c.session.gameState.dehydrate(), before),
                'Failed local replay published a partial Undo'
            )
        } else {
            assert(
                !c.session.actions.some((action) => action.id === 'first'),
                'Undo was not optimistic'
            )
            assert(
                c.session.gameState.getPlayerState('p1').knownHand().cards.length === 2,
                'Visible hand was not restored optimistically'
            )
        }
        if (mode === 'host') {
            assert(
                CanonicalValidator.Check(c.session.gameState.dehydrate()),
                'Optimistic Host Undo lost canonical state'
            )
        }
        if (mode === 'acting-player') {
            assert(
                c.session.gameState.getPlayerState('p2').hand === undefined,
                'Optimistic acting-player Undo exposed secrets'
            )
        }
        if (mode === 'notification') {
            await c.notify(host.play('concurrent', 'p2', 'r2'))
            assert(
                !c.session.actions.some((action) => action.id === 'concurrent'),
                'Notification was applied during speculative Undo'
            )
        }
        const speculative = c.session.gameState.dehydrate()
        if (mode === 'rejection') {
            acceptance.reject(new Error('Undo rejected'))
        } else {
            if (mode === 'perspective-change') {
                await c.session.setPrivilegedGameViewEnabled(false)
            }
            acceptance.resolve()
        }
        await pending
        await settle(c.session)
        const expected = host.history(mode === 'host' ? undefined : p1).currentState
        assert(
            Value.Equal(c.session.gameState.dehydrate(), expected),
            'Authoritative Undo did not replace the speculative state'
        )
        assert(!c.session.processingActions, 'Undo left submissions blocked')
        assert(animatedActions.length === 0, 'Undo correction used action replay animations')
        if (mode === 'simultaneous' || mode === 'legacy') {
            assert(
                Value.Equal(
                    c.session.actions.map((action) => action.id),
                    ['second', 'third']
                ),
                'Retained Actions were reordered'
            )
            assert(
                speculative.actionChecksum === expected.actionChecksum,
                'Scenario does not exercise equal-checksum reconciliation'
            )
            if (mode === 'simultaneous') {
                assert(
                    !Value.Equal(speculative, expected),
                    'Scenario did not need state correction'
                )
            }
            await c.session.history.goToBeginning()
            await settle(c.session)
            assert(c.session.gameState.table.length === 1, 'Undo reconciliation broke history')
            await c.session.history.goToEnd()
            await settle(c.session)
            assert(Value.Equal(c.session.gameState.dehydrate(), expected), 'History changed state')
        }
        return { optimistic: true, reconciled: true }
    } finally {
        c.dispose()
    }
}

export async function runRedoInSimultaneousPlay() {
    const host = new SimultaneousHost()
    const c = client(host, p1)
    try {
        await settle(c.session)
        await c.session.play('r1')
        await settle(c.session)
        await c.session.undo()
        await settle(c.session)
        assert(host.actions.length === 0, 'Undo did not reach the host')
        assert(c.session.redoableAction?.type === 'play', 'Undo left nothing to redo')

        await c.notify(host.play('second', 'p2', 'r2'))
        await settle(c.session)
        assert(
            c.session.redoableAction !== undefined,
            'An Action in the same simultaneous group ended Redo'
        )

        await c.session.redo()
        await settle(c.session)
        const [first, redone, ...others] = host.history().actions
        assert(
            first?.id === 'second' &&
                redone?.playerId === 'p1' &&
                redone.type === 'play' &&
                others.length === 0,
            'Redo did not record the Action after the other Player’s'
        )
        assert(
            Value.Equal(c.session.gameState.dehydrate(), host.history(p1).currentState),
            'Redo differs from the host'
        )
        assert(c.session.redoableAction === undefined, 'Redo was offered twice')
        return { undone: true, keptAcrossGroup: true, redone: true }
    } finally {
        c.dispose()
    }
}

export async function runRedoKeptBesideExploration() {
    const host = new PrivateHandHost()
    const c = client(host, p1)
    const redoable = () => c.session.redoableAction?.type
    const submissions = () => c.api.submissions
    try {
        await settle(c.session)
        await c.session.play('r1')
        await settle(c.session)
        await c.session.undo()
        await settle(c.session)

        await c.session.startExploring()
        await settle(c.session)
        assert(redoable() === undefined, 'The live game’s Redo is offered exploring')
        await c.session.play('r1')
        await settle(c.session)
        await c.session.undo()
        await settle(c.session)
        assert(redoable() === 'play', 'Exploration Undo left nothing to redo')
        await c.session.redo()
        await settle(c.session)
        assert(submissions() === 1, 'An Exploration Redo reached the host')

        await c.session.explorations.endExploring()
        await settle(c.session)
        assert(redoable() === 'play', 'Exploring ended the live game’s Redo')
        await c.session.redo()
        await settle(c.session)
        assert(submissions() === 2 && host.history().actions.length > 0, 'Redo was not sent')
        return { hiddenExploring: true, exploredRedo: true, keptForLiveGame: true }
    } finally {
        c.dispose()
    }
}

export async function runRedoDropsDraftAndHidesInHostView() {
    const host = new PrivateHandHost()
    const c = client(host, p1)
    try {
        await settle(c.session)
        await c.session.play('r1')
        await settle(c.session)
        await c.session.undo()
        await settle(c.session)
        const draft = pendingSelection()
        c.session.registerLocalSelection(draft.selection)
        assert(c.session.redoableAction !== undefined, 'A draft ended Redo')
        await c.session.redo()
        await settle(c.session)
        assert(draft.record.cleared > 0, 'Redo left the draft standing')

        await c.session.undo()
        await settle(c.session)
        assert(c.session.redoableAction !== undefined, 'Undo of a redone Action left no Redo')
        c.authorization.adminCapabilitiesEnabled = true
        await settle(c.session)
        await c.session.setPrivilegedGameViewEnabled(true)
        await settle(c.session)
        assert(c.session.redoableAction === undefined, 'Redo is offered in the Host View')
        return { draftDropped: true, hiddenInHostView: true }
    } finally {
        c.dispose()
    }
}

export async function runRejectedRedo() {
    const host = new SimultaneousHost()
    const c = client(host, p1)
    try {
        await settle(c.session)
        await c.session.play('r1')
        await settle(c.session)
        await c.session.undo()
        await settle(c.session)
        await c.notify(host.play('second', 'p2', 'r2'))
        await c.notify(host.play('third', 'p2', 'b2'))
        await settle(c.session)
        assert(c.session.redoableAction !== undefined, 'Redo was not offered')

        await c.session.redo()
        await settle(c.session)
        assert(host.history().actions.length === 2, 'A card that no longer matches was played')
        assert(
            Value.Equal(c.session.gameState.dehydrate(), host.history(p1).currentState),
            'A rejected Redo left the session out of step with the host'
        )
        assert(c.session.redoableAction === undefined, 'A rejected Redo is still offered')
        return { rejected: true, inStep: true, dropped: true }
    } finally {
        c.dispose()
    }
}

export async function runPatchedSubmissionCorrection() {
    const host = new PrivateHandHost()
    const c = client(host)
    try {
        const apply = c.api.applyAction.bind(c.api)
        c.api.applyAction = async (game, action) => {
            const response = await apply(game, action)
            const accepted = response.actions.at(-1)
            assertExists(accepted?.forwardPatch, 'Expected authoritative forward patch')
            accepted.forwardPatch.push({ op: 'replace', path: '/table/0/rank', value: 4 })
            return response
        }
        await settle(c.session)
        await c.session.play('r1')
        await settle(c.session)
        assert(c.session.gameState.table[0].rank === 4, 'Authoritative correction was discarded')
        assert(c.session.actions.length === 1, 'Patched response was applied twice')
        assert(c.session.gameState.actionChecksum === host.state.actionChecksum, 'Checksum differs')
        return { corrected: true, appliedOnce: true }
    } finally {
        c.dispose()
    }
}

export async function runDeferredHistory(
    mode: 'delayed' | 'failed' | 'disposed' | 'undo' | 'resync-failure' | 'perspective-change'
) {
    const host = new PrivateHandHost()
    host.apply({
        id: 'before-load',
        gameId: host.game.id,
        source: ActionSource.User,
        playerId: 'p1',
        type: 'draw',
        revealsInfo: true
    })
    host.apply(
        createAction(PlaySchema, {
            id: 'before-load-p2',
            gameId: host.game.id,
            source: ActionSource.User,
            playerId: 'p2',
            type: 'play',
            cardId: 'r2'
        })
    )
    const history = Promise.withResolvers<void>()
    const c = client(host, p1, undefined, {
        historyComplete: false,
        pendingHistory: history.promise,
        failHistory: mode === 'failed' || mode === 'undo' || mode === 'resync-failure'
    })
    let disposed = false
    try {
        await settle(c.session)
        assert(!c.session.hasCompleteHistory, 'Checkpoint unexpectedly has history')
        assert(
            Value.Equal(c.session.gameState.dehydrate(), host.history(p1).currentState),
            'Initial board differs from the projected snapshot'
        )
        assert(c.session.isPlayable, 'History loading blocked gameplay')
        assert(c.session.history.isDisabled(), 'History navigation requires complete history')
        assert(!c.session.canExplore, 'Exploration requires complete history')
        assert(
            c.session.actions.length === 0 && c.session.currentAction === undefined,
            'Unavailable history was presented as retained Actions'
        )
        assert(c.session.undoableAction === undefined, 'Undo targeted an unavailable Action')
        await c.session.history.goToBeginning()
        assert(!c.session.isViewingHistory, 'Entered history without earlier Actions')
        await c.session.startExploring()
        assert(!c.session.isExploring, 'Entered exploration without complete history')
        if (mode === 'perspective-change') {
            const changed = c.session.setPrivilegedGameViewEnabled(true)
            history.resolve()
            await changed
            await settle(c.session)
            assert(c.session.isViewingHost, 'Late player history replaced Host View')
            assert(c.session.hasCompleteHistory, 'Host View did not load its own history')
            assert(
                CanonicalValidator.Check(c.session.gameState.dehydrate()),
                'Late history changed the displayed perspective'
            )
            return { perspective: true }
        }
        if (mode === 'disposed') {
            c.dispose()
            disposed = true
            history.resolve()
            await settle(c.session)
            assert(!c.session.hasCompleteHistory, 'Disposed session attached late history')
            return { disposed: true }
        }
        if (mode === 'failed') assert(c.session.historyLoadFailed, 'History failure is not exposed')
        const acceptance = Promise.withResolvers<void>()
        c.api.pendingAcceptance = acceptance.promise
        const submitted = Promise.withResolvers<void>()
        c.api.onSubmit = submitted.resolve
        assert(!c.session.busy, 'Checkpoint session remained busy after initial synchronization')
        const play = c.session.play('r1')
        await Promise.race([
            submitted.promise,
            play.then(() => {
                throw Error('Play ended without submission')
            })
        ])
        await settle(c.session)
        assert(c.session.actions.length > 0, 'No optimistic Action after checkpoint')
        const optimisticState = c.session.gameState
        if (mode === 'delayed') {
            history.resolve()
            await settle(c.session)
            assert(!c.session.hasCompleteHistory, 'History attached during optimistic submission')
        }
        acceptance.resolve()
        await play
        await settle(c.session)
        assert(
            Value.Equal(c.session.gameState.dehydrate(), host.history(p1).currentState),
            'Accepted checkpoint play differs from host'
        )
        if (mode === 'delayed')
            assert(
                c.session.gameState === optimisticState,
                'History hydration replaced the optimistic displayed State'
            )
        if (mode === 'undo' || mode === 'resync-failure') {
            history.resolve()
            c.api.pendingHistory = undefined
            c.api.failHistory = mode === 'resync-failure'
            await c.session.undo()
            await settle(c.session)
            assert(c.api.undos === 1, 'Retained Action could not be undone')
            if (mode === 'resync-failure') {
                assert(c.session.synchronizationFailed, 'Resync failure was not exposed')
                assert(!c.session.isPlayable, 'Play continued from uncertain State')
                const submissions = c.api.submissions
                await c.session.play('b1')
                assert(c.api.submissions === submissions, 'Paused session submitted an Action')
                c.api.failHistory = false
                await c.session.retrySynchronization()
                await settle(c.session)
            }
            assert(c.session.hasCompleteHistory, 'Undo did not recover complete history')
            assert(c.session.isPlayable, 'Recovered session is not playable')
            assert(
                Value.Equal(c.session.gameState.dehydrate(), host.history(p1).currentState),
                'Undo recovery differs from host'
            )
            return { undo: true, recovered: true }
        }
        if (mode === 'failed') {
            assert(!c.session.hasCompleteHistory, 'Failed history unexpectedly hydrated')
            const result = host.apply({
                id: 'after-failed-history',
                gameId: host.game.id,
                source: ActionSource.User,
                playerId: 'p2',
                type: 'draw',
                revealsInfo: true
            })
            await c.notify(result)
            await settle(c.session)
            assert(
                Value.Equal(c.session.gameState.dehydrate(), host.history(p1).currentState),
                'Notification failed without history'
            )
            c.api.failHistory = false
            history.resolve()
            const displayedState = c.session.gameState
            let transitions = 0
            c.session.addGameStateChangeListener(async () => {
                transitions++
            })
            await c.session.loadHistory()
            await settle(c.session)
            assert(
                c.session.gameState === displayedState && transitions === 0,
                'Attaching history triggered a board transition'
            )
        }
        assert(c.session.hasCompleteHistory, 'History did not attach after submission/retry')
        assert(c.session.actions.length === host.actions.length, 'Hydration lost live Actions')
        assert(c.session.canExplore, 'Hydrated history did not enable exploration')
        await c.session.history.goToBeginning()
        await settle(c.session)
        assert(c.session.isViewingHistory, 'Hydrated history cannot be navigated')
        return { playable: true, hydrated: true }
    } finally {
        if (!disposed) c.dispose()
    }
}

export async function mountHistoryControls() {
    const { mount } = await import('svelte')
    const { default: Fixture } =
        await import('../../components/tests/HistoryControls.fixture.svelte')
    const pending = Promise.withResolvers<void>()
    const host = new PrivateHandHost()
    host.apply({
        id: 'history-controls-draw',
        gameId: host.game.id,
        source: ActionSource.User,
        playerId: 'p1',
        type: 'draw',
        revealsInfo: true
    })
    const c = client(host, p1, undefined, {
        historyComplete: false,
        pendingHistory: pending.promise
    })
    mount(Fixture, {
        target: document.body,
        props: { session: c.session, complete: () => pending.resolve() }
    })
}

export async function mountWorkspaceWithHistoryKeys() {
    const { mount } = await import('svelte')
    const { default: Fixture } =
        await import('../../components/tests/WorkspaceHistoryKeys.fixture.svelte')
    const host = new PrivateHandHost()
    drawFor(host, 'history-keys-draw')
    host.apply(
        createAction(PlaySchema, {
            id: 'history-keys-play',
            gameId: host.game.id,
            source: ActionSource.User,
            playerId: 'p2',
            type: 'play',
            cardId: 'r2'
        })
    )
    mount(Fixture, { target: document.body, props: { session: client(host, p1).session } })
}

export async function mountTableLayout() {
    const { mount } = await import('svelte')
    await import('../../components/tests/tableLayout.fixture.css')
    const { default: Fixture } = await import('../../components/tests/TableLayout.fixture.svelte')
    mount(Fixture, {
        target: document.body,
        props: { session: client(new PrivateHandHost(), p1).session }
    })
}

export async function mountHistoryPanel(workspace: boolean) {
    const { mount } = await import('svelte')
    await import('../../components/tests/historyPanel.fixture.css')
    const { default: Fixture } = await import('../../components/tests/HistoryPanel.fixture.svelte')
    mount(Fixture, {
        target: document.body,
        props: { session: client(new PrivateHandHost(), p1).session, workspace }
    })
}

export async function verifyHistoryDuringSynchronization() {
    const host = new PrivateHandHost()
    host.apply({
        id: 'history-sync-draw',
        gameId: host.game.id,
        source: ActionSource.User,
        playerId: 'p1',
        type: 'draw',
        revealsInfo: true
    })
    const c = client(host)
    try {
        await settle(c.session)
        for (let index = 0; index < 2; index++) {
            const pending = Promise.withResolvers<void>()
            c.api.pendingSync = pending.promise
            const sync = c.notifications.emit({
                eventType: NotificationEventType.Discontinuity,
                channel: NotificationChannel.User
            })
            await tick()
            assert(
                !c.session.history.isDisabled(),
                'A read-only sync check disabled history navigation'
            )
            await c.session.history.goToBeginning()
            await settle(c.session)
            assert(c.session.isViewingHistory, 'History navigation was blocked during a sync check')
            pending.resolve()
            await sync
            await settle(c.session)
            assert(c.session.isViewingHistory, 'An unchanged sync moved the history cursor')
            c.session.history.goToEnd()
            await settle(c.session)
        }
        const replacement = Promise.withResolvers<void>()
        c.api.pendingHistory = replacement.promise
        c.api.failSync = true
        const recovering = c.notifications.emit({
            eventType: NotificationEventType.Discontinuity,
            channel: NotificationChannel.User
        })
        await settle(c.session)
        assert(c.session.history.isDisabled(), 'History stayed enabled during state replacement')
        replacement.resolve()
        await recovering
        await settle(c.session)
        assert(!c.session.history.isDisabled(), 'History stayed disabled after replacement')
        return true
    } finally {
        c.dispose()
    }
}

export async function verifySubscribedStartup() {
    const host = new PrivateHandHost()
    const c = client(host, p1, undefined, { historyComplete: false, modernNotifications: true })
    try {
        await tick()
        await new Promise((resolve) => setTimeout(resolve, 20))
        assert(c.api.syncChecks === 0, 'Startup checked sync before subscription')
        for (let count = 1; count <= 2; count++) {
            await c.notifications.emit({
                eventType: NotificationEventType.Discontinuity,
                channel: NotificationChannel.User
            })
            await c.notifications.emit({
                eventType: NotificationEventType.Discontinuity,
                channel: NotificationChannel.GameInstance
            })
            await settle(c.session)
            assert(
                Number(c.api.syncChecks) === count,
                'Subscription performed duplicate sync checks'
            )
        }
        return true
    } finally {
        c.dispose()
    }
}

export async function verifyHistoryArrivingDuringResumedSynchronization() {
    const host = new PrivateHandHost()
    host.apply({
        id: 'resumed-sync-draw',
        gameId: host.game.id,
        source: ActionSource.User,
        playerId: 'p1',
        type: 'draw',
        revealsInfo: true
    })
    const history = Promise.withResolvers<void>()
    const c = client(host, p1, undefined, {
        historyComplete: false,
        pendingHistory: history.promise
    })
    try {
        await settle(c.session)
        assert(!c.session.hasCompleteHistory, 'History was complete before loading')
        const animation = Promise.withResolvers<void>()
        c.session.animationHold = animation.promise
        const delivered = c.notify(
            host.apply({
                id: 'resumed-sync-second-draw',
                gameId: host.game.id,
                source: ActionSource.User,
                playerId: 'p2',
                type: 'draw',
                revealsInfo: true
            })
        )
        await tick()
        assert(c.session.busy, 'The delivered action did not keep the session busy')
        const sync = Promise.withResolvers<void>()
        c.api.pendingSync = sync.promise
        const checksBefore = c.api.syncChecks
        const queued = c.notifications.emit({
            eventType: NotificationEventType.Discontinuity,
            channel: NotificationChannel.User
        })
        await tick()
        assert(c.api.syncChecks === checksBefore, 'The sync check ran while the session was busy')
        animation.resolve()
        await delivered
        await tick()
        await new Promise<void>((resolve) => setTimeout(resolve, 0))
        assert(c.api.syncChecks === checksBefore + 1, 'The queued sync check did not resume')
        history.resolve()
        await new Promise<void>((resolve) => setTimeout(resolve, 0))
        sync.resolve()
        await queued
        await settle(c.session)
        assert(
            c.session.hasCompleteHistory,
            'History loaded during a resumed sync check was never applied'
        )
        return true
    } finally {
        c.dispose()
    }
}

function holdAnimation(session: PrivateHandSession) {
    let release!: () => void
    session.animationHold = new Promise<void>((resolve) => (release = resolve))
    return release
}

async function afterServerReply() {
    await tick()
    await new Promise<void>((resolve) => setTimeout(resolve, 20))
    await tick()
}

export async function runCorrectionDuringAnimation() {
    const host = new PrivateHandHost()
    const c = client(host)
    try {
        await settle(c.session)
        const originalRank = c.session.gameState.table[0].rank
        const correctedRank = originalRank === 4 ? 3 : 4
        const apply = c.api.applyAction.bind(c.api)
        c.api.applyAction = async (game, action) => {
            await new Promise<void>((resolve) => setTimeout(resolve, 20))
            const response = await apply(game, action)
            const accepted = response.actions.at(-1)
            assertExists(accepted?.forwardPatch, 'Expected authoritative forward patch')
            accepted.forwardPatch.push({
                op: 'replace',
                path: '/table/0/rank',
                value: correctedRank
            })
            c.session.animationHold = undefined
            return response
        }
        const releaseAnimation = holdAnimation(c.session)
        await c.session.play('r1')
        await afterServerReply()
        const correctionWaited = c.session.gameState.table[0].rank === originalRank
        const busyWhileAnimating = c.session.busy
        releaseAnimation()
        await settle(c.session)
        const correctionPresented = c.session.gameState.table[0].rank === correctedRank
        return { correctionWaited, busyWhileAnimating, correctionPresented, idle: !c.session.busy }
    } finally {
        c.dispose()
    }
}

export async function runRejectionDuringAnimation() {
    const host = new PrivateHandHost()
    const c = client(host)
    try {
        await settle(c.session)
        const tableBefore = c.session.gameState.table.length
        c.api.applyAction = async () => {
            await new Promise<void>((resolve) => setTimeout(resolve, 20))
            c.session.animationHold = undefined
            throw new Error('Rejected by the server')
        }
        const releaseAnimation = holdAnimation(c.session)
        await c.session.play('r1')
        await afterServerReply()
        const busyWhileAnimating = c.session.busy
        releaseAnimation()
        await settle(c.session)
        const shownTable = c.session.gameState.table.length
        const restored = shownTable === tableBefore && host.state.table.length === tableBefore
        return { busyWhileAnimating, restored, idle: !c.session.busy }
    } finally {
        c.dispose()
    }
}
