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
    NoSaleReason,
    type HydratedLwGameState,
    type LwGameState
} from '@tabletop/locomotive-werks'
import { UiDefinition } from '$lib/definitions/definition.js'
import { LwUiRuntime } from '$lib/definitions/runtime.js'
import { LwGameSession, SellView } from './session.svelte.js'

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

// A hotseat game, so the seat on screen is the one the state puts on the clock, in the given
// Player Order or a random one.
function startTable(config: GameConfig = {}, order?: (typeof SEATS)[number][]): Table {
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
        masterSeed: '0123456789abcdef0123456789abcdef',
        ...(order
            ? { startingPositions: { playerIds: order.map((name) => name.toLowerCase()) } }
            : {})
    })
    return { game, state: initialState, actions: [] }
}

function edit(table: Table, change: (state: HydratedLwGameState) => void): Table {
    const state = LwRuntime.hydrator.hydrateState(structuredClone(table.state))
    change(state)
    return { ...table, state: state.dehydrate() }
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

function toShipping(table: Table): Table {
    while (table.state.machineState !== MachineState.Shipping) {
        table = act(
            table,
            table.state.machineState === MachineState.Developing
                ? { type: ActionType.PassDevelopment }
                : { type: ActionType.ExpandCapacity, purchases: [] }
        )
    }
    return table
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

describe('the selling box', () => {
    // Rhys sells first. Viewed as the seats not on the clock, Dana is the viewer.
    async function watchRhysSell(change: (state: HydratedLwGameState) => void) {
        const table = toShipping(
            edit(startTable({}, ['Rhys', 'Dana', 'Ann', 'Tovah']), (state) => {
                state.space(LocomotiveId.Passenger1).existingOrders = [6, 5, 4]
                change(state)
            })
        )
        const { session } = await openSession(table)
        expect(session.sellerId).toBe('rhys')
        expect(session.sellView).toBe(SellView.Turn)
        session.setViewingAsNonActivePlayer(true)
        flushSync()
        expect(session.myPlayerId).toBe('dana')
        expect(session.myLiveTurn).toBe(false)
        return session
    }

    it('shows the sales the engine will make on your turn while someone else sells', async () => {
        const session = await watchRhysSell((state) => {
            state.getPlayerState('dana').autoShip = true
        })
        expect(session.sellView).toBe(SellView.Auto)
        expect(session.autoSales).toMatchObject([
            { locomotiveId: LocomotiveId.Passenger1, plan: { face: 6, units: 1 }, income: 1 }
        ])
        expect(session.sellingOrder.find((entry) => entry.playerId === 'dana')).toMatchObject({
            auto: true
        })
    })

    it('says why nothing can sell when the viewer has no turn left this Production', async () => {
        const session = await watchRhysSell((state) => {
            state.getPlayerState('dana').requirePlant(LocomotiveId.Passenger1).shipped = 1
        })
        expect(session.sellView).toBe(SellView.Nothing)
        expect(session.unsellable).toEqual([
            { locomotiveId: LocomotiveId.Passenger1, reason: NoSaleReason.AllSold }
        ])
    })

    it('leaves a viewer who still sells by hand to the waiting view', async () => {
        const session = await watchRhysSell(() => {})
        expect(session.sellView).toBeUndefined()
        expect(session.autoSales).toEqual([])
    })
})

describe('the round-end summary', () => {
    // Round 1 in the order Rhys, Ann, Tovah, Dana with $23, $25, $27 and $23: each pays $2, and
    // round 2 is Rhys, Dana (tied with Rhys on $21, kept behind him), Ann, Tovah.
    function endRoundOne(): Table {
        let table = edit(startTable({}, ['Rhys', 'Ann', 'Tovah', 'Dana']), (state) => {
            state.getPlayerState('rhys').cash = 23
            state.getPlayerState('ann').cash = 25
            state.getPlayerState('tovah').cash = 27
            state.getPlayerState('dana').cash = 23
        })
        while (LwRuntime.hydrator.hydrateState(table.state).round() < 2) {
            table = act(
                table,
                table.state.machineState === MachineState.Developing
                    ? { type: ActionType.PassDevelopment }
                    : table.state.machineState === MachineState.ExpandingCapacity
                      ? { type: ActionType.ExpandCapacity, purchases: [] }
                      : { type: ActionType.Ship, locomotiveIds: [] }
            )
        }
        return table
    }

    function fakeStorage(stored: Record<string, string> = {}) {
        vi.stubGlobal('localStorage', {
            getItem: (key: string) => stored[key] ?? null,
            setItem: (key: string, value: string) => {
                stored[key] = value
            }
        })
        return stored
    }

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('shows the round that ended to a seated viewer, the werks keeping its order until the press', async () => {
        fakeStorage()
        const { session } = await openSession(endRoundOne())
        expect(session.myPlayerId).toBe('rhys')
        expect(session.roundEnd?.round).toBe(1)
        expect(session.roundEnd?.taxes.toBank).toBe(8)
        expect(session.roundEnd?.taxes.order.map((place) => place.playerId)).toEqual([
            'rhys',
            'dana',
            'ann',
            'tovah'
        ])
        expect(session.roundEnd?.market.length).toBeGreaterThan(0)
        expect(session.werksOrder).toEqual(['rhys', 'ann', 'tovah', 'dana'])

        await session.acknowledgeRoundEnd()
        expect(session.roundEnd).toBeUndefined()
        expect(session.werksOrder).toEqual(['rhys', 'dana', 'ann', 'tovah'])
    })

    it('stands in front of the first player’s turn: nothing is offered on the board until the press', async () => {
        fakeStorage()
        const { session } = await openSession(endRoundOne())
        expect(session.isMyTurn).toBe(true)
        expect(session.gameState.machineState).toBe(MachineState.Developing)
        expect(session.myLiveTurn).toBe(false)
        expect(session.developTargets).toEqual([])

        await session.acknowledgeRoundEnd()
        expect(session.myLiveTurn).toBe(true)
        expect(session.developTargets.length).toBeGreaterThan(0)
    })

    it('tells the board how the werks move when the viewer presses on', async () => {
        fakeStorage()
        const { session } = await openSession(endRoundOne())
        const moves: { from: string[]; to: string[] }[] = []
        session.addWerksMoveListener((move) => moves.push(move))
        await session.acknowledgeRoundEnd()
        expect(moves).toEqual([
            { from: ['rhys', 'ann', 'tovah', 'dana'], to: ['rhys', 'dana', 'ann', 'tovah'] }
        ])
    })

    it('remembers the press per game and round, so reopening the game does not bring it back', async () => {
        const stored = fakeStorage()
        const table = endRoundOne()
        const first = await openSession(table)
        await first.session.acknowledgeRoundEnd()
        expect(Object.values(stored)).toEqual(['1'])
        first.session.dispose()

        const again = await openSession(table)
        expect(again.session.roundEnd).toBeUndefined()
        expect(again.session.werksOrder).toEqual(['rhys', 'dana', 'ann', 'tovah'])
    })

    it('comes back on reopening when the viewer never pressed on, whatever else storage holds', async () => {
        fakeStorage({ 'locomotive-werks:lw-session:rhys:roundEndSeen': 'not a round' })
        const { session } = await openSession(endRoundOne())
        expect(session.roundEnd?.round).toBe(1)
    })

    it('still shows and takes the press when browser storage throws', async () => {
        vi.stubGlobal('localStorage', {
            getItem: () => {
                throw new Error('blocked')
            },
            setItem: () => {
                throw new Error('blocked')
            }
        })
        const { session } = await openSession(endRoundOne())
        expect(session.roundEnd?.round).toBe(1)
        await session.acknowledgeRoundEnd()
        expect(session.roundEnd).toBeUndefined()
    })

    it('shows no summary in History View, where the werks follow the state shown', async () => {
        fakeStorage()
        const { session } = await openSession(endRoundOne())
        await session.history.goToPreviousAction()
        await session.history.goToPreviousAction()
        await session.waitForVisibleTransitionSettled()
        expect(session.isViewingHistory).toBe(true)
        expect(session.roundEnd).toBeUndefined()
        expect(session.werksOrder).toEqual(['rhys', 'ann', 'tovah', 'dana'])
    })
})
