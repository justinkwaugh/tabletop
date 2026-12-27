import { afterEach, describe, expect, it } from 'vitest'
import { flushSync } from 'svelte'
import {
    ActionSource,
    GameEngine,
    PlayerStatus,
    type Game,
    type GameAction,
    type GameState,
    type HydratedGameState
} from '@tabletop/common'
import {
    BridgedContext,
    GameSession,
    createHarnessAppContext,
    type GameUiDefinition,
    type TransitionKind
} from '@tabletop/frontend-components'
import {
    ActionType,
    Call,
    Definition,
    DoppelkopfRuntime,
    TimesAround,
    type Announce,
    type PlayCard
} from '@tabletop/doppelkopf'
import { UiDefinition } from '$lib/definitions/definition.js'
import { DoppelkopfUiRuntime } from '$lib/definitions/runtime.js'
import { DoppelkopfGameSession } from './session.svelte.js'

const SEATS = ['p1', 'p2', 'p3', 'p4']

const HARNESS_DEFINITION: GameUiDefinition<GameState, HydratedGameState> = {
    info: UiDefinition.info,
    async runtime() {
        return {
            ...DoppelkopfRuntime,
            sessionClass: GameSession,
            colorizer: DoppelkopfUiRuntime.colorizer,
            gameUI: {
                load: async () => {
                    throw Error('The session spec does not render a table')
                },
                mount: () => {
                    throw Error('The session spec does not render a table')
                }
            }
        }
    }
}

const GAME: Game = {
    ...DoppelkopfRuntime.initializer.initializeGame(
        {
            id: 'doppelkopf-session',
            typeId: Definition.info.id,
            ownerId: 'owner',
            seed: 7,
            config: {
                timesAround: TimesAround.Three,
                compulsorySolo: true,
                secondDulleWins: true,
                withoutNines: false,
                armut: true,
                fiveNinesRedeal: true,
                forcedAnnouncement: false,
                schweine: false,
                hyperschweine: false
            },
            players: SEATS.map((id) => ({
                id,
                name: id,
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    ),
    hotseat: true
}

const open: DoppelkopfGameSession[] = []

afterEach(() => {
    for (const session of open.splice(0)) session.dispose()
})

function openSession(): DoppelkopfGameSession {
    const { initialState } = new GameEngine(DoppelkopfRuntime).startGame(GAME, {
        masterSeed: '0123456789abcdef0123456789abcdef',
        startingPositions: { playerIds: SEATS }
    })
    const appContext = createHarnessAppContext(HARNESS_DEFINITION)
    const session = new DoppelkopfGameSession({
        gameService: appContext.gameService,
        bridgedContext: new BridgedContext({
            authorizationService: appContext.authorizationService,
            gameService: appContext.gameService,
            chatService: appContext.chatService,
            gameId: GAME.id
        }),
        notificationService: appContext.notificationService,
        chatService: appContext.chatService,
        api: appContext.api,
        runtime: DoppelkopfUiRuntime,
        game: GAME,
        state: initialState,
        actions: []
    })
    open.push(session)
    flushSync()
    return session
}

const announcement: Announce = {
    id: 'announcement',
    gameId: GAME.id,
    playerId: 'p2',
    source: ActionSource.User,
    type: ActionType.Announce,
    outOfTurn: true,
    sequenced: true,
    call: Call.Side
}

const card: PlayCard = {
    id: 'card',
    gameId: GAME.id,
    playerId: 'p2',
    source: ActionSource.User,
    type: ActionType.PlayCard,
    cardId: 'clubs-A-1'
}

function keeps(kind: TransitionKind, actions: GameAction[]): boolean {
    return openSession()['keepsLocalSelections']({ kind, actions, intent: 'actions' })
}

describe('the picked card', () => {
    it('stays picked through an announcement, whoever makes it', () => {
        expect(keeps('own-action', [announcement])).toBe(true)
        expect(keeps('other-action', [announcement])).toBe(true)
    })

    it('is let go by any other new state', () => {
        expect(keeps('own-action', [card])).toBe(false)
        expect(keeps('other-action', [announcement, card])).toBe(false)
        const others: TransitionKind[] = [
            'initial',
            'reconciliation',
            'undo',
            'history',
            'exploration',
            'view-switch',
            'edit'
        ]
        for (const kind of others) {
            expect(keeps(kind, [])).toBe(false)
            expect(keeps(kind, [announcement])).toBe(false)
        }
    })
})
