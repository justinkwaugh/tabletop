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
import { OrderMark } from '$lib/utils/sellingOrder.js'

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

describe('the development box', () => {
    // Dana develops first with $10: Fast I's die has moved to Existing Orders and Freight I holds
    // the Initial Orders die.
    function danaDevelops() {
        return edit(startTable({}, ['Dana', 'Rhys', 'Ann', 'Tovah']), (state) => {
            state.getPlayerState('dana').cash = 10
            const fast = state.space(LocomotiveId.Fast1)
            fast.existingOrders = [4, 2]
            fast.initialOrder = undefined
            state.space(LocomotiveId.Freight1).initialOrder = 3
        })
    }

    it('lists each locomotive the viewer may develop with its cost, greyed when they cannot afford it', async () => {
        const { session } = await openSession(danaDevelops())
        expect(session.myPlayerId).toBe('dana')
        expect(session.developLines).toEqual([
            { locomotiveId: LocomotiveId.Fast1, cost: 8, affordable: true },
            { locomotiveId: LocomotiveId.Freight1, cost: 12, affordable: false }
        ])
        session.chooseLocomotive(LocomotiveId.Freight1)
        expect(session.chosenLocomotive).toBeUndefined()
    })

    it('keeps the choice on show while the Develop saves', async () => {
        const { session, release } = await openSession(danaDevelops())
        session.chooseLocomotive(LocomotiveId.Fast1)
        const saving = session.develop(LocomotiveId.Fast1)
        flushSync()
        expect(session.busy).toBe(true)
        expect(session.chosenLocomotive).toBe(LocomotiveId.Fast1)
        release()
        await saving
    })
})

describe('the capacity box', () => {
    // Dana buys first with $10, owning Passenger I and Fast I with three units each.
    async function danaBuys(
        config: GameConfig = {},
        change: (state: HydratedLwGameState) => void = () => {}
    ) {
        const table = passDevelopment(
            edit(startTable(config, ['Dana', 'Rhys', 'Ann', 'Tovah']), (state) => {
                const dana = state.getPlayerState('dana')
                dana.cash = 10
                dana.requirePlant(LocomotiveId.Passenger1).units = 3
                dana.addPlant(LocomotiveId.Fast1, 3)
                for (const seat of ['rhys', 'ann', 'tovah']) state.getPlayerState(seat).cash = 7
                change(state)
            })
        )
        const { session } = await openSession(table)
        expect(session.expanding).toBe(true)
        expect(session.myPlayerId).toBe('dana')
        return session
    }

    const passenger = { locomotiveId: LocomotiveId.Passenger1 }
    const fast = { locomotiveId: LocomotiveId.Fast1 }
    const upgrade = { locomotiveId: LocomotiveId.Fast1, from: LocomotiveId.Passenger1 }

    it('offers a buy per werk and an upgrade per older werk into a newer one, at what a press costs', async () => {
        const session = await danaBuys()
        expect(session.buyOptions).toEqual([
            { step: passenger, cost: 2, possible: true },
            { step: fast, cost: 4, possible: true }
        ])
        expect(session.upgradeOptions).toEqual([{ step: upgrade, cost: 2, possible: true }])
    })

    it('reads the plan from the engine: the invoice, the balance and what may follow', async () => {
        const session = await danaBuys()
        session.planStep(passenger)
        session.planStep(fast)
        session.planStep(upgrade)
        expect(session.invoice).toEqual([
            { step: passenger, count: 1, cost: 2 },
            { step: fast, count: 1, cost: 4 },
            { step: upgrade, count: 1, cost: 2 }
        ])
        expect(session.plannedSpend).toBe(8)
        expect(session.plannedCash).toBe(2)
        expect(session.plannedUnits.get(LocomotiveId.Fast1)).toBe(5)
        expect(session.buyOptions.map((option) => option.possible)).toEqual([true, false])
        session.planStep(fast)
        expect(session.capacitySteps).toHaveLength(3)

        session.planStep(passenger)
        expect(session.invoice[0]).toEqual({ step: passenger, count: 2, cost: 4 })
        expect(session.plannedCash).toBe(0)
        expect(
            [...session.buyOptions, ...session.upgradeOptions].some((option) => option.possible)
        ).toBe(false)
    })

    it('under Buy and Ship keeps the turn on show when nothing can sell after buying, until Done · pass', async () => {
        const session = await danaBuys({ buyAndShip: true }, (state) => {
            state.space(LocomotiveId.Passenger1).existingOrders = []
        })
        const apply = spyOnApply()
        session.planStep(passenger)
        await session.finishExpanding()
        expect(apply).not.toHaveBeenCalled()
        expect(session.sellView).toBe(SellView.Pass)
        expect(session.plannedCash).toBe(8)
        expect(session.unsellable).toEqual([
            { locomotiveId: LocomotiveId.Passenger1, reason: NoSaleReason.NoOrders },
            { locomotiveId: LocomotiveId.Fast1, reason: NoSaleReason.NoOrders }
        ])
        await session.undo()
        expect(session.sellView).toBeUndefined()
        expect(session.capacitySteps).toHaveLength(1)

        await session.finishExpanding()
        await session.finishExpanding()
        expect(apply).toHaveBeenCalledOnce()
        expect(apply.mock.calls[0]?.[0]).toMatchObject({
            type: ActionType.ExpandCapacity,
            purchases: [{ locomotiveId: LocomotiveId.Passenger1, units: 1 }]
        })
    })

    it('under Buy and Ship sends the plan at once when something can sell', async () => {
        const session = await danaBuys({ buyAndShip: true })
        const apply = spyOnApply()
        await session.finishExpanding()
        expect(apply).toHaveBeenCalledOnce()
        expect(session.sellView).toBeUndefined()
    })
})

describe('the Player Order strip in Development and Capacity', () => {
    it('marks a seat that developed nothing and one passed over, the seat acting now, and one who passes', async () => {
        let table = edit(startTable({}, ['Rhys', 'Ann', 'Dana', 'Tovah']), (state) => {
            state.getPlayerState('ann').cash = 7
            state.getPlayerState('tovah').cash = 1
        })
        table = act(table, { type: ActionType.PassDevelopment })
        const { session } = await openSession(table)
        expect(session.myPlayerId).toBe('dana')
        expect(session.orderStrip.map((entry) => [entry.playerId, entry.mark])).toEqual([
            ['rhys', OrderMark.Passed],
            ['ann', OrderMark.Passed],
            ['dana', OrderMark.Now],
            ['tovah', OrderMark.Passes]
        ])
    })

    it('ticks a seat that took its turn in the phase, and marks the next seat with a turn ahead', async () => {
        let table = startTable({}, ['Rhys', 'Dana', 'Ann', 'Tovah'])
        table = act(table, { type: ActionType.Develop, locomotiveId: LocomotiveId.Fast1 })
        table = act(table, { type: ActionType.PassDevelopment })
        let { session } = await openSession(table)
        const marks = () =>
            Object.fromEntries(session.orderStrip.map((entry) => [entry.playerId, entry.mark]))
        expect(session.myPlayerId).toBe('ann')
        expect(marks()).toEqual({
            rhys: OrderMark.Done,
            dana: OrderMark.Passed,
            ann: OrderMark.Now,
            tovah: OrderMark.Next
        })
        table = passDevelopment(table)
        table = act(table, { type: ActionType.ExpandCapacity, purchases: [] })
        ;({ session } = await openSession(table))
        expect(session.expanding).toBe(true)
        expect(marks()).toMatchObject({ rhys: OrderMark.Done, dana: OrderMark.Now })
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
        expect(session.orderStrip.find((entry) => entry.playerId === 'dana')).toMatchObject({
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
