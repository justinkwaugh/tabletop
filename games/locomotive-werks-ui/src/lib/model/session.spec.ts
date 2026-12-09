import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import {
    ActionSource,
    Color,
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
    PhaseName,
    isPayTaxes,
    type HydratedLwGameState,
    type LwGameState
} from '@tabletop/locomotive-werks'
import { UiDefinition } from '$lib/definitions/definition.js'
import { LwUiRuntime } from '$lib/definitions/runtime.js'
import { LwGameSession, SellView } from './session.svelte.js'
import { turnLines, type HistoryLine } from '$lib/utils/describeAction.js'
import { kindColor } from '$lib/utils/locomotives.js'
import { OrderMark } from '$lib/utils/sellingOrder.js'
import { UndoBlock } from '$lib/utils/undoBlock.js'
import { WaitingFor, waitingLines } from '$lib/utils/waiting.js'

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

describe('the colour-blind kind colours and shapes', () => {
    it('follow the viewer’s site preference, on and off, with no preference of the game’s own', async () => {
        const { session } = await openSession(startTable())
        const passenger = () => kindColor(LocomotiveId.Passenger1, session.kindPalette)
        expect(session.colors.colorBlind).toBe(false)
        expect(session.colorBlind).toBe(false)
        expect(passenger()).toBe('#72be62')

        session.colors.setPreferencePreview({
            preferredColorsEnabled: false,
            colorBlindPalette: true
        })
        expect(session.colors.colorBlind).toBe(true)
        expect(session.colorBlind).toBe(true)
        expect(passenger()).toBe('#009e73')

        session.colors.setPreferencePreview({
            preferredColorsEnabled: false,
            colorBlindPalette: false
        })
        expect(session.colorBlind).toBe(false)
        expect(passenger()).toBe('#72be62')

        expect(UiDefinition.info.preferences).toBeUndefined()
    })
})

describe('the seats’ colours', () => {
    it('draw the Pink seat white with a dark edge under the site’s colour-blind palette, and every other seat as the site paints it', async () => {
        const table = edit(startTable(), (state) => {
            const [first] = state.players
            assertExists(first, 'No seats')
            const pink = state.players.find((player) => player.color === Color.Pink)
            if (pink) pink.color = first.color
            first.color = Color.Pink
        })
        const { session } = await openSession(table)
        const [pinkSeat, ...otherSeats] = table.state.players.map((player) => player.playerId)
        assertExists(pinkSeat, 'No seats')
        const asTheSitePaints = (playerId: string) => ({
            fill: session.colors.getPlayerUiColor(playerId),
            ink: session.colors.getPlayerTextColorValue(playerId)
        })

        expect(session.seatPaint(pinkSeat)).toEqual({ fill: '#d7709f', ink: '#2a1020' })

        session.colors.setPreferencePreview({
            preferredColorsEnabled: false,
            colorBlindPalette: true
        })
        expect(session.colors.getPlayerUiColor(pinkSeat)).toBe('#56B4E9')
        expect(session.seatPaint(pinkSeat)).toEqual({
            fill: '#ffffff',
            ink: '#232d36',
            edge: '#232d36'
        })
        expect(otherSeats).toHaveLength(SEATS.length - 1)
        for (const playerId of otherSeats) {
            expect(session.seatPaint(playerId)).toEqual(asTheSitePaints(playerId))
        }

        session.colors.setPreferencePreview({
            preferredColorsEnabled: false,
            colorBlindPalette: false
        })
        expect(session.seatPaint(pinkSeat)).toEqual({ fill: '#d7709f', ink: '#2a1020' })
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

    it('names the cheapest locomotive just out of reach and how far short the viewer is', async () => {
        const { session } = await openSession(danaDevelops())
        expect(session.developShort).toEqual({
            locomotiveId: LocomotiveId.Freight1,
            cost: 12,
            short: 2
        })
        const rich = await openSession(
            edit(danaDevelops(), (state) => (state.getPlayerState('dana').cash = 40))
        )
        expect(rich.session.developShort).toBeUndefined()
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

    it('upgrades in two presses on the board: the werk to move from, then the werk to move into; Undo takes back the pick alone', async () => {
        const session = await danaBuys()
        expect(session.upgradeSources).toEqual([LocomotiveId.Passenger1])
        session.pickUpgradeFrom(LocomotiveId.Fast1)
        expect(session.upgradeFrom).toBeUndefined()
        session.pickUpgradeFrom(LocomotiveId.Passenger1)
        expect(session.upgradeFrom).toBe(LocomotiveId.Passenger1)
        expect(session.upgradeTargets).toEqual([{ step: upgrade, cost: 2, possible: true }])
        session.cancelUpgrade()
        expect(session.upgradeFrom).toBeUndefined()
        expect(session.capacitySteps).toEqual([])

        session.pickUpgradeFrom(LocomotiveId.Passenger1)
        session.planStep(upgrade)
        expect(session.capacitySteps).toEqual([upgrade])
        expect(session.upgradeFrom).toBeUndefined()
        expect(session.upgradeTargets).toEqual([])

        // Undo takes back the pick alone: the plan stays, and no Action is undone.
        const undoAction = vi
            .spyOn(GameSession.prototype, 'undoCommittedAction')
            .mockResolvedValue()
        session.pickUpgradeFrom(LocomotiveId.Passenger1)
        expect(session.undoButton).toEqual({ live: true })
        await session.undo()
        expect(session.upgradeFrom).toBeUndefined()
        expect(session.capacitySteps).toEqual([upgrade])
        expect(undoAction).not.toHaveBeenCalled()
        await session.undo()
        expect(session.capacitySteps).toEqual([])
        expect(undoAction).not.toHaveBeenCalled()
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
    it('marks a seat that developed nothing passed and one passed over skipped, the seat acting now, and one who passes', async () => {
        let table = edit(startTable({}, ['Rhys', 'Ann', 'Dana', 'Tovah']), (state) => {
            state.getPlayerState('ann').cash = 7
            state.getPlayerState('tovah').cash = 1
        })
        table = act(table, { type: ActionType.PassDevelopment })
        const { session } = await openSession(table)
        expect(session.myPlayerId).toBe('dana')
        expect(session.orderStrip.map((entry) => [entry.playerId, entry.mark])).toEqual([
            ['rhys', OrderMark.Passed],
            ['ann', OrderMark.Skipped],
            ['dana', OrderMark.Now],
            ['tovah', OrderMark.Passes]
        ])
    })

    it('ticks a seat that developed or bought, says which, and marks the next seat with a turn ahead', async () => {
        let table = startTable({}, ['Rhys', 'Dana', 'Ann', 'Tovah'])
        table = act(table, { type: ActionType.Develop, locomotiveId: LocomotiveId.Fast1 })
        table = act(table, { type: ActionType.PassDevelopment })
        let { session } = await openSession(table)
        const marks = () =>
            Object.fromEntries(session.orderStrip.map((entry) => [entry.playerId, entry.mark]))
        expect(session.myPlayerId).toBe('ann')
        expect(marks()).toEqual({
            rhys: OrderMark.Developed,
            dana: OrderMark.Passed,
            ann: OrderMark.Now,
            tovah: OrderMark.Next
        })
        table = passDevelopment(table)
        table = act(table, {
            type: ActionType.ExpandCapacity,
            purchases: [{ locomotiveId: LocomotiveId.Passenger1, units: 1 }]
        })
        table = act(table, { type: ActionType.ExpandCapacity, purchases: [] })
        ;({ session } = await openSession(table))
        expect(session.expanding).toBe(true)
        expect(marks()).toMatchObject({
            rhys: OrderMark.Bought,
            dana: OrderMark.Passed,
            ann: OrderMark.Now
        })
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

    it('keeps the live game’s summary when the viewer presses past it in an exploration, and the live press still hides it', async () => {
        const stored = fakeStorage()
        const { session } = await openSession(endRoundOne())
        const liveId = session.game.id

        await session.startExploring()
        flushSync()
        await session.waitForVisibleTransitionSettled()
        expect(session.isExploring).toBe(true)
        expect(session.busy).toBe(false)
        expect(session.game.id).not.toBe(liveId)
        expect(session.roundEnd?.round).toBe(1)
        await session.acknowledgeRoundEnd()
        expect(session.roundEnd).toBeUndefined()

        session.explorations.endExploring()
        flushSync()
        await session.waitForVisibleTransitionSettled()
        expect(session.isExploring).toBe(false)
        expect(session.game.id).toBe(liveId)
        expect(session.roundEnd?.round).toBe(1)
        expect(Object.keys(stored)).not.toContain(`locomotive-werks:${liveId}:rhys:roundEndSeen`)

        await session.acknowledgeRoundEnd()
        expect(session.roundEnd).toBeUndefined()
        expect(stored[`locomotive-werks:${liveId}:rhys:roundEndSeen`]).toBe('1')
    })

    it('carries the live press into an exploration started after it, writing nothing for the exploration', async () => {
        const stored = fakeStorage()
        const { session } = await openSession(endRoundOne())
        const liveId = session.game.id
        await session.acknowledgeRoundEnd()
        expect(session.roundEnd).toBeUndefined()

        await session.startExploring()
        flushSync()
        await session.waitForVisibleTransitionSettled()
        expect(session.isExploring).toBe(true)
        expect(session.game.id).not.toBe(liveId)
        expect(session.roundEnd).toBeUndefined()
        expect(session.myLiveTurn).toBe(true)
        expect(Object.keys(stored)).toEqual([`locomotive-werks:${liveId}:rhys:roundEndSeen`])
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

describe('the waiting box', () => {
    // Viewed as the seats not on the clock, Dana is the viewer.
    async function watch(table: Table) {
        const { session } = await openSession(table)
        session.setViewingAsNonActivePlayer(true)
        flushSync()
        expect(session.myPlayerId).toBe('dana')
        expect(session.myLiveTurn).toBe(false)
        return session
    }

    const text = (line: HistoryLine) =>
        line.text.map((part) => (typeof part === 'string' ? part : '■')).join(' ')
    const lines = (session: LwGameSession) =>
        (session.waiting?.moves ?? []).map((move) => [move.playerId, waitingLines(move).map(text)])

    // Ann develops Fast I; Tovah can afford nothing and is passed over; Rhys is developing.
    function rhysDevelops(): Table {
        const table = edit(startTable({}, ['Ann', 'Tovah', 'Rhys', 'Dana']), (state) => {
            state.getPlayerState('ann').cash = 10
            state.getPlayerState('tovah').cash = 1
            state.getPlayerState('rhys').cash = 9
            state.getPlayerState('dana').cash = 12
        })
        return act(table, { type: ActionType.Develop, locomotiveId: LocomotiveId.Fast1 })
    }

    it('in Development names the seat developing, lists each earlier seat’s confirmed move in History’s words, and previews the viewer’s options as they stand', async () => {
        const session = await watch(rhysDevelops())
        expect(session.waiting).toMatchObject({
            actorId: 'rhys',
            phase: PhaseName.Development,
            doing: WaitingFor.Developing,
            place: { next: true, seat: 4 },
            passes: false,
            asItStands: { options: true, sales: false },
            preview: {
                develop: [
                    { locomotiveId: LocomotiveId.Fast1, cost: 8 },
                    { locomotiveId: LocomotiveId.Freight1, cost: 12 }
                ],
                buys: [],
                sales: []
            }
        })
        expect(lines(session)).toEqual([
            ['ann', ['Developed ■', 'New Initial Orders ■ ■']],
            ['tovah', ["Skipped: can't afford"]]
        ])
        expect(session.orderStrip.map((entry) => entry.mark)).toEqual([
            OrderMark.Developed,
            OrderMark.Skipped,
            OrderMark.Now,
            OrderMark.Next
        ])
    })

    it('in Capacity previews what the viewer can buy and the cheapest upgrade, with nothing as it stands', async () => {
        let table = passDevelopment(
            edit(startTable({}, ['Ann', 'Tovah', 'Rhys', 'Dana']), (state) => {
                for (const seat of ['ann', 'tovah', 'rhys']) state.getPlayerState(seat).cash = 7
                const dana = state.getPlayerState('dana')
                dana.cash = 5
                dana.addPlant(LocomotiveId.Fast1, 2)
                dana.addPlant(LocomotiveId.Freight1, 1)
            })
        )
        table = act(table, {
            type: ActionType.ExpandCapacity,
            purchases: [{ locomotiveId: LocomotiveId.Passenger1, units: 1 }]
        })
        table = act(table, { type: ActionType.ExpandCapacity, purchases: [] })
        const session = await watch(table)
        expect(session.waiting).toMatchObject({
            actorId: 'rhys',
            phase: PhaseName.ProductionCapacity,
            doing: WaitingFor.BuyingCapacity,
            place: { next: true, seat: 4 },
            asItStands: { options: false, sales: false },
            preview: {
                develop: [],
                buys: [
                    { locomotiveId: LocomotiveId.Passenger1, cost: 2 },
                    { locomotiveId: LocomotiveId.Fast1, cost: 4 }
                ],
                upgradeFrom: 2,
                sales: []
            }
        })
        expect(lines(session)).toEqual([
            ['ann', ['Bought 1 ■']],
            ['tovah', ['Passed']]
        ])
        expect(session.orderStrip.map((entry) => entry.mark)).toEqual([
            OrderMark.Bought,
            OrderMark.Passed,
            OrderMark.Now,
            OrderMark.Next
        ])
    })

    it('under Buy and Ship lists the seller’s buying once it is confirmed and previews the viewer’s sales as they stand', async () => {
        let table = passDevelopment(
            edit(startTable({ buyAndShip: true }, ['Rhys', 'Ann', 'Dana', 'Tovah']), (state) => {
                state.space(LocomotiveId.Passenger1).existingOrders = [6, 5, 4, 2]
                for (const seat of ['rhys', 'ann', 'dana', 'tovah']) {
                    state.getPlayerState(seat).cash = 8
                }
            })
        )
        table = act(table, {
            type: ActionType.ExpandCapacity,
            purchases: [{ locomotiveId: LocomotiveId.Passenger1, units: 2 }]
        })
        table = act(table, { type: ActionType.Ship, locomotiveIds: [LocomotiveId.Passenger1] })
        table = act(table, {
            type: ActionType.ExpandCapacity,
            purchases: [{ locomotiveId: LocomotiveId.Passenger1, units: 1 }]
        })
        expect(table.state.machineState).toBe(MachineState.Shipping)
        const session = await watch(table)
        expect(session.waiting).toMatchObject({
            actorId: 'ann',
            phase: PhaseName.CapacityAndFirstShipment,
            doing: WaitingFor.FirstSale,
            place: { next: true, seat: 3 },
            asItStands: { options: false, sales: true },
            preview: {
                buys: [{ locomotiveId: LocomotiveId.Passenger1, cost: 2 }],
                sales: [{ locomotiveId: LocomotiveId.Passenger1 }]
            }
        })
        expect(session.waiting?.moves.map((move) => move.playerId)).toEqual(['rhys', 'ann'])
        expect(lines(session)[1]).toEqual(['ann', ['Bought 1 ■']])
    })

    // Under Buy and Ship Rhys buys nothing and, with no orders out, has nothing to sell.
    it('says Passed for a seat that chose nothing, where History says what it did not do', async () => {
        const session = await watch(
            act(
                passDevelopment(
                    edit(
                        startTable({ buyAndShip: true }, ['Rhys', 'Ann', 'Dana', 'Tovah']),
                        (state) => {
                            state.space(LocomotiveId.Passenger1).existingOrders = []
                            for (const seat of ['rhys', 'ann', 'dana', 'tovah']) {
                                state.getPlayerState(seat).cash = 8
                            }
                        }
                    )
                ),
                { type: ActionType.ExpandCapacity, purchases: [] }
            )
        )
        expect(session.waiting).toMatchObject({ actorId: 'ann', doing: WaitingFor.BuyingCapacity })
        const [move] = session.waiting?.moves ?? []
        expect(turnLines(move).map(text)).toEqual(['Bought nothing ■ Nothing to sell'])
        expect(lines(session)).toEqual([['rhys', ['Passed']]])
        expect(waitingLines(move)).toEqual([{ text: ['Passed'], quiet: true }])
    })

    it('gives the viewer’s place in Player Order, and no turn left once they have played or while the engine would pass them over', async () => {
        const allOn12 = (state: HydratedLwGameState) => {
            for (const seat of ['rhys', 'ann', 'tovah', 'dana']) {
                state.getPlayerState(seat).cash = 12
            }
        }
        let session = await watch(edit(startTable({}, ['Rhys', 'Ann', 'Tovah', 'Dana']), allOn12))
        expect(session.waiting).toMatchObject({
            actorId: 'rhys',
            place: { next: false, seat: 4 },
            passes: false
        })
        expect(session.waiting?.moves).toEqual([])

        session = await watch(
            act(edit(startTable({}, ['Dana', 'Rhys', 'Ann', 'Tovah']), allOn12), {
                type: ActionType.PassDevelopment
            })
        )
        expect(session.waiting).toMatchObject({ actorId: 'rhys', passes: false })
        expect(session.waiting?.place).toBeUndefined()
        expect(lines(session)).toEqual([['dana', ['Passed']]])

        session = await watch(
            edit(startTable({}, ['Rhys', 'Dana', 'Ann', 'Tovah']), (state) => {
                allOn12(state)
                state.getPlayerState('dana').cash = 1
            })
        )
        expect(session.waiting).toMatchObject({
            actorId: 'rhys',
            passes: true,
            asItStands: { options: false }
        })
        expect(session.waiting?.place).toBeUndefined()
    })

    it('is not shown while someone sells in Production, nor in History View', async () => {
        const selling = toShipping(
            edit(startTable({}, ['Rhys', 'Dana', 'Ann', 'Tovah']), (state) => {
                state.space(LocomotiveId.Passenger1).existingOrders = [6, 5, 4]
            })
        )
        const session = await watch(selling)
        expect(session.sellView).toBeUndefined()
        expect(session.waiting).toBeUndefined()

        const developing = await watch(rhysDevelops())
        expect(developing.waiting).toBeDefined()
        await developing.history.goToPreviousAction()
        await developing.waitForVisibleTransitionSettled()
        expect(developing.waiting).toBeUndefined()
    })
})

describe('UNDO', () => {
    it('stays live while it reaches a move, and greys with no reason while a press saves', async () => {
        let table = passDevelopment(startTable({}, ['Rhys', 'Ann', 'Tovah', 'Dana']))
        table = act(table, { type: ActionType.ExpandCapacity, purchases: [] })
        const { session, release } = await openSession(table)
        expect(session.undoButton).toEqual({ live: true })
        const saving = session.finishExpanding()
        expect(session.busy).toBe(true)
        expect(session.undoButton).toEqual({ live: false })
        release()
        await saving
    })

    it('greys with die rolled once a Develop has rolled a die and nothing since can be undone', async () => {
        let table = edit(startTable({}, ['Rhys', 'Ann', 'Tovah', 'Dana']), (state) => {
            state.getPlayerState('rhys').cash = 12
            for (const seat of ['ann', 'tovah', 'dana']) state.getPlayerState(seat).cash = 1
        })
        table = act(table, { type: ActionType.Develop, locomotiveId: LocomotiveId.Fast1 })
        expect(table.actions.at(-1)?.revealsInfo).toBe(true)
        expect(table.state.machineState).toBe(MachineState.ExpandingCapacity)
        const { session } = await openSession(table)
        expect(session.undoableAction).toBeUndefined()
        expect(session.undoButton).toEqual({ live: false, block: UndoBlock.DieRolled })
        session.planStep({ locomotiveId: LocomotiveId.Passenger1 })
        expect(session.undoButton).toEqual({ live: true })
    })

    it('greys with new round once Market Demands have rolled', async () => {
        let table = edit(startTable({}, ['Rhys', 'Ann', 'Tovah', 'Dana']), (state) => {
            state.space(LocomotiveId.Passenger1).existingOrders = [1]
        })
        while (LwRuntime.hydrator.hydrateState(table.state).round() < 2) {
            table = act(
                table,
                table.state.machineState === MachineState.Developing
                    ? { type: ActionType.PassDevelopment }
                    : table.state.machineState === MachineState.ExpandingCapacity
                      ? { type: ActionType.ExpandCapacity, purchases: [] }
                      : { type: ActionType.Ship, locomotiveIds: [LocomotiveId.Passenger1] }
            )
        }
        expect(table.actions.findLast((action) => action.revealsInfo)?.type).toBe(
            ActionType.AdjustMarket
        )
        const { session } = await openSession(table)
        expect(session.undoableAction).toBeUndefined()
        expect(session.undoButton).toEqual({ live: false, block: UndoBlock.NewRound })
    })

    it('greys with others played for a seat whose move this round another seat has played after', async () => {
        let table = passDevelopment(startTable({}, ['Dana', 'Rhys', 'Ann', 'Tovah']))
        table = act(table, { type: ActionType.ExpandCapacity, purchases: [] })
        table = act(table, { type: ActionType.ExpandCapacity, purchases: [] })
        const { session } = await openSession(table)
        expect(session.undoButton).toEqual({ live: true })
        session.setViewingAsNonActivePlayer(true)
        flushSync()
        expect(session.myPlayerId).toBe('dana')
        expect(session.undoableAction).toBeUndefined()
        expect(session.undoButton).toEqual({ live: false, block: UndoBlock.OthersPlayed })
    })

    it('is not shown to a waiting seat whose last move was in an earlier round', async () => {
        let table = startTable({}, ['Dana', 'Rhys', 'Ann', 'Tovah'])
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
        const { session } = await openSession(table)
        session.setViewingAsNonActivePlayer(true)
        flushSync()
        expect(session.isMyTurn).toBe(false)
        expect(session.myPlayerId).not.toBe(table.state.activePlayerIds[0])
        expect(session.undoButton).toBeUndefined()
    })
})

describe('the game-over summary', () => {
    type Seat = (typeof SEATS)[number]

    function setCash(table: Table, cash: Record<Seat, number>): Table {
        return edit(table, (state) => {
            for (const name of SEATS) state.getPlayerState(name.toLowerCase()).cash = cash[name]
        })
    }

    // Plays the round on show to its end, every seat passing, so cash moves only by taxes.
    function playRound(table: Table): Table {
        const round = LwRuntime.hydrator.hydrateState(table.state).round()
        while (
            !table.state.result &&
            LwRuntime.hydrator.hydrateState(table.state).round() === round
        ) {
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

    // Round 1 from $40, $50, $60 and $70, then round 2 from the given cash.
    function endInRoundTwo(last: Record<Seat, number>): Table {
        const first = playRound(
            setCash(startTable({}, ['Dana', 'Rhys', 'Tovah', 'Ann']), {
                Dana: 40,
                Rhys: 50,
                Ann: 60,
                Tovah: 70
            })
        )
        return playRound(setCash(first, last))
    }

    const TOVAH_WINS = { Dana: 289, Rhys: 277, Tovah: 352, Ann: 295 }

    it('reads the final taxes, the standings and each player’s cash after taxes, round by round', async () => {
        const { session } = await openSession(endInRoundTwo(TOVAH_WINS))
        const over = session.gameOver
        expect(session.gameState.result).toBeDefined()
        expect(session.roundEnd).toBeUndefined()
        expect(over?.round).toBe(2)
        expect(over?.taxes.lines.map((line) => [line.playerId, line.cash, line.after])).toEqual([
            ['dana', 289, 261],
            ['rhys', 277, 250],
            ['ann', 295, 266],
            ['tovah', 352, 317]
        ])
        expect(over?.standings.map((place) => [place.playerId, place.place, place.winner])).toEqual(
            [
                ['tovah', 1, true],
                ['ann', 2, false],
                ['dana', 3, false],
                ['rhys', 4, false]
            ]
        )
        expect(over?.cashByRound).toEqual([
            { playerId: 'tovah', cash: [63, 317] },
            { playerId: 'ann', cash: [54, 266] },
            { playerId: 'dana', cash: [36, 261] },
            { playerId: 'rhys', cash: [45, 250] }
        ])
    })

    it('ends every line of cash by round on the player’s final cash after taxes', async () => {
        const { session } = await openSession(endInRoundTwo(TOVAH_WINS))
        const lines = session.gameOver?.cashByRound ?? []
        expect(lines).toHaveLength(4)
        for (const line of lines) {
            expect(line.cash).toHaveLength(2)
            expect(line.cash.at(-1)).toBe(session.gameState.getPlayerState(line.playerId).cash)
        }
    })

    it('marks both tied winners, sharing first place', async () => {
        const { session } = await openSession(
            endInRoundTwo({ Dana: 53, Rhys: 359, Tovah: 231, Ann: 360 })
        )
        expect(
            session.gameOver?.standings.map((place) => [place.playerId, place.place, place.winner])
        ).toEqual([
            ['rhys', 1, true],
            ['ann', 1, true],
            ['tovah', 3, false],
            ['dana', 4, false]
        ])
    })

    it('draws no chart when a round’s taxes cannot be read, and still sums up the end', async () => {
        const table = endInRoundTwo(TOVAH_WINS)
        const firstTaxes = table.actions.findIndex((action) => isPayTaxes(action))
        const actions = table.actions.map((action, index) =>
            index === firstTaxes && isPayTaxes(action) ? { ...action, metadata: undefined } : action
        )
        const { session } = await openSession({ ...table, actions })
        expect(session.gameOver?.cashByRound).toBeUndefined()
        expect(session.gameOver?.standings[0]?.playerId).toBe('tovah')
        expect(session.gameOver?.taxes.toBank).toBe(28 + 27 + 35 + 29)
    })

    it('shows nothing while the game goes on', async () => {
        const { session } = await openSession(
            endInRoundTwo({ Dana: 308, Rhys: 12, Tovah: 12, Ann: 12 })
        )
        expect(session.gameState.result).toBeUndefined()
        expect(session.gameOver).toBeUndefined()
    })
})
