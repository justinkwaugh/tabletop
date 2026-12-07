import { describe, expect, it } from 'vitest'
import {
    ActionSource,
    GameEngine,
    PlayerStatus,
    assertExists,
    type Game,
    type GameAction
} from '@tabletop/common'
import {
    ActionType,
    Definition,
    LocomotiveId,
    LwRuntime,
    MachineState,
    type HydratedLwGameState,
    type LwGameState
} from '@tabletop/locomotive-werks'
import { OrderMark, sellingOrder } from './sellingOrder.js'

const SEATS = ['Dana', 'Rhys', 'Ann', 'Tovah', 'Imre'] as const
const engine = new GameEngine(LwRuntime)

type Table = { game: Game; state: LwGameState; actions: GameAction[] }

function startTable(): Table {
    const players = SEATS.map((name) => ({
        id: name.toLowerCase(),
        name,
        isHuman: true,
        status: PlayerStatus.Joined
    }))
    const game: Game = {
        ...LwRuntime.initializer.initializeGame(
            {
                id: 'lw-order',
                typeId: Definition.info.id,
                ownerId: 'owner',
                seed: 5,
                config: {},
                players
            },
            Definition
        ),
        hotseat: true
    }
    const { initialState } = engine.startGame(game, {
        masterSeed: '0123456789abcdef0123456789abcdef',
        startingPositions: { playerIds: players.map((player) => player.id) }
    })
    return { game, state: initialState, actions: [] }
}

function hydrate(table: Table): HydratedLwGameState {
    return LwRuntime.hydrator.hydrateState(structuredClone(table.state))
}

function edit(table: Table, change: (state: HydratedLwGameState) => void): Table {
    const state = hydrate(table)
    change(state)
    return { ...table, state: state.dehydrate() }
}

function act(table: Table, fields: Record<string, unknown> & { type: ActionType }): Table {
    const [playerId] = table.state.activePlayerIds
    assertExists(playerId, `Nobody acts in ${table.state.machineState}`)
    const result = engine.executeAction({
        action: {
            id: `a-${table.actions.length}`,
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

function marks(table: Table) {
    return sellingOrder(hydrate(table), table.actions, false).map(
        ({ playerId, mark, auto }) => `${playerId}:${mark}${auto ? ':auto' : ''}`
    )
}

// Five seats start with no werks, so each is given a Passenger I unit. Dana sells, Rhys holds, Ann
// has sold everything already, and Imre sells automatically.
function sellingRound(): Table {
    return toShipping(
        edit(startTable(), (state) => {
            for (const player of state.players) player.addPlant(LocomotiveId.Passenger1, 1)
            state.space(LocomotiveId.Passenger1).existingOrders = [6, 5, 4]
            state.getPlayerState('ann').requirePlant(LocomotiveId.Passenger1).shipped = 1
            state.getPlayerState('imre').autoShip = true
        })
    )
}

describe('the Player Order strip in a selling round', () => {
    it('marks the seller now, the first who can still sell next, and passes for those who cannot', () => {
        const table = act(sellingRound(), {
            type: ActionType.Ship,
            locomotiveIds: [LocomotiveId.Passenger1]
        })
        expect(table.state.activePlayerIds).toEqual(['rhys'])
        expect(marks(table)).toEqual([
            `dana:${OrderMark.Sold}`,
            `rhys:${OrderMark.Now}`,
            `ann:${OrderMark.Passes}`,
            `tovah:${OrderMark.Next}`,
            `imre:${OrderMark.Waiting}:auto`
        ])
    })

    it('marks those before the seller as sold, held or passed, from their turns in this selling round', () => {
        let table = act(sellingRound(), {
            type: ActionType.Ship,
            locomotiveIds: [LocomotiveId.Passenger1]
        })
        table = act(table, { type: ActionType.Ship, locomotiveIds: [] })
        expect(table.state.activePlayerIds).toEqual(['tovah'])
        expect(marks(table)).toEqual([
            `dana:${OrderMark.Sold}`,
            `rhys:${OrderMark.Held}`,
            `ann:${OrderMark.Passed}`,
            `tovah:${OrderMark.Now}`,
            `imre:${OrderMark.Next}:auto`
        ])
    })

    it('is empty outside a selling round', () => {
        expect(marks(startTable())).toEqual([])
    })
})
