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
    geometryOf,
    KingsValleyRuntime,
    Layout,
    type HydratedKingsValleyGameState,
    type KingsValleyGameState
} from '@tabletop/kings-valley'
import { KingsValleyGameColorizer } from '$lib/definitions/colorizer.js'
import { UiDefinition } from '$lib/definitions/definition.js'
import { KingsValleyGameSession } from './session.svelte.js'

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

const runtime: GameUIRuntime<KingsValleyGameState, HydratedKingsValleyGameState> = {
    ...KingsValleyRuntime,
    sessionClass: KingsValleyGameSession,
    colorizer: new KingsValleyGameColorizer(),
    gameUI
}

const definition: GameUiDefinition<GameState, HydratedGameState> = {
    info: UiDefinition.info,
    async runtime() {
        return {
            ...KingsValleyRuntime,
            sessionClass: GameSession,
            colorizer: runtime.colorizer,
            gameUI
        }
    }
}

// Built from this file's path: the client build Vitest runs turns new URL(..., import.meta.url)
// into an asset lookup.
const SCENARIOS = join(dirname(fileURLToPath(import.meta.url)), '../../scenarios')

// The harness's Into the valley: Alice (the Stag, the harness user) to move. Her king on C1 slides
// up to rest in the valley on C3, stopped by her soldier on C4.
function intoTheValley(file = 'into-the-valley.json') {
    const scenario = JSON.parse(readFileSync(join(SCENARIOS, file), 'utf8'))
    const game: Game = {
        ...scenario.game,
        storage: GameStorage.Local,
        players: scenario.game.players.map((player: { id: string }) => ({
            ...player,
            userId: player.id === ALICE ? HARNESS_USER : 'someone-else'
        }))
    }
    const state: KingsValleyGameState = scenario.state
    return { game, state, actions: [] }
}

const cell = (name: string) => geometryOf(Layout.Classic).cellNamed(name)
const C1 = cell('C1')
const C3 = cell('C3')
const A1 = cell('A1')
const KING = 0

// The client build's window is Node's global, which has no events; the session's preferences
// listen for focus.
vi.stubGlobal('addEventListener', () => {})
vi.stubGlobal('removeEventListener', () => {})

const disposals: (() => void)[] = []
afterEach(() => {
    for (const dispose of disposals.splice(0)) dispose()
})

let current: KingsValleyGameSession

async function aliceSession({ hotseat = false, file = 'into-the-valley.json' } = {}) {
    const prepared = intoTheValley(file)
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
    const session = new KingsValleyGameSession({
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

describe('A move', () => {
    it('chooses a piece, offers where each slide stops, and slides it', async () => {
        const session = await aliceSession()
        await session.chooseCell(C1)
        expect(session.chosenPiece?.id).toBe(KING)
        expect([...session.slides.keys()].toSorted((a, b) => a - b)).toEqual(
            [cell('A3'), C3, cell('E3')].toSorted((a, b) => a - b)
        )
        await settled(session.chooseCell(C3))
        expect(session.gameState.actionCount).toBe(1)
        expect(session.selection).toEqual({})
        expect(session.gameState.result).toBeDefined()
        expect(session.gameState.winningPlayerIds).toEqual([ALICE])
    })

    it('lets go of the chosen piece on a tap elsewhere, or on a second tap', async () => {
        const session = await aliceSession()
        await session.chooseCell(C1)
        await session.chooseCell(cell('C2'))
        expect(session.chosenPiece).toBeUndefined()
        await session.chooseCell(C1)
        await session.chooseCell(C1)
        expect(session.chosenPiece).toBeUndefined()
        await session.chooseCell(C1)
        session.letGo()
        expect(session.chosenPiece).toBeUndefined()
    })

    it('switches to another of your pieces on a tap on it', async () => {
        const session = await aliceSession()
        await session.chooseCell(C1)
        await session.chooseCell(A1)
        expect(session.chosenPiece?.cell).toBe(A1)
    })
})

describe('Undo of a move', () => {
    it('takes the move back with its piece chosen again, then lets it go', async () => {
        const session = await aliceSession()
        await session.chooseCell(A1)
        await settled(session.chooseCell(cell('A4')))

        await settled(session.undo())
        expect(session.gameState.actionCount).toBe(0)
        expect(session.chosenPiece?.cell).toBe(A1)
        expect(session.hasLocalSelection).toBe(true)

        await settled(session.undo())
        expect(session.chosenPiece).toBeUndefined()
        expect(session.gameState.actionCount).toBe(0)
        expect(session.hasLocalSelection).toBe(false)
    })

    it('chooses nothing when history steps back over the move', async () => {
        const session = await aliceSession()
        await session.chooseCell(A1)
        await settled(session.chooseCell(cell('A4')))

        await settled(session.history.goToPreviousAction())
        expect(session.isViewingHistory).toBe(true)
        expect(session.chosenPiece).toBeUndefined()
        expect(session.movable).toEqual([])
    })
})

describe('A move playing', () => {
    it('ignores taps on its choices until the new state lands', async () => {
        const session = await aliceSession()
        session.updatingVisibleState = true
        await session.chooseCell(C1)
        expect(session.chosenPiece).toBeUndefined()
        expect(session.hasLocalSelection).toBe(false)

        session.updatingVisibleState = false
        await session.chooseCell(C1)
        expect(session.chosenPiece?.id).toBe(KING)
        session.updatingVisibleState = true
        session.letGo()
        expect(session.chosenPiece?.id).toBe(KING)
    })
})

describe('A choice belongs to its maker', () => {
    it("keeps a player's chosen piece from anyone else viewing, and back for them", async () => {
        const session = await aliceSession({ hotseat: true })
        await session.chooseCell(C1)
        expect(session.hasLocalSelection).toBe(true)

        session.setViewingAsNonActivePlayer(true)
        expect(session.myPlayer?.id).not.toBe(ALICE)
        expect(session.hasLocalSelection).toBe(false)
        expect(session.chosenPiece).toBeUndefined()

        session.setViewingAsNonActivePlayer(false)
        expect(session.chosenPiece?.id).toBe(KING)
    })

    it('restages only the move the Undo takes back, and only for its maker', async () => {
        const session = await aliceSession({ hotseat: true })
        await session.chooseCell(A1)
        await settled(session.chooseCell(cell('A4')))
        const [move] = session.actions
        session.willUndo(move)
        expect(session.restagedAction({ actionCount: 0 })).toBeDefined()
        // An Undo landing on another count takes back some other action.
        expect(session.restagedAction({ actionCount: 1 })).toBeUndefined()

        session.setViewingAsNonActivePlayer(true)
        expect(session.restagedAction({ actionCount: 0 })).toBeUndefined()
    })
})

describe('The Moon Labyrinth', () => {
    it('chooses a pillar and pushes it, spending a moon', async () => {
        const session = await aliceSession({ file: 'moon-push.json' })
        const moon = geometryOf(Layout.MoonLabyrinth)
        await session.chooseCell(moon.cellNamed('C6'))
        expect(session.chosenPillar).toBeDefined()
        expect(session.pushTargets.has(moon.cellNamed('B6'))).toBe(true)
        await settled(session.chooseCell(moon.cellNamed('B6')))
        expect(session.gameState.winningPlayerIds).toEqual([ALICE])
        expect(session.moonsOf(ALICE)).toBe(2)
    })
})

describe('The preferences', () => {
    it('turn the board round, flatten it and toggle the slide paths', async () => {
        const session = await aliceSession()
        expect(session.turned).toBe(false)
        session.turnBoard()
        expect(session.turned).toBe(true)
        expect(session.view.turned).toBe(true)
        const { flatBoard, showPaths } = session
        session.toggleFlatBoard()
        session.togglePaths()
        expect([session.flatBoard, session.showPaths]).toEqual([!flatBoard, !showPaths])
    })
})
