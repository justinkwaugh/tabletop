import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { flushSync } from 'svelte'
import {
    GameStorage,
    type Game,
    type GameAction,
    type GameState,
    type HydratedGameState
} from '@tabletop/common'
import {
    BridgedContext,
    GameSession,
    createHarnessAppContext,
    type GameUiDefinition
} from '@tabletop/frontend-components'
import type { GameUIRuntime } from '@tabletop/frontend-components/definition/gameUiDefinition'
import {
    BoardSize,
    DARK,
    LIGHT,
    PonteRuntime,
    type HydratedPonteGameState,
    type PonteGameState
} from '@tabletop/ponte-del-diavolo'
import { PonteGameColorizer } from '$lib/definitions/colorizer.js'
import { UiDefinition } from '$lib/definitions/definition.js'
import { PonteGameSession } from './session.svelte.js'

const HARNESS_USER = 'harness-user'
const ALICE = 'player-1'
const BOB = 'player-2'

const gameUI = {
    load: async () => {
        throw Error('The session spec does not render a table')
    },
    mount: () => {
        throw Error('The session spec does not render a table')
    }
}

const runtime: GameUIRuntime<PonteGameState, HydratedPonteGameState> = {
    ...PonteRuntime,
    sessionClass: PonteGameSession,
    colorizer: new PonteGameColorizer(),
    gameUI
}

const definition: GameUiDefinition<GameState, HydratedGameState> = {
    info: UiDefinition.info,
    async runtime() {
        return { ...PonteRuntime, sessionClass: GameSession, colorizer: runtime.colorizer, gameUI }
    }
}

// Built from this file's path: the client build Vitest runs turns new URL(..., import.meta.url)
// into an asset lookup.
const SCENARIOS = join(dirname(fileURLToPath(import.meta.url)), '../../scenarios')

// A scenario with the player `harnessId` seated as the harness user. `size` moves the same
// position to another board.
function scenario(slug: string, harnessId: string, size?: BoardSize) {
    const file = JSON.parse(readFileSync(join(SCENARIOS, `${slug}.json`), 'utf8'))
    const game: Game = {
        ...file.game,
        storage: GameStorage.Local,
        config: { ...file.game.config, ...(size ? { size } : {}) },
        players: file.game.players.map((player: { id: string }) => ({
            ...player,
            userId: player.id === harnessId ? HARNESS_USER : 'someone-else'
        }))
    }
    const state: PonteGameState = size
        ? { ...file.state, board: { ...file.state.board, size } }
        : file.state
    const actions: GameAction[] = file.actions
    return { game, state, actions }
}

// The client build's window is Node's global, which has no events; the session's preferences
// listen for focus.
vi.stubGlobal('addEventListener', () => {})
vi.stubGlobal('removeEventListener', () => {})

const disposals: (() => void)[] = []
afterEach(() => {
    for (const dispose of disposals.splice(0)) dispose()
})

let current: PonteGameSession

async function sessionAt(slug: string, harnessId: string, size?: BoardSize) {
    const { game, state, actions } = scenario(slug, harnessId, size)
    const app = createHarnessAppContext(definition)
    vi.spyOn(app.gameService, 'saveGameLocally').mockResolvedValue(undefined)
    const bridgedContext = new BridgedContext({
        authorizationService: app.authorizationService,
        gameService: app.gameService,
        chatService: app.chatService,
        gameId: game.id
    })
    const session = new PonteGameSession({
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

// Swap: Alice has opened at E5 and F6, and Bob, red, is to play with the pie rule on.
const bobSession = (size?: BoardSize) => sessionAt('swap', BOB, size)

// A move or Undo has landed once the session has shown the state it leads to and history has let
// go of the step, on a timer.
async function settled(change: Promise<unknown>) {
    await change
    await current.waitForVisibleTransitionSettled()
    await new Promise((resolve) => setTimeout(resolve))
}

describe('Placing tiles', () => {
    it("places a turn's two tiles one at a time, then hands the turn on", async () => {
        const session = await bobSession()
        expect(session.placeable.has('E5')).toBe(false)
        expect(session.placeable.has('G5')).toBe(true)
        expect(session.placeable.size).toBe(98)
        await settled(session.placeTile('G5'))
        expect(session.gameState.board.tileAt('G5')?.color).toBe(DARK)
        expect(session.secondTile).toBe(true)
        expect(session.isMyTurn).toBe(true)
        expect(session.placeable.has('G5')).toBe(false)
        expect(session.placeable.size).toBe(97)
        await settled(session.placeTile('B2'))
        expect(session.isMyTurn).toBe(false)
        expect(session.canPlace).toBe(false)
    })

    it('ignores a taken square, a name off the board and taps while a move plays', async () => {
        const session = await bobSession()
        await session.placeTile('E5')
        await session.placeTile('K1')
        session.updatingVisibleState = true
        await session.placeTile('G5')
        session.updatingVisibleState = false
        expect(session.gameState.board.tiles).toHaveLength(2)
        expect(session.secondTile).toBe(false)
    })

    it('offers nothing while history is viewed', async () => {
        const session = await bobSession()
        await settled(session.placeTile('G5'))
        await settled(session.placeTile('B2'))
        session.setViewingAsNonActivePlayer(true)
        await settled(session.history.goToPreviousAction())
        expect(session.isViewingHistory).toBe(true)
        expect(session.canPlace).toBe(false)
        expect(session.canSwap).toBe(false)
        expect(session.placeable.size).toBe(0)
    })

    for (const [size, side, outside] of [
        [BoardSize.Eight, 8, 'I1'],
        [BoardSize.Twelve, 12, 'M1']
    ] as const) {
        it(`offers every empty square of the ${side} × ${side} board`, async () => {
            const session = await bobSession(size)
            expect(session.placeable.size).toBe(side * side - 2)
            expect(session.placeable.has(`${'ABCDEFGHIJKL'[side - 1]}${side}`)).toBe(true)
            expect(session.placeable.has(outside)).toBe(false)
        })
    }
})

describe('The swap', () => {
    it('lets Bob take white, opening and all, and Undo takes the swap back', async () => {
        const session = await bobSession()
        expect(session.canSwap).toBe(true)
        await settled(session.swapColors())
        expect(session.colorOf(BOB)).toBe(LIGHT)
        expect(session.gameState.board.tileAt('E5')?.color).toBe(LIGHT)
        expect(session.canSwap).toBe(false)
        expect(session.isMyTurn).toBe(false)

        await settled(session.undo())
        expect(session.colorOf(BOB)).toBe(DARK)
        expect(session.canSwap).toBe(true)
    })

    it('closes once Bob places a tile instead', async () => {
        const session = await bobSession()
        await settled(session.placeTile('G5'))
        expect(session.canSwap).toBe(false)
    })
})

describe('Building a bridge', () => {
    // Parallel bridges: Alice has bridged D3 to E5; E3 may reach F5 beside it, not D5 across it.
    const aliceSession = () => sessionAt('parallel-bridges', ALICE)

    it('offers the tiles a bridge may start from, then the ends it may reach', async () => {
        const session = await aliceSession()
        expect([...session.bridgeStarts].sort()).toEqual(['E3', 'F5'])
        await session.chooseTile('E3')
        expect(session.bridgeFrom).toBe('E3')
        expect([...session.bridgeEnds]).toEqual(['F5'])
        await settled(session.chooseTile('F5'))
        expect(session.gameState.board.bridges.map((bridge) => bridge.ends.join('-'))).toEqual([
            'D3-E5',
            'E3-F5'
        ])
        expect(session.isMyTurn).toBe(false)
        expect(session.bridgeFrom).toBeUndefined()
    })

    it('lets go of a chosen tile on a second tap, a tap off or Undo, taking no move back', async () => {
        const session = await aliceSession()
        const count = session.gameState.actionCount
        await session.chooseTile('E3')
        await session.chooseTile('E3')
        expect(session.bridgeFrom).toBeUndefined()
        await session.chooseTile('E3')
        session.letGo()
        expect(session.bridgeFrom).toBeUndefined()
        await session.chooseTile('E3')
        await settled(session.undo())
        expect(session.bridgeFrom).toBeUndefined()
        expect(session.gameState.actionCount).toBe(count)
    })

    it('ignores a tile no bridge may start from', async () => {
        const session = await aliceSession()
        await session.chooseTile('D5')
        expect(session.bridgeFrom).toBeUndefined()
    })
})

describe('Passing', () => {
    it('is offered only once two tiles no longer fit, and leaves Bob a last turn', async () => {
        const bob = await bobSession()
        expect(bob.canPass).toBe(false)

        // Large board end: no tile fits for Alice; she may bridge or pass.
        const session = await sessionAt('large-board-end', ALICE)
        expect(session.canPass).toBe(true)
        expect(session.canPlace).toBe(false)
        expect(session.canBridge).toBe(true)
        await settled(session.pass())
        expect(session.isMyTurn).toBe(false)
        expect(session.gameState.lightPassed).toBe(true)
        expect(session.gameState.result).toBeUndefined()
    })
})
