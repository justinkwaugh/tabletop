import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { flushSync } from 'svelte'
import {
    GameStorage,
    type AxialCoordinates,
    type Game,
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
    BirdColor,
    POINTS,
    VoloRuntime,
    type HydratedVoloGameState,
    type VoloGameState
} from '@tabletop/volo'
import { boardNotation } from '$lib/board/coordinates.js'
import { VoloGameColorizer } from '$lib/definitions/colorizer.js'
import { UiDefinition } from '$lib/definitions/definition.js'
import { VoloGameSession } from './session.svelte.js'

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

const runtime: GameUIRuntime<VoloGameState, HydratedVoloGameState> = {
    ...VoloRuntime,
    sessionClass: VoloGameSession,
    colorizer: new VoloGameColorizer(),
    gameUI
}

const definition: GameUiDefinition<GameState, HydratedGameState> = {
    info: UiDefinition.info,
    async runtime() {
        return { ...VoloRuntime, sessionClass: GameSession, colorizer: runtime.colorizer, gameUI }
    }
}

// Built from this file's path: the client build Vitest runs turns new URL(..., import.meta.url)
// into an asset lookup.
const SCENARIOS = join(dirname(fileURLToPath(import.meta.url)), '../../scenarios')

// A harness scenario with Alice (the harness user, yellow) to move.
function scenario(name: string) {
    const file = JSON.parse(readFileSync(join(SCENARIOS, `${name}.json`), 'utf8'))
    const game: Game = {
        ...file.game,
        storage: GameStorage.Local,
        players: file.game.players.map((player: { id: string }) => ({
            ...player,
            userId: player.id === ALICE ? HARNESS_USER : 'someone-else'
        }))
    }
    return { game, state: file.state as VoloGameState, actions: [] }
}

// Points by the names the board shows, A1 at the bottom of the left column.
const NOTATION = boardNotation(POINTS)
function at(name: string): AxialCoordinates {
    const coords = POINTS.find((point) => NOTATION.name(point) === name)
    if (coords === undefined) throw Error(`No point ${name}`)
    return coords
}
const names = (points: readonly AxialCoordinates[]) =>
    points.map((coords) => NOTATION.name(coords)).toSorted()

// The client build's window is Node's global, which has no events; the session's preferences
// listen for focus.
vi.stubGlobal('addEventListener', () => {})
vi.stubGlobal('removeEventListener', () => {})

const disposals: (() => void)[] = []
afterEach(() => {
    for (const dispose of disposals.splice(0)) dispose()
})

let current: VoloGameSession

async function aliceSession(name: string, { hotseat = false } = {}) {
    const prepared = scenario(name)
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
    const session = new VoloGameSession({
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

// Line of three: J6, K6 and L6 make the rules' line of three, which only flies whole. D2 flies
// alone to four points, L2 only to L5.
const LINE_START = at('J6')
const LINE_MIDDLE = at('K6')
const LINE_END = at('L6')
const LINE_FLIGHTS = ['B1', 'C2', 'D3', 'G8', 'H8']
const LONE = at('D2')
const LONE_FLIGHTS = ['J5', 'K5', 'L5', 'M4']
const ONE_WAY = at('L2')

// Cutting off: D10 flying to E11 walls blue's G11 into a region of its own.
const CUTTER = at('D10')
const CUT_LANDING = at('E11')

describe('Holding birds to fly', () => {
    it('holds the bird tapped, then the line to the far end tapped, with its flights', async () => {
        const session = await aliceSession('line-of-three')
        await session.choosePoint(LINE_START)
        expect(session.heldLine).toEqual([LINE_START])
        expect(session.destinations).toEqual([])
        expect(session.extensions).toEqual([LINE_END])

        await session.choosePoint(LINE_END)
        expect(names(session.heldLine)).toEqual(['J6', 'K6', 'L6'])
        expect(names(session.destinations.map((destination) => destination.mark))).toEqual(
            LINE_FLIGHTS
        )
    })

    it('shortens the line at a tap on its far end, and lets go at a tap on its first bird', async () => {
        const session = await aliceSession('line-of-three')
        await session.choosePoint(LINE_START)
        await session.choosePoint(LINE_END)

        await session.choosePoint(LINE_END)
        expect(session.heldLine).toEqual([LINE_START])

        await session.choosePoint(LINE_START)
        expect(session.heldLine).toEqual([])
        expect(session.hasLocalSelection).toBe(false)
    })

    it('holds nothing for a bird in the middle of a line', async () => {
        const session = await aliceSession('line-of-three')
        expect(session.flyable).not.toContainEqual(LINE_MIDDLE)
        await session.choosePoint(LINE_MIDDLE)
        expect(session.heldLine).toEqual([])
    })

    it('holds another bird in place of the held one', async () => {
        const session = await aliceSession('line-of-three')
        await session.choosePoint(LINE_START)
        await session.choosePoint(LONE)
        expect(session.heldLine).toEqual([LONE])
        expect(names(session.destinations.map((destination) => destination.mark))).toEqual(
            LONE_FLIGHTS
        )
    })

    it('offers no points to add a bird to while birds are held', async () => {
        const session = await aliceSession('line-of-three')
        expect(session.placements.length).toBeGreaterThan(0)
        await session.choosePoint(LONE)
        expect(session.placements).toEqual([])
        session.letGo()
        expect(session.heldLine).toEqual([])
        expect(session.placements.length).toBeGreaterThan(0)
    })
})

describe('Adding a bird', () => {
    it('adds one at a vacant point, and Undo takes it back with nothing held', async () => {
        const session = await aliceSession('line-of-three')
        const [point] = session.placements
        await settled(session.choosePoint(point))
        expect(session.gameState.actionCount).toBe(1)
        expect(session.gameState.board.birdAt(point)).toBeDefined()

        await settled(session.undo())
        expect(session.gameState.actionCount).toBe(0)
        expect(session.gameState.board.birdAt(point)).toBeUndefined()
        expect(session.hasLocalSelection).toBe(false)
    })
})

describe('Undo of a flight', () => {
    it('takes the flight back with its bird held again', async () => {
        const session = await aliceSession('line-of-three')
        await session.choosePoint(LONE)
        await settled(session.choosePoint(at('J5')))
        expect(session.gameState.actionCount).toBe(1)
        expect(session.heldLine).toEqual([])

        await settled(session.undo())
        expect(session.gameState.actionCount).toBe(0)
        expect(session.gameState.board.birdAt(LONE)).toBeDefined()
        expect(session.heldLine).toEqual([LONE])
        expect(names(session.destinations.map((destination) => destination.mark))).toEqual(
            LONE_FLIGHTS
        )
        expect(session.hasLocalSelection).toBe(true)
    })

    it('holds a whole line again', async () => {
        const session = await aliceSession('line-of-three')
        await session.choosePoint(LINE_START)
        await session.choosePoint(LINE_END)
        await settled(session.choosePoint(at('D3')))

        await settled(session.undo())
        expect(names(session.heldLine)).toEqual(['J6', 'K6', 'L6'])
        expect(session.destinations).toHaveLength(LINE_FLIGHTS.length)
    })

    it('then lets go of the birds without undoing any action', async () => {
        const session = await aliceSession('line-of-three')
        await session.choosePoint(LONE)
        await settled(session.choosePoint(at('J5')))
        await settled(session.undo())

        await settled(session.undo())
        expect(session.heldLine).toEqual([])
        expect(session.gameState.actionCount).toBe(0)
        expect(session.hasLocalSelection).toBe(false)
    })

    it('leaves a bird with only the one flight put down', async () => {
        const session = await aliceSession('line-of-three')
        await session.choosePoint(ONE_WAY)
        await settled(session.choosePoint(at('L5')))

        await settled(session.undo())
        expect(session.gameState.actionCount).toBe(0)
        expect(session.heldLine).toEqual([])
        expect(session.hasLocalSelection).toBe(false)
    })

    it('keeps its record through the Undo, which a host presents twice, until a move shows', async () => {
        const session = await aliceSession('line-of-three')
        await session.choosePoint(LONE)
        await settled(session.choosePoint(at('J5')))
        await settled(session.undo())
        expect(session.restagedFlight({ actionCount: 0 })).toBeDefined()

        await settled(session.choosePoint(at('J5')))
        expect(session.restagedFlight({ actionCount: 0 })).toBeUndefined()
    })

    it('holds nothing when history steps back over the flight', async () => {
        const session = await aliceSession('line-of-three')
        await session.choosePoint(LONE)
        await settled(session.choosePoint(at('J5')))

        await settled(session.history.goToPreviousAction())
        expect(session.isViewingHistory).toBe(true)
        expect(session.heldLine).toEqual([])
        expect(session.flyable).toEqual([])
        expect(session.placements).toEqual([])
    })
})

describe('Cutting the opponent off', () => {
    it('asks which region to keep, and clears blue from the others', async () => {
        const session = await aliceSession('cutting-off')
        await session.choosePoint(CUTTER)
        await settled(session.choosePoint(CUT_LANDING))
        expect(session.gameState.actionCount).toBe(1)
        expect(session.gameState.activePlayerIds).toEqual([ALICE])
        expect(session.canKeep).toBe(true)
        expect(session.regions.map(names).toSorted()).toEqual([['B7', 'G1', 'J2'], ['G11']])
        expect(session.flyable).toEqual([])
        expect(session.placements).toEqual([])

        // A tap on one of her own birds keeps nothing.
        await settled(session.choosePoint(CUT_LANDING))
        expect(session.gameState.actionCount).toBe(1)

        await settled(session.choosePoint(at('J2')))
        expect(session.gameState.actionCount).toBe(2)
        expect(session.gameState.board.birdAt(at('G11'))).toBeUndefined()
        expect(session.gameState.board.countOf(BirdColor.Blue)).toBe(3)
        expect(session.gameState.activePlayerIds).toEqual(['player-2'])
    })

    it('asks again after an Undo of the choice, and holds the flying bird after a second', async () => {
        const session = await aliceSession('cutting-off')
        await session.choosePoint(CUTTER)
        await settled(session.choosePoint(CUT_LANDING))
        await settled(session.choosePoint(at('J2')))

        await settled(session.undo())
        expect(session.gameState.actionCount).toBe(1)
        expect(session.canKeep).toBe(true)
        expect(session.heldLine).toEqual([])

        await settled(session.undo())
        expect(session.gameState.actionCount).toBe(0)
        expect(session.heldLine).toEqual([CUTTER])
        expect(session.destinations.map((destination) => destination.mark)).toContainEqual(
            CUT_LANDING
        )
    })
})

describe('A move playing', () => {
    it('ignores taps on its choices until the new state lands', async () => {
        const session = await aliceSession('line-of-three')
        session.updatingVisibleState = true
        await session.choosePoint(LONE)
        expect(session.heldLine).toEqual([])
        expect(session.hasLocalSelection).toBe(false)

        session.updatingVisibleState = false
        await session.choosePoint(LONE)
        expect(session.heldLine).toEqual([LONE])
        session.updatingVisibleState = true
        session.letGo()
        expect(session.heldLine).toEqual([LONE])
    })
})

describe('A choice belongs to its maker', () => {
    it("keeps a player's held birds from anyone else viewing, and back for them", async () => {
        const session = await aliceSession('line-of-three', { hotseat: true })
        await session.choosePoint(LONE)
        expect(session.hasLocalSelection).toBe(true)

        session.setViewingAsNonActivePlayer(true)
        expect(session.myPlayer?.id).not.toBe(ALICE)
        expect(session.hasLocalSelection).toBe(false)
        expect(session.heldLine).toEqual([])

        session.setViewingAsNonActivePlayer(false)
        expect(session.heldLine).toEqual([LONE])
    })

    it('restages only the flight the Undo takes back, and only for its maker', async () => {
        const session = await aliceSession('line-of-three', { hotseat: true })
        await session.choosePoint(LONE)
        await settled(session.choosePoint(at('J5')))
        const [flight] = session.actions
        session.willUndo(flight)
        expect(session.restagedFlight({ actionCount: 0 })).toBeDefined()
        // An Undo landing on another count takes back some other action.
        expect(session.restagedFlight({ actionCount: 1 })).toBeUndefined()

        session.setViewingAsNonActivePlayer(true)
        expect(session.restagedFlight({ actionCount: 0 })).toBeUndefined()
    })
})
