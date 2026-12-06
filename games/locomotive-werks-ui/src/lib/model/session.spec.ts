import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import {
    ActionSource,
    GameEngine,
    GameStorage,
    PlayerStatus,
    assertExists,
    type Game,
    type GameAction,
    type GameConfig,
    type GameState,
    type HydratedGameState
} from '@tabletop/common'
import {
    BridgedContext,
    GameSession,
    createHarnessAppContext,
    type GameUiDefinition
} from '@tabletop/frontend-components'
import {
    ActionType,
    Definition,
    LocomotiveId,
    LwRuntime,
    MachineState,
    type LwGameState
} from '@tabletop/locomotive-werks'
import { UiDefinition } from '$lib/definitions/definition.js'
import { LwUiRuntime } from '$lib/definitions/runtime.js'
import { LwGameSession } from './session.svelte.js'

const SEATS = ['Dana', 'Rhys', 'Ann', 'Tovah'] as const

const HARNESS_DEFINITION: GameUiDefinition<GameState, HydratedGameState> = {
    info: UiDefinition.info,
    async runtime() {
        return {
            ...LwRuntime,
            sessionClass: GameSession,
            colorizer: LwUiRuntime.colorizer,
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

const engine = new GameEngine(LwRuntime)
const open: LwGameSession[] = []

afterEach(() => {
    for (const session of open.splice(0)) session.dispose()
    vi.restoreAllMocks()
})

type Table = { game: Game; state: LwGameState; actions: GameAction[] }

// A hotseat game, so the seat on screen is the one the state puts on the clock.
function startTable(config: GameConfig = {}): Table {
    const game: Game = {
        ...LwRuntime.initializer.initializeGame(
            {
                id: 'lw-session',
                typeId: Definition.info.id,
                ownerId: 'owner',
                seed: 11,
                config,
                players: SEATS.map((name) => ({
                    id: name.toLowerCase(),
                    name,
                    isHuman: true,
                    status: PlayerStatus.Joined
                }))
            },
            Definition
        ),
        hotseat: true
    }
    const { initialState } = engine.startGame(game, {
        masterSeed: '0123456789abcdef0123456789abcdef'
    })
    return { game, state: initialState, actions: [] }
}

// The player on the clock takes the action.
function act(table: Table, fields: Record<string, unknown> & { type: ActionType }): Table {
    const [playerId] = table.state.activePlayerIds
    assertExists(playerId, `Nobody acts in ${table.state.machineState}`)
    const result = engine.executeAction({
        action: {
            id: `a-${table.state.actionCount}`,
            gameId: table.state.gameId,
            source: ActionSource.User,
            playerId,
            ...fields
        },
        state: table.state,
        game: table.game
    })
    return {
        ...table,
        state: result.updatedState,
        actions: [...table.actions, ...result.processedActions]
    }
}

function passDevelopment(table: Table): Table {
    while (table.state.machineState === MachineState.Developing) {
        table = act(table, { type: ActionType.PassDevelopment })
    }
    return table
}

// Opens the table as a local game whose saves stay in flight until released, as on a slow
// connection: the session stays busy from an action until its save lands.
async function openSession(table: Table) {
    const appContext = createHarnessAppContext(HARNESS_DEFINITION)
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    appContext.gameService.saveGameLocally = () => held
    const session = new LwGameSession({
        gameService: appContext.gameService,
        bridgedContext: new BridgedContext({
            authorizationService: appContext.authorizationService,
            gameService: appContext.gameService,
            chatService: appContext.chatService,
            gameId: table.game.id
        }),
        notificationService: appContext.notificationService,
        chatService: appContext.chatService,
        api: appContext.api,
        runtime: LwUiRuntime,
        game: { ...table.game, storage: GameStorage.Local },
        state: table.state,
        actions: table.actions
    })
    open.push(session)
    flushSync()
    await session.waitForVisibleTransitionSettled()
    return { session, release }
}

function spyOnApply() {
    return vi.spyOn(GameSession.prototype, 'applyAction').mockResolvedValue()
}

describe('while a press is saving', () => {
    it('keeps the turn on show but takes no press, and takes presses again once it lands', async () => {
        const { session, release } = await openSession(
            passDevelopment(startTable({ buyAndShip: true }))
        )
        const seller = session.myPlayerId
        expect(session.expanding).toBe(true)
        expect(session.canAct).toBe(true)

        const saving = session.finishExpanding()
        expect(session.busy).toBe(true)
        // The press shows at once, as the turn's selling step, while its save is still held.
        await vi.waitFor(() => expect(session.gameState.machineState).toBe(MachineState.Shipping))
        expect(session.busy).toBe(true)
        expect(session.myPlayerId).toBe(seller)
        expect(session.canAct).toBe(false)
        expect(session.myLiveTurn).toBe(true)
        const [sale] = session.shipments
        assertExists(sale, 'The seller has a sale to make')

        session.toggleHold(sale.locomotiveId)
        session.setSaleAutoShip(true)
        expect(session.held).toEqual([])
        expect(session.saleAutoShip).toBe(false)
        expect(session.hasLocalSelection).toBe(false)
        const apply = spyOnApply()
        await session.ship(session.plannedShipments)
        await session.passDevelopment()
        await session.finishExpanding()
        expect(apply).not.toHaveBeenCalled()
        apply.mockRestore()

        release()
        await saving
        await session.waitForVisibleTransitionSettled()
        expect(session.busy).toBe(false)
        expect(session.canAct).toBe(true)
        session.toggleHold(sale.locomotiveId)
        expect(session.held).toEqual([sale.locomotiveId])
    })

    it('lets Undo take back no staged press', async () => {
        const { session } = await openSession(passDevelopment(startTable({ buyAndShip: true })))
        session.planStep({ locomotiveId: LocomotiveId.Passenger1 })
        expect(session.capacitySteps).toHaveLength(1)
        session.processingActions = true
        expect(session.canAct).toBe(false)
        await session.undo()
        expect(session.capacitySteps).toHaveLength(1)
        session.processingActions = false
        await session.undo()
        expect(session.capacitySteps).toHaveLength(0)
    })
})

describe('the chosen development', () => {
    it('names the locomotive whose Initial Orders die it rolls, and none when it rolls none', async () => {
        const table = startTable()
        const first = await openSession(table)
        first.session.chooseLocomotive(LocomotiveId.Fast1)
        expect(first.session.chosenRollsFor).toBe(LocomotiveId.Freight1)

        const { session } = await openSession(
            act(table, { type: ActionType.Develop, locomotiveId: LocomotiveId.Fast1 })
        )
        session.chooseLocomotive(LocomotiveId.Fast1)
        expect(session.chosenLocomotive).toBe(LocomotiveId.Fast1)
        expect(session.chosenRollsFor).toBeUndefined()
        session.chooseLocomotive(LocomotiveId.Freight1)
        expect(session.chosenRollsFor).toBe(LocomotiveId.Special1)
    })
})
