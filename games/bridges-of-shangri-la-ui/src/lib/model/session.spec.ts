import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { flushSync } from 'svelte'
import { GameStorage, type Game, type GameState, type HydratedGameState } from '@tabletop/common'
import {
    BridgedContext,
    GameSession,
    createHarnessAppContext,
    type GameUiDefinition
} from '@tabletop/frontend-components'
import type { GameUIRuntime } from '@tabletop/frontend-components/definition/gameUiDefinition'
import {
    ActionType,
    BridgesRuntime,
    type BridgesGameState,
    type HydratedBridgesGameState
} from '@tabletop/bridges-of-shangri-la'
import { BridgesColorizer } from '$lib/definition/colorizer.js'
import { UiDefinition } from '$lib/definition/gameUiDefinition.js'
import { BridgesGameSession } from './session.svelte.js'

const HARNESS_USER = 'harness-user'
const ALICE = 'player-1'

const gameUI = {
    load: async () => {
        throw Error('The session spec does not render a table')
    },
    mount: () => {
        throw Error('The session spec does not render a table')
    }
}

const runtime: GameUIRuntime<BridgesGameState, HydratedBridgesGameState> = {
    ...BridgesRuntime,
    sessionClass: BridgesGameSession,
    colorizer: new BridgesColorizer(),
    gameUI
}

const definition: GameUiDefinition<GameState, HydratedGameState> = {
    info: UiDefinition.info,
    async runtime() {
        return {
            ...BridgesRuntime,
            sessionClass: GameSession,
            colorizer: runtime.colorizer,
            gameUI
        }
    }
}

// Built from this file's path: the client build Vitest runs turns new URL(..., import.meta.url)
// into an asset lookup.
const SCENARIOS = join(dirname(fileURLToPath(import.meta.url)), '../../scenarios')

// The client build's window is Node's global, which has no events; the session's preferences
// listen for focus.
vi.stubGlobal('addEventListener', () => {})
vi.stubGlobal('removeEventListener', () => {})

const disposals: (() => void)[] = []
afterEach(() => {
    for (const dispose of disposals.splice(0)) dispose()
})

async function aliceSession() {
    const scenario = JSON.parse(readFileSync(join(SCENARIOS, 'rulebook-migrations.json'), 'utf8'))
    const game: Game = {
        ...scenario.game,
        hotseat: false,
        storage: GameStorage.Local,
        players: scenario.game.players.map((player: { id: string }) => ({
            ...player,
            userId: player.id === ALICE ? HARNESS_USER : 'someone-else'
        }))
    }
    const app = createHarnessAppContext(definition)
    vi.spyOn(app.gameService, 'saveGameLocally').mockResolvedValue(undefined)
    const bridgedContext = new BridgedContext({
        authorizationService: app.authorizationService,
        gameService: app.gameService,
        chatService: app.chatService,
        gameId: game.id
    })
    const session = new BridgesGameSession({
        gameService: app.gameService,
        bridgedContext,
        notificationService: app.notificationService,
        chatService: app.chatService,
        api: app.api,
        runtime,
        game,
        state: scenario.state,
        actions: []
    })
    disposals.push(() => {
        session.dispose()
        bridgedContext.dispose()
    })
    flushSync()
    await session.waitForVisibleTransitionSettled()
    return session
}

async function settled(session: BridgesGameSession, change: Promise<unknown>) {
    await change
    await session.waitForVisibleTransitionSettled()
    await new Promise((resolve) => setTimeout(resolve))
}

describe('Undo', () => {
    it('steps back through a migration being chosen, then undoes the action', async () => {
        const session = await aliceSession()
        session.chooseAction(ActionType.BeginJourney)
        session.chooseOrigin(2)
        await settled(session, session.migrateTo(1))
        expect(session.gameState.actionCount).toBe(1)
        expect(session.hasLocalSelection).toBe(false)

        await settled(session, session.undo())
        expect(session.gameState.actionCount).toBe(0)

        session.chooseAction(ActionType.BeginJourney)
        session.chooseOrigin(2)
        session.considerDestination(1)
        expect(session.confirmableDestination).toBe(1)
        await session.undo()
        expect(session.confirmableDestination).toBeUndefined()
        expect(session.origin).toBe(2)
        await session.undo()
        expect(session.origin).toBeUndefined()
        expect(session.activeAction).toBe(ActionType.BeginJourney)
        await session.undo()
        expect(session.activeAction).toBeUndefined()
        expect(session.hasLocalSelection).toBe(false)
        expect(session.gameState.actionCount).toBe(0)
    })

    it('is not taken up by a picker the board does not offer', async () => {
        const session = await aliceSession()
        session.chooseAction(ActionType.PlaceMaster)
        const [{ village }] = session.slotTargets
        expect(session.slotsByVillage).toBe(false)
        session.openPicker(village)
        expect(session.pickerVillage).toBeUndefined()
        await session.undo()
        expect(session.activeAction).toBeUndefined()
        expect(session.hasLocalSelection).toBe(false)
    })
})

describe('Choosing', () => {
    it('refuses villages that are not open to the player', async () => {
        const session = await aliceSession()
        session.chooseAction(ActionType.BeginJourney)
        session.chooseOrigin(1)
        expect(session.origin).toBeUndefined()
        session.chooseOrigin(2)
        session.considerDestination(7)
        expect(session.confirmableDestination).toBeUndefined()
    })

    it('tells which neighbours are stronger than the origin', async () => {
        const session = await aliceSession()
        session.chooseAction(ActionType.BeginJourney)
        session.chooseOrigin(2)
        expect(session.standingOf(1)).toBe('weaker')
        expect(session.standingOf(2)).toBeUndefined()
        session.hoverDestination(1)
        expect(session.standingOf(2)).toBe('stronger')
        expect(session.standingOf(7)).toBeUndefined()
    })
})
