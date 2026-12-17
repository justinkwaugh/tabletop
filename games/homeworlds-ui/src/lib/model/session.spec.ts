import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { flushSync } from 'svelte'
import {
    assert,
    defaultGameConfig,
    GameEngine,
    GameStorage,
    PlayerStatus,
    type Game,
    type GameAction,
    type GameState,
    type HydratedGameState
} from '@tabletop/common'
import {
    BridgedContext,
    GameSession,
    type TransitionKind,
    createHarnessAppContext,
    type GameUiDefinition
} from '@tabletop/frontend-components'
import type { GameUIRuntime } from '@tabletop/frontend-components/definition/gameUiDefinition'
import {
    Definition,
    HomeworldsInfo,
    HomeworldsRuntime,
    MachineState,
    pieceColor,
    pieceSize,
    PyramidColor,
    PyramidSize,
    type HomeworldsGameState,
    type HydratedHomeworldsGameState,
    FIRST_GAME_HOMEWORLDS,
    Setup
} from '@tabletop/homeworlds'
import { HomeworldsGameColorizer } from '$lib/definitions/colorizer.js'
import { UiDefinition } from '$lib/definitions/definition.js'
import { ShipPower } from './selection.js'
import { HomeworldsGameSession } from './session.svelte.js'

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

const runtime: GameUIRuntime<HomeworldsGameState, HydratedHomeworldsGameState> = {
    ...HomeworldsRuntime,
    sessionClass: HomeworldsGameSession,
    colorizer: new HomeworldsGameColorizer(),
    gameUI
}

const definition: GameUiDefinition<GameState, HydratedGameState> = {
    info: UiDefinition.info,
    async runtime() {
        return {
            ...HomeworldsRuntime,
            sessionClass: GameSession,
            colorizer: runtime.colorizer,
            gameUI
        }
    }
}

// Built from this file's path: the client build Vitest runs turns new URL(..., import.meta.url)
// into an asset lookup.
const SCENARIOS = join(dirname(fileURLToPath(import.meta.url)), '../../scenarios')

type Prepared = { game: Game; state: HomeworldsGameState; actions: GameAction[] }

// A harness scenario, with Alice, who is to play, as the harness user.
function scenario(name: string): Prepared {
    const prepared = JSON.parse(readFileSync(join(SCENARIOS, `${name}.json`), 'utf8'))
    return {
        game: {
            ...prepared.game,
            storage: GameStorage.Local,
            players: prepared.game.players.map((player: { id: string }) => ({
                ...player,
                userId: player.id === ALICE ? HARNESS_USER : 'someone-else'
            }))
        },
        state: prepared.state,
        actions: prepared.actions
    }
}

// A new game, before either homeworld is built, with Alice to build first; or, set up as a First
// Game, with both homeworlds built from the preset.
function newGame(setup?: Setup): Prepared {
    const game = HomeworldsRuntime.initializer.initializeGame(
        {
            id: 'homeworlds-session',
            typeId: 'homeworlds',
            ownerId: HARNESS_USER,
            storage: GameStorage.Local,
            seed: 5,
            config: {
                ...defaultGameConfig(HomeworldsInfo.configurator?.options ?? []),
                ...(setup ? { setup } : {})
            },
            players: [ALICE, BOB].map((id) => ({
                id,
                name: id,
                userId: id === ALICE ? HARNESS_USER : 'someone-else',
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
    const state = new GameEngine(HomeworldsRuntime).startGame(game, {
        startingPositions: { playerIds: [ALICE, BOB] }
    }).initialState
    return { game, state, actions: [] }
}

// The client build's window is Node's global, which has no events; the session's preferences
// listen for focus.
vi.stubGlobal('addEventListener', () => {})
vi.stubGlobal('removeEventListener', () => {})

const disposals: (() => void)[] = []
afterEach(() => {
    for (const dispose of disposals.splice(0)) dispose()
})

let current: HomeworldsGameSession

async function sessionFor({ game, state, actions }: Prepared) {
    const app = createHarnessAppContext(definition)
    vi.spyOn(app.gameService, 'saveGameLocally').mockResolvedValue(undefined)
    const bridgedContext = new BridgedContext({
        authorizationService: app.authorizationService,
        gameService: app.gameService,
        chatService: app.chatService,
        gameId: game.id
    })
    const session = new HomeworldsGameSession({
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

// An action or Undo has landed once the session has shown the state it leads to and history
// has let go of the step, on a timer.
async function settled(change?: Promise<unknown>) {
    await change
    await current.waitForVisibleTransitionSettled()
    await new Promise((resolve) => setTimeout(resolve))
}

// The action a tap starts is sent without being returned; wait for it to land.
async function landed(session: HomeworldsGameSession, count: number) {
    await vi.waitFor(() => expect(session.gameState.actionCount).toBe(count))
    await settled()
}

function shipOf(
    session: HomeworldsGameSession,
    ownerId: string,
    color: PyramidColor,
    size: PyramidSize
): number {
    for (const system of session.gameState.starMap.systems) {
        for (const ship of system.ships) {
            if (
                ship.ownerId === ownerId &&
                pieceColor(ship.piece) === color &&
                pieceSize(ship.piece) === size
            ) {
                return ship.piece
            }
        }
    }
    throw Error(`No ${size} ${color} ship of ${ownerId}`)
}

function systemOf(session: HomeworldsGameSession, ship: number): number {
    const system = session.gameState.starMap.systemOfShip(ship)
    if (system === undefined) throw Error(`Ship ${ship} is on the map`)
    return system.id
}

const kind = (color: PyramidColor, size: PyramidSize) => ({ color, size })

// Every power: Alice's Large green, at home with her Small yellow and Bob's Small green.
async function everyPower() {
    const session = await sessionFor(scenario('every-power'))
    const green = shipOf(session, ALICE, PyramidColor.Green, PyramidSize.Large)
    return { session, green }
}

describe('Choosing a ship', () => {
    it('offers every power of the ship chosen, in the prompt’s order', async () => {
        const { session, green } = await everyPower()
        expect(session.shipPowers.get(green)).toEqual([
            ShipPower.Travel,
            ShipPower.Build,
            ShipPower.Trade,
            ShipPower.Capture,
            ShipPower.Sacrifice
        ])
        session.selectShip(green)
        expect(session.selectedShip).toBe(green)
        expect(session.selectedPower).toBeUndefined()
        expect(session.selectedShipPowers).toHaveLength(5)
    })

    it("offers no ship of the opponent's", async () => {
        const { session } = await everyPower()
        const theirs = shipOf(session, BOB, PyramidColor.Green, PyramidSize.Small)
        expect(session.shipPowers.has(theirs)).toBe(false)
        session.selectShip(theirs)
        expect(session.selectedShip).toBeUndefined()
    })

    it('lets go of the ship when it is chosen again, or when the player taps off', async () => {
        const { session, green } = await everyPower()
        session.selectShip(green)
        session.selectShip(green)
        expect(session.selectedShip).toBeUndefined()

        session.selectShip(green)
        session.letGo()
        expect(session.selectedShip).toBeUndefined()
        expect(session.hasLocalSelection).toBe(false)
    })

    it('swaps to another ship, forgetting the power chosen for the first', async () => {
        const { session, green } = await everyPower()
        const yellow = shipOf(session, ALICE, PyramidColor.Yellow, PyramidSize.Small)
        session.selectShip(green)
        session.choosePower(ShipPower.Capture)
        session.selectShip(yellow)
        expect(session.selectedShip).toBe(yellow)
        expect(session.captureTargets.size).toBe(0)
    })

    it('marks the targets of the power chosen, and only those', async () => {
        const { session, green } = await everyPower()
        session.selectShip(green)
        expect(session.towerTargets.size).toBe(0)

        session.choosePower(ShipPower.Travel)
        expect(session.moveTargets.size).toBe(0)
        expect(session.discoverTargets.every((star) => star.size === PyramidSize.Large)).toBe(true)
        expect(session.discoverTargets.length).toBeGreaterThan(0)
        expect([...session.towerTargets.values()].every((role) => role === 'discover')).toBe(true)

        session.choosePower(ShipPower.Trade)
        expect(session.discoverTargets).toEqual([])
        expect(session.tradeTargets.toSorted()).toEqual(
            [PyramidColor.Red, PyramidColor.Yellow, PyramidColor.Blue].toSorted()
        )

        session.choosePower(ShipPower.Capture)
        expect([...session.captureTargets]).toEqual([
            shipOf(session, BOB, PyramidColor.Green, PyramidSize.Small)
        ])
    })

    it('takes back the power, then the ship, one Undo at a time without undoing an action', async () => {
        const { session, green } = await everyPower()
        session.selectShip(green)
        session.choosePower(ShipPower.Trade)

        await settled(session.undo())
        expect(session.selectedShip).toBe(green)
        expect(session.selectedPower).toBeUndefined()

        await settled(session.undo())
        expect(session.selectedShip).toBeUndefined()
        expect(session.gameState.actionCount).toBe(0)
    })
})

describe('Taking an action', () => {
    it('builds at once from the Build power, and clears the choice', async () => {
        const { session, green } = await everyPower()
        const home = systemOf(session, green)
        const before = session.gameState.starMap.systems.find((s) => s.id === home)!.ships.length
        session.selectShip(green)
        session.choosePower(ShipPower.Build)
        expect(session.choosing).toBe(false)
        await landed(session, 1)
        const system = session.gameState.starMap.systems.find((s) => s.id === home)!
        expect(system.ships).toHaveLength(before + 1)
        expect(session.selectedShip).toBeUndefined()
        expect(session.choosing).toBe(true)
    })

    it('discovers the star tapped in the Bank', async () => {
        const { session, green } = await everyPower()
        const systems = session.gameState.starMap.systems.length
        session.selectShip(green)
        session.choosePower(ShipPower.Travel)
        const [star] = session.discoverTargets
        session.tapTower(star!)
        await landed(session, 1)
        expect(session.gameState.starMap.systems).toHaveLength(systems + 1)
        expect(systemOf(session, green)).not.toBe(session.gameState.starMap.homeworldOf(ALICE)?.id)
    })

    it('trades for the colour tapped, keeping the size', async () => {
        const { session, green } = await everyPower()
        session.selectShip(green)
        session.choosePower(ShipPower.Trade)
        session.tapTower(kind(PyramidColor.Red, PyramidSize.Large))
        await landed(session, 1)
        expect(() => shipOf(session, ALICE, PyramidColor.Red, PyramidSize.Large)).not.toThrow()
        expect(() => shipOf(session, ALICE, PyramidColor.Green, PyramidSize.Large)).toThrow()
    })

    it('captures with the ship chosen, which the beam comes from', async () => {
        const { session, green } = await everyPower()
        const theirs = shipOf(session, BOB, PyramidColor.Green, PyramidSize.Small)
        session.selectShip(green)
        session.choosePower(ShipPower.Capture)
        session.capture(theirs)
        expect(session.capturedBy).toEqual({ target: theirs, ship: green })
        await landed(session, 1)
        const owner = session.gameState.starMap.systems
            .flatMap((system) => system.ships)
            .find((ship) => ship.piece === theirs)?.ownerId
        expect(owner).toBe(ALICE)
    })

    it('ignores every tap while a move is being shown', async () => {
        const { session, green } = await everyPower()
        session.updatingVisibleState = true
        session.selectShip(green)
        expect(session.selectedShip).toBeUndefined()
        session.updatingVisibleState = false
        session.selectShip(green)
        session.updatingVisibleState = true
        session.choosePower(ShipPower.Build)
        session.letGo()
        session.endTurn()
        session.updatingVisibleState = false
        expect(session.selectedShip).toBe(green)
        expect(session.gameState.actionCount).toBe(0)
    })

    it('offers nothing while history is viewed', async () => {
        const { session, green } = await everyPower()
        session.selectShip(green)
        session.choosePower(ShipPower.Build)
        await landed(session, 1)
        await settled(session.history.goToPreviousAction())
        expect(session.isViewingHistory).toBe(true)
        expect(session.shipPowers.size).toBe(0)
        expect(session.canEndTurn).toBe(false)
        session.selectShip(green)
        expect(session.selectedShip).toBeUndefined()
    })
})

describe('A sacrifice', () => {
    it('gives three actions of its colour, and builds at once with a ship that can only build', async () => {
        const { session, green } = await everyPower()
        const yellow = shipOf(session, ALICE, PyramidColor.Yellow, PyramidSize.Small)
        session.selectShip(green)
        session.choosePower(ShipPower.Sacrifice)
        await landed(session, 1)
        expect(session.gameState.machineState).toBe(MachineState.SacrificeActions)
        expect(session.sacrificeColor).toBe(PyramidColor.Green)
        expect(session.sacrificeLeft).toBe(3)
        expect(session.shipPowers.get(yellow)).toEqual([ShipPower.Build])

        session.selectShip(yellow)
        await landed(session, 2)
        expect(session.sacrificeLeft).toBe(2)
        expect(session.selectedShip).toBeUndefined()
    })
})

describe('A catastrophe', () => {
    it('is offered once a system is overpopulated, and clears its colour', async () => {
        const session = await sessionFor(scenario('catastrophe'))
        const colony = systemOf(
            session,
            shipOf(session, ALICE, PyramidColor.Green, PyramidSize.Small)
        )
        session.selectShip(shipOf(session, ALICE, PyramidColor.Green, PyramidSize.Small))
        session.choosePower(ShipPower.Build)
        await landed(session, 1)
        expect(session.canDeclare).toBe(true)
        expect(session.overpopulations).toEqual([{ systemId: colony, color: PyramidColor.Green }])

        session.declareCatastrophe(colony, PyramidColor.Red)
        expect(session.gameState.actionCount).toBe(1)
        session.declareCatastrophe(colony, PyramidColor.Green)
        await landed(session, 2)
        const ships = session.gameState.starMap.systems
            .flatMap((system) => system.ships)
            .map((ship) => pieceColor(ship.piece))
        expect(session.gameState.starMap.systems.some((system) => system.id === colony)).toBe(false)
        expect(ships.filter((color) => color === PyramidColor.Green).length).toBeGreaterThan(0)
    })

    it('then ends the turn, handing it to the opponent', async () => {
        const session = await sessionFor(scenario('catastrophe'))
        session.selectShip(shipOf(session, ALICE, PyramidColor.Green, PyramidSize.Small))
        session.choosePower(ShipPower.Build)
        await landed(session, 1)
        expect(session.canEndTurn).toBe(true)
        session.endTurn()
        await landed(session, 2)
        expect(session.isMyTurn).toBe(false)
        expect(session.gameState.activePlayerIds).toEqual([BOB])
    })
})

describe('Building a homeworld', () => {
    it('takes two stars, then a Large ship, and builds it from the Bank', async () => {
        const session = await sessionFor(newGame())
        expect(session.canCreateHomeworld).toBe(true)
        expect([...session.towerTargets.values()].every((role) => role === 'star')).toBe(true)

        session.tapTower(kind(PyramidColor.Yellow, PyramidSize.Large))
        session.tapTower(kind(PyramidColor.Blue, PyramidSize.Medium))
        expect(session.homeworldStars).toHaveLength(2)
        expect([...session.towerTargets.values()].every((role) => role === 'ship')).toBe(true)
        expect(session.homeworldReady).toBe(false)

        session.tapTower(kind(PyramidColor.Green, PyramidSize.Large))
        expect(session.homeworldReady).toBe(true)
        expect(session.towerTargets.size).toBe(0)
        const bank = session.gameState.starMap.bank().length
        expect(session.shownBank).toHaveLength(bank - 3)

        session.createHomeworld()
        await landed(session, 1)
        const home = session.gameState.starMap.systems.find(
            (system) => system.homeworldOf === ALICE
        )
        expect(home?.stars).toHaveLength(2)
        expect(home?.ships.map((ship) => pieceColor(ship.piece))).toEqual([PyramidColor.Green])
        expect(session.homeworldStars).toEqual([])
    })

    it('takes back the ship, then each star, one Undo at a time', async () => {
        const session = await sessionFor(newGame())
        session.tapTower(kind(PyramidColor.Yellow, PyramidSize.Large))
        session.tapTower(kind(PyramidColor.Blue, PyramidSize.Medium))
        session.tapTower(kind(PyramidColor.Green, PyramidSize.Large))

        await settled(session.undo())
        expect(session.homeworldShipColor).toBeUndefined()
        expect(session.homeworldStars).toHaveLength(2)
        await settled(session.undo())
        expect(session.homeworldStars).toEqual([kind(PyramidColor.Yellow, PyramidSize.Large)])
        await settled(session.undo())
        expect(session.homeworldStars).toEqual([])
        expect(session.hasLocalSelection).toBe(false)
    })

    it('warns of a small universe when both stars are one size', async () => {
        const session = await sessionFor(newGame())
        session.tapTower(kind(PyramidColor.Yellow, PyramidSize.Large))
        expect(session.smallUniverse).toBe(false)
        session.tapTower(kind(PyramidColor.Blue, PyramidSize.Large))
        expect(session.smallUniverse).toBe(true)
    })
})

describe('A choice in the making', () => {
    it('is let go by every new state shown, whatever brings it', async () => {
        const { session } = await everyPower()
        const keeps = (kind: TransitionKind) =>
            session.keepsLocalSelections({ kind, actions: [], intent: 'actions' })
        for (const kind of [
            'own-action',
            'other-action',
            'undo',
            'history',
            'reconciliation'
        ] as const) {
            expect(keeps(kind), kind).toBe(false)
        }
    })

    it('is let go when history is viewed, and not brought back on leaving it', async () => {
        const session = await sessionFor(scenario('sacrifice'))
        session.selectShip(shipOf(session, ALICE, PyramidColor.Yellow, PyramidSize.Large))
        session.choosePower(ShipPower.Sacrifice)
        await landed(session, 1)
        const green = shipOf(session, ALICE, PyramidColor.Green, PyramidSize.Large)
        session.selectShip(green)
        expect(session.selectedShip).toBe(green)

        await settled(session.history.goToPreviousAction())
        expect(session.hasLocalSelection).toBe(false)
        session.history.goToEnd()
        await settled()
        expect(session.isViewingHistory).toBe(false)
        expect(session.selectedShip).toBeUndefined()
    })
})

describe('A choice belongs to its maker', () => {
    it("keeps a player's chosen ship from anyone else viewing, and back for them", async () => {
        const prepared = scenario('every-power')
        const session = await sessionFor({
            ...prepared,
            game: { ...prepared.game, hotseat: true }
        })
        const green = shipOf(session, ALICE, PyramidColor.Green, PyramidSize.Large)
        session.selectShip(green)
        expect(session.hasLocalSelection).toBe(true)

        session.setViewingAsNonActivePlayer(true)
        expect(session.myPlayer?.id).toBe(BOB)
        expect(session.selectedShip).toBeUndefined()
        expect(session.hasLocalSelection).toBe(false)

        session.setViewingAsNonActivePlayer(false)
        expect(session.selectedShip).toBe(green)
    })
})

describe("The draw token's home stars", () => {
    it('are the First Game preset for each seat, though a catastrophe has taken one', async () => {
        const prepared = newGame(Setup.FirstGame)
        const home = prepared.state.starMap.systems.find((system) => system.homeworldOf === ALICE)
        assert(home !== undefined, 'Alice has a homeworld')
        home.stars = home.stars.slice(1)
        const session = await sessionFor(prepared)
        const seats = session.gameState.turnManager.turnOrder
        for (const playerId of [ALICE, BOB]) {
            expect(session.homeStarsOf(playerId)).toEqual(
                FIRST_GAME_HOMEWORLDS[seats.indexOf(playerId)]?.stars
            )
        }
    })
})
