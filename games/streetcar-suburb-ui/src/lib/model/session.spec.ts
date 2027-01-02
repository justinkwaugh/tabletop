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
    StreetcarRuntime,
    TOWN,
    type HydratedStreetcarGameState,
    type StreetcarGameState
} from '@tabletop/streetcar-suburb'
import { StreetcarGameColorizer } from '$lib/definitions/colorizer.js'
import { UiDefinition } from '$lib/definitions/definition.js'
import { StreetcarGameSession } from './session.svelte.js'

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

const runtime: GameUIRuntime<StreetcarGameState, HydratedStreetcarGameState> = {
    ...StreetcarRuntime,
    sessionClass: StreetcarGameSession,
    colorizer: new StreetcarGameColorizer(),
    gameUI
}

const definition: GameUiDefinition<GameState, HydratedGameState> = {
    info: UiDefinition.info,
    async runtime() {
        return {
            ...StreetcarRuntime,
            sessionClass: GameSession,
            colorizer: runtime.colorizer,
            gameUI
        }
    }
}

// Built from this file's path: the client build Vitest runs turns new URL(..., import.meta.url)
// into an asset lookup.
const SCENARIOS = join(dirname(fileURLToPath(import.meta.url)), '../../scenarios')

// The harness's Building boom: Alice (the harness user) to play. Taking the house on F5 raises
// three buildings.
function buildingBoom() {
    const scenario = JSON.parse(readFileSync(join(SCENARIOS, 'building-boom.json'), 'utf8'))
    const game: Game = {
        ...scenario.game,
        storage: GameStorage.Local,
        players: scenario.game.players.map((player: { id: string }) => ({
            ...player,
            userId: player.id === ALICE ? HARNESS_USER : 'someone-else'
        }))
    }
    const state: StreetcarGameState = scenario.state
    return { game, state, actions: [] }
}

const F5 = TOWN.cellNamed('F5')

// The client build's window is Node's global, which has no events; the session's preferences
// listen for focus.
vi.stubGlobal('addEventListener', () => {})
vi.stubGlobal('removeEventListener', () => {})

const disposals: (() => void)[] = []
afterEach(() => {
    for (const dispose of disposals.splice(0)) dispose()
})

let current: StreetcarGameSession

async function aliceSession() {
    const { game, state, actions } = buildingBoom()
    const app = createHarnessAppContext(definition)
    vi.spyOn(app.gameService, 'saveGameLocally').mockResolvedValue(undefined)
    const bridgedContext = new BridgedContext({
        authorizationService: app.authorizationService,
        gameService: app.gameService,
        chatService: app.chatService,
        gameId: game.id
    })
    const session = new StreetcarGameSession({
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
    await session.waitForVisibleTransitionSettled()
    return session
}

// An action or Undo has landed once the session has shown the state it leads to and history has
// let go of the step, on a timer.
async function settled(change: Promise<unknown>) {
    await change
    await current.waitForVisibleTransitionSettled()
    await new Promise((resolve) => setTimeout(resolve))
}

function firstLine(session: StreetcarGameSession) {
    const [edge] = [...session.drawableEdges]
    expect(edge).toBeDefined()
    return edge
}

describe('A turn', () => {
    it('closes the free streets that meet the other player’s lines, while lines are laid', async () => {
        const session = await aliceSession()
        const theirs = session.gameState.cornersOf(BOB)
        const met = [...TOWN.sides.keys()].filter(
            (edge) =>
                session.gameState.lineOwner(edge) === undefined &&
                TOWN.edgeCorners(edge).some((corner) => theirs.has(corner))
        )
        expect(met.length).toBeGreaterThan(0)
        expect(session.closedEdges).toEqual(met)
        await settled(session.drawLine(firstLine(session)))
        expect(session.closedEdges).toEqual(met)
        await settled(session.drawLine(firstLine(session)))
        expect(session.canDraw).toBe(false)
        expect(session.closedEdges).toEqual([])
    })

    it('offers any free street to start, then only those meeting the first line', async () => {
        const session = await aliceSession()
        expect(session.canDraw).toBe(true)
        expect(session.canRemove).toBe(true)
        const edge = firstLine(session)
        await settled(session.drawLine(edge))
        expect(session.turnLines).toEqual([edge])
        const touching = new Set(TOWN.edgesTouching(edge))
        expect(session.drawableEdges.size).toBeGreaterThan(0)
        for (const next of session.drawableEdges) expect(touching.has(next)).toBe(true)
    })

    it('passes to the other player once two lines are laid and a house is taken', async () => {
        const session = await aliceSession()
        await settled(session.drawLine(firstLine(session)))
        await settled(session.drawLine(firstLine(session)))
        expect(session.canDraw).toBe(false)
        expect(session.gameState.activePlayerIds).toEqual([ALICE])
        await settled(session.removeHouse(F5))
        expect(session.gameState.actionCount).toBe(3)
        expect(session.gameState.activePlayerIds).toEqual([BOB])
        expect(session.gameState.board.houseAt(F5)).toBeUndefined()
        expect(session.gameState.board.buildings.length).toBeGreaterThanOrEqual(3)
    })

    it('previews what taking a house builds and settles, without taking it', async () => {
        const session = await aliceSession()
        const free = () => session.gameState.board.removableHouses().map(({ cell }) => cell)
        const names = (cells: readonly number[] = []) =>
            cells.map((cell) => TOWN.cellName(cell)).toSorted()
        const built = () => session.gameState.board.buildings.map(({ cell }) => cell)
        const before = { free: free(), built: built() }
        const preview = session.previewRemoval(F5)
        expect(names(preview?.built.map(({ cell }) => cell))).toEqual(['F4', 'F5', 'G5'])
        expect(free()).toEqual(before.free)
        expect(built()).toEqual(before.built)

        await settled(session.drawLine(firstLine(session)))
        await settled(session.drawLine(firstLine(session)))
        await settled(session.removeHouse(F5))
        const stillFree = free()
        const settledNow = before.free.filter((cell) => cell !== F5 && !stillFree.includes(cell))
        expect(settledNow.length).toBeGreaterThan(0)
        expect(names(preview?.settled.map(({ cell }) => cell))).toEqual(names(settledNow))
    })

    it('keeps a picked house until Undo, a line or another pick', async () => {
        const session = await aliceSession()
        session.pickHouse(F5)
        expect(session.pickedCell).toBe(F5)
        expect(session.hasLocalSelection).toBe(true)
        await session.undo()
        expect(session.pickedCell).toBeUndefined()
        expect(session.gameState.actionCount).toBe(0)

        const other = [...session.removableCells].find((cell) => cell !== F5)
        session.pickHouse(F5)
        session.pickHouse(other)
        expect(session.pickedCell).toBe(other)
        await settled(session.drawLine(firstLine(session)))
        expect(session.pickedCell).toBeUndefined()
        expect(session.hasLocalSelection).toBe(false)
    })

    it('ignores choices while a committed action still plays', async () => {
        const session = await aliceSession()
        const edge = firstLine(session)
        session.updatingVisibleState = true
        await session.drawLine(edge)
        await session.removeHouse(F5)
        session.updatingVisibleState = false
        expect(session.gameState.actionCount).toBe(0)
    })
})

describe('Undo', () => {
    it('takes back one line or house at a time', async () => {
        const session = await aliceSession()
        const edge = firstLine(session)
        await settled(session.drawLine(edge))
        await settled(session.removeHouse(F5))
        expect(session.gameState.actionCount).toBe(2)

        await settled(session.undo())
        expect(session.gameState.actionCount).toBe(1)
        expect(session.gameState.board.houseAt(F5)).toBeDefined()
        expect(session.turnLines).toEqual([edge])

        await settled(session.undo())
        expect(session.gameState.actionCount).toBe(0)
        expect(session.turnLines).toEqual([])
        expect(session.hasLocalSelection).toBe(false)
    })

    it('offers nothing while history shows an earlier step', async () => {
        const session = await aliceSession()
        await settled(session.drawLine(firstLine(session)))
        await settled(session.history.goToPreviousAction())
        expect(session.isViewingHistory).toBe(true)
        expect(session.drawableEdges.size).toBe(0)
        expect(session.removableCells.size).toBe(0)
    })
})
