import { describe, expect, it } from 'vitest'
import { TerminalStateHandler, assertExists, latestPlayerUndoTarget } from '@tabletop/common'
import { CHICAGO, FORT_WAYNE, neighboringHexes } from '../components/map.js'
import { RailroadId } from '../components/railroads.js'
import { Decision } from '../components/rules.js'
import { TurnEvent, nextTurnEvent } from '../model/events.js'
import { buildChoices } from '../model/expansion.js'
import { engine, openedTable, type Table } from '../testing/table.js'
import { ActionType } from './actions.js'
import { WabashStateHandlers } from './stateHandlers.js'
import { MachineState } from './states.js'

function validActions(table: Table, playerId: string): string[] {
    return engine.getValidActionTypesForPlayer(table.game, table.state, playerId)
}

function everyoneElse(table: Table, playerId: string): string[] {
    return table.state.players.map((player) => player.playerId).filter((id) => id !== playerId)
}

function takeDecision(table: Table, type: ActionType, fields: Record<string, unknown> = {}) {
    return table.act(table.active, { type, ...fields })
}

function firstChoice(table: Table, railroadId: RailroadId): string {
    const state = table.hydrated
    const [hexId] = buildChoices(state, railroadId, state.expansion?.built.length ?? 0)
    assertExists(hexId, 'The railroad has a hex to build')
    return hexId
}

describe('the machine states (Turn)', () => {
    it('have a handler each', () => {
        for (const machineState of Object.values(MachineState)) {
            expect(WabashStateHandlers[machineState]).not.toBeInstanceOf(TerminalStateHandler)
        }
    })

    it('offer bids and passes only to the bidder whose turn it is', () => {
        const table = openedTable()
        takeDecision(table, ActionType.Capitalize, { railroadId: RailroadId.NYC })
        const bidder = table.active
        expect(validActions(table, bidder)).toEqual([ActionType.PlaceBid, ActionType.PassBid])
        for (const playerId of everyoneElse(table, bidder)) {
            expect(validActions(table, playerId)).toEqual([])
        }
    })

    it('offer nothing to a bidder passed out for lack of cash', () => {
        const table = openedTable()
        const chooser = table.active
        table.edit((state) => {
            state.getPlayerState(chooser).cash = 0
        })
        takeDecision(table, ActionType.Capitalize, { railroadId: RailroadId.NYC })
        expect(table.active).not.toBe(chooser)
        expect(validActions(table, chooser)).toEqual([])
    })

    it('offer the turn player every Decision whose marker is not in End', () => {
        const table = openedTable()
        const player = table.active
        expect(validActions(table, player)).toEqual([
            ActionType.Capitalize,
            ActionType.Develop,
            ActionType.Expand
        ])
        for (const playerId of everyoneElse(table, player)) {
            expect(validActions(table, playerId)).toEqual([])
        }
        table.edit((state) => {
            state.decisions[Decision.Capitalization] = 3
        })
        expect(validActions(table, player)).toEqual([ActionType.Develop, ActionType.Expand])
    })

    it('offer the expanding player a build and the end of the Expansion', () => {
        const table = openedTable()
        const player = table.active
        table.edit((state) => {
            state.railroad(RailroadId.PA).treasury = 20
        })
        takeDecision(table, ActionType.Expand, { railroadId: RailroadId.PA })
        expect(validActions(table, player)).toEqual([
            ActionType.BuildTrack,
            ActionType.EndExpansion
        ])
        for (const playerId of everyoneElse(table, player)) {
            expect(validActions(table, playerId)).toEqual([])
        }
    })

    it('offer nobody anything while the events resolve', () => {
        const table = openedTable()
        table.edit((state) => {
            state.machineState = MachineState.ResolvingEvents
            state.chicagoDividendRailroadId = RailroadId.PA
            state.activePlayerIds = []
        })
        for (const player of table.state.players) {
            expect(validActions(table, player.playerId)).toEqual([])
        }
    })

    it('offer nobody anything once the game is over', () => {
        const table = openedTable()
        table.edit((state) => {
            state.machineState = MachineState.EndOfGame
            state.activePlayerIds = []
        })
        for (const player of table.state.players) {
            expect(validActions(table, player.playerId)).toEqual([])
        }
    })
})

describe('the turn (Turn)', () => {
    it('walks one full cycle, clockwise from the PA buyer, through General Dividends', () => {
        const table = openedTable()
        const seats = [0, 1, 2, 3].map((index) => table.seat(index))
        const turns: string[] = []
        const take = (type: ActionType, fields: Record<string, unknown> = {}) => {
            turns.push(table.active)
            takeDecision(table, type, fields)
        }
        take(ActionType.Capitalize, { railroadId: RailroadId.NYC })
        table.bid(4)
        table.bid(5)
        table.pass()
        table.pass()
        table.pass()
        take(ActionType.Develop)
        table.edit((state) => {
            state.railroad(RailroadId.CO).treasury = 20
        })
        take(ActionType.Expand, { railroadId: RailroadId.CO })
        table.act(table.active, {
            type: ActionType.BuildTrack,
            hexId: firstChoice(table, RailroadId.CO)
        })
        table.act(table.active, { type: ActionType.EndExpansion })
        take(ActionType.Capitalize)
        take(ActionType.Capitalize)
        expect(validActions(table, table.active)).toEqual([ActionType.Develop, ActionType.Expand])
        take(ActionType.Develop)
        take(ActionType.Develop)
        expect(table.state.machineState).toBe(MachineState.ChoosingDecision)
        take(ActionType.Develop)
        expect(turns).toEqual([...seats, ...seats])
        expect(table.lastAction().type).toBe(ActionType.PayGeneralDividends)
        expect(table.state.decisions).toEqual({
            [Decision.Capitalization]: 0,
            [Decision.Development]: 0,
            [Decision.Expansion]: 0
        })
        expect(table.state.machineState).toBe(MachineState.ChoosingDecision)
        expect(table.active).toBe(seats[0])
    })

    it('resolves an Expansion into Chicago through the events', () => {
        const table = openedTable()
        const neighbor = neighboringHexes(CHICAGO)[0]
        assertExists(neighbor, 'Chicago has a neighbour')
        table.edit((state) => {
            const pa = state.railroad(RailroadId.PA)
            pa.track.push(neighbor)
            pa.treasury = 20
        })
        takeDecision(table, ActionType.Expand, { railroadId: RailroadId.PA })
        table.act(table.active, { type: ActionType.BuildTrack, hexId: CHICAGO })
        const events = table
            .act(table.active, { type: ActionType.EndExpansion })
            .map((action) => action.type)
        expect(events).toEqual([
            ActionType.EndExpansion,
            ActionType.PayChicagoDividend,
            ActionType.OpenWabash
        ])
        expect(table.state.machineState).toBe(MachineState.ShareBidding)
    })

    it('resolves the Chicago Dividend, the Wabash auction, then General Dividends in one turn', () => {
        const table = openedTable()
        const neighbor = neighboringHexes(CHICAGO)[0]
        assertExists(neighbor, 'Chicago has a neighbour')
        table.edit((state) => {
            const pa = state.railroad(RailroadId.PA)
            pa.track.push(neighbor)
            pa.treasury = 20
            state.decisions[Decision.Capitalization] = 3
            state.decisions[Decision.Expansion] = 4
        })
        takeDecision(table, ActionType.Expand, { railroadId: RailroadId.PA })
        table.act(table.active, { type: ActionType.BuildTrack, hexId: CHICAGO })
        table.act(table.active, { type: ActionType.EndExpansion })
        while (table.state.machineState === MachineState.ShareBidding) {
            table.pass()
        }
        const types = table.processed.map((action) => action.type)
        const events = types.slice(types.indexOf(ActionType.EndExpansion))
        expect(events.filter((type) => type !== ActionType.PassBid)).toEqual([
            ActionType.EndExpansion,
            ActionType.PayChicagoDividend,
            ActionType.OpenWabash,
            ActionType.AwardShare,
            ActionType.PayGeneralDividends
        ])
        expect(table.active).toBe(table.seat(1))
    })

    it('orders the events Chicago Dividend, the Wabash opening, then General Dividends', () => {
        const table = openedTable()
        table.edit((state) => {
            state.railroad(RailroadId.PA).track.push(CHICAGO)
            state.chicagoDividendRailroadId = RailroadId.PA
            state.decisions[Decision.Capitalization] = 3
            state.decisions[Decision.Development] = 4
        })
        const state = table.hydrated
        expect(nextTurnEvent(state)).toBe(TurnEvent.ChicagoDividend)
        state.chicagoDividendRailroadId = undefined
        expect(nextTurnEvent(state)).toBe(TurnEvent.WabashOpening)
        state.railroad(RailroadId.Wabash).track = [FORT_WAYNE]
        expect(nextTurnEvent(state)).toBe(TurnEvent.GeneralDividends)
        state.decisions[Decision.Capitalization] = 0
        state.decisions[Decision.Development] = 0
        expect(nextTurnEvent(state)).toBeUndefined()
    })

    it('lets a player undo freely within their own turn, but not once the next player acts', () => {
        const table = openedTable()
        const player = table.active
        table.edit((state) => {
            state.railroad(RailroadId.PA).treasury = 20
        })
        takeDecision(table, ActionType.Expand, { railroadId: RailroadId.PA })
        const beforeBuild = table.state
        table.act(player, { type: ActionType.BuildTrack, hexId: firstChoice(table, RailroadId.PA) })
        const build = latestPlayerUndoTarget(table.processed, player)
        expect(build).toMatchObject({ type: ActionType.BuildTrack, playerId: player })
        assertExists(build, 'The build can be undone')
        expect(engine.undoProcessedAction({ action: build, state: table.state })).toEqual(
            beforeBuild
        )
        table.act(player, { type: ActionType.EndExpansion })
        expect(latestPlayerUndoTarget(table.processed, player)).toMatchObject({
            type: ActionType.EndExpansion
        })
        takeDecision(table, ActionType.Develop)
        expect(latestPlayerUndoTarget(table.processed, player)).toBeUndefined()
    })
})
