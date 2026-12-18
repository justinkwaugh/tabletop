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
    parseSquare,
    AmazonsRuntime,
    type HydratedAmazonsGameState,
    type AmazonsGameState
} from '@tabletop/amazons'
import { AmazonsGameColorizer } from '$lib/definitions/colorizer.js'
import { UiDefinition } from '$lib/definitions/definition.js'
import { AmazonsGameSession } from './session.svelte.js'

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

const runtime: GameUIRuntime<AmazonsGameState, HydratedAmazonsGameState> = {
    ...AmazonsRuntime,
    sessionClass: AmazonsGameSession,
    colorizer: new AmazonsGameColorizer(),
    gameUI
}

const definition: GameUiDefinition<GameState, HydratedGameState> = {
    info: UiDefinition.info,
    async runtime() {
        return {
            ...AmazonsRuntime,
            sessionClass: GameSession,
            colorizer: runtime.colorizer,
            gameUI
        }
    }
}

// Built from this file's path: the client build Vitest runs turns new URL(..., import.meta.url)
// into an asset lookup.
const SCENARIOS = join(dirname(fileURLToPath(import.meta.url)), '../../scenarios')

// The harness's One move left: Alice (White, the harness user) to move. Her amazon on G1 can
// reach G8, from where an arrow on E10 shuts Black in.
function oneMoveLeft() {
    const scenario = JSON.parse(readFileSync(join(SCENARIOS, 'one-move-left.json'), 'utf8'))
    const game: Game = {
        ...scenario.game,
        storage: GameStorage.Local,
        players: scenario.game.players.map((player: { id: string }) => ({
            ...player,
            userId: player.id === ALICE ? HARNESS_USER : 'someone-else'
        }))
    }
    const state: AmazonsGameState = scenario.state
    return { game, state, actions: [] }
}

const G1 = parseSquare('G1')
const G8 = parseSquare('G8')
const E10 = parseSquare('E10')
const G1_AMAZON = 1

// The client build's window is Node's global, which has no events; the session's preferences
// listen for focus.
vi.stubGlobal('addEventListener', () => {})
vi.stubGlobal('removeEventListener', () => {})

const disposals: (() => void)[] = []
afterEach(() => {
    for (const dispose of disposals.splice(0)) dispose()
})

let current: AmazonsGameSession

async function aliceSession({ hotseat = false } = {}) {
    const prepared = oneMoveLeft()
    const { state, actions } = prepared
    const game = { ...prepared.game, hotseat }
    const app = createHarnessAppContext(definition)
    vi.spyOn(app.gameService, 'saveGameLocally').mockResolvedValue(undefined)
    const bridgedContext = new BridgedContext({
        authorizationService: app.authorizationService,
        gameService: app.gameService,
        chatService: app.chatService,
        gameId: game.id
    })
    const session = new AmazonsGameSession({
        gameService: app.gameService,
        bridgedContext,
        notificationService: app.notificationService,
        chatService: app.chatService,
        api: app.api,
        runtime,
        game,
        state,
        actions
    })
    disposals.push(() => {
        session.dispose()
        bridgedContext.dispose()
    })
    flushSync()
    current = session
    // The session presents its first state before it takes any action.
    await session.waitForVisibleTransitionSettled()
    return session
}

// A move or Undo has landed once the session has shown the state it leads to and history has let
// go of the step, on a timer.
async function settled(change: Promise<unknown>) {
    await change
    await current.waitForVisibleTransitionSettled()
    await new Promise((resolve) => setTimeout(resolve))
}

describe('A turn', () => {
    it('chooses an amazon, moves her, and shoots from where she lands', async () => {
        const session = await aliceSession()
        await session.chooseSquare(G1)
        expect(session.chosen?.id).toBe(G1_AMAZON)
        expect(session.destinations.has(G8)).toBe(true)
        await settled(session.chooseSquare(G8))
        expect(session.gameState.actionCount).toBe(1)
        expect(session.selection).toEqual({})
        expect(session.shooter?.square).toBe(G8)
        expect(session.targets.has(E10)).toBe(true)
        await settled(session.chooseSquare(E10))
        expect(session.gameState.result).toBeDefined()
        expect(session.gameState.winningPlayerIds).toEqual([ALICE])
    })

    it('lets go of the chosen amazon on a tap elsewhere, or on a second tap', async () => {
        const session = await aliceSession()
        await session.chooseSquare(G1)
        await session.chooseSquare(parseSquare('E5'))
        expect(session.chosen).toBeUndefined()
        await session.chooseSquare(G1)
        await session.chooseSquare(G1)
        expect(session.chosen).toBeUndefined()
        await session.chooseSquare(G1)
        session.letGo()
        expect(session.chosen).toBeUndefined()
    })
})

describe('Undo of a move', () => {
    it('takes the move back with its amazon chosen again', async () => {
        const session = await aliceSession()
        await session.chooseSquare(G1)
        await settled(session.chooseSquare(G8))

        await settled(session.undo())
        expect(session.gameState.actionCount).toBe(0)
        expect(session.gameState.board.amazon(G1_AMAZON).square).toBe(G1)
        expect(session.chosen?.id).toBe(G1_AMAZON)
        expect(session.destinations.has(G8)).toBe(true)
        expect(session.hasLocalSelection).toBe(true)
    })

    it('then lets her go without undoing any action', async () => {
        const session = await aliceSession()
        await session.chooseSquare(G1)
        await settled(session.chooseSquare(G8))
        await settled(session.undo())

        await settled(session.undo())
        expect(session.chosen).toBeUndefined()
        expect(session.gameState.actionCount).toBe(0)
        expect(session.hasLocalSelection).toBe(false)
    })

    it('chooses nothing when history steps back over the move', async () => {
        const session = await aliceSession()
        await session.chooseSquare(G1)
        await settled(session.chooseSquare(G8))

        await settled(session.history.goToPreviousAction())
        expect(session.isViewingHistory).toBe(true)
        expect(session.chosen).toBeUndefined()
        expect(session.movable).toEqual([])
        expect(session.targets.size).toBe(0)
    })
})

describe('A move playing', () => {
    it('ignores taps on its choices until the new state lands', async () => {
        const session = await aliceSession()
        session.updatingVisibleState = true
        await session.chooseSquare(G1)
        expect(session.chosen).toBeUndefined()
        expect(session.hasLocalSelection).toBe(false)

        session.updatingVisibleState = false
        await session.chooseSquare(G1)
        expect(session.chosen?.id).toBe(G1_AMAZON)
        session.updatingVisibleState = true
        session.letGo()
        expect(session.chosen?.id).toBe(G1_AMAZON)
    })
})

describe('A choice belongs to its maker', () => {
    it("keeps a player's chosen amazon from anyone else viewing, and back for them", async () => {
        const session = await aliceSession({ hotseat: true })
        await session.chooseSquare(G1)
        expect(session.hasLocalSelection).toBe(true)

        session.setViewingAsNonActivePlayer(true)
        expect(session.myPlayer?.id).not.toBe(ALICE)
        expect(session.hasLocalSelection).toBe(false)
        expect(session.chosen).toBeUndefined()

        session.setViewingAsNonActivePlayer(false)
        expect(session.chosen?.id).toBe(G1_AMAZON)
    })

    it('restages only the move the Undo takes back, and only for its maker', async () => {
        const session = await aliceSession({ hotseat: true })
        await session.chooseSquare(G1)
        await settled(session.chooseSquare(G8))
        const [move] = session.actions
        session.willUndo(move)
        expect(session.restagedMove({ actionCount: 0 })).toBeDefined()
        // An Undo landing on another count takes back some other action.
        expect(session.restagedMove({ actionCount: 1 })).toBeUndefined()

        session.setViewingAsNonActivePlayer(true)
        expect(session.restagedMove({ actionCount: 0 })).toBeUndefined()
    })
})

describe('The preferences', () => {
    it('turn the board a quarter at a time and toggle territory, badges and red dust', async () => {
        const session = await aliceSession()
        expect(session.quarterTurns).toBe(0)
        for (const turns of [1, 2, 3, 0]) {
            session.turnBoard()
            expect(session.quarterTurns).toBe(turns)
        }
        for (const turns of [3, 2, 1, 0]) {
            session.turnBoard(-1)
            expect(session.quarterTurns).toBe(turns)
        }
        const { showTerritory, showRoom, redDust } = session
        session.toggleTerritory()
        session.toggleRoom()
        session.toggleRedDust()
        expect([session.showTerritory, session.showRoom, session.redDust]).toEqual([
            !showTerritory,
            !showRoom,
            !redDust
        ])
    })
})
