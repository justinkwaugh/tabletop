import { ActionSource, Prng, type GameAction } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { LAND_HEX_IDS, hex } from '../components/map.js'
import { NationId } from '../components/nations.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { AutopassStop, DEFAULT_AUTOPASS_STOPS, declaredAutopass } from '../model/autopass.js'
import { NationStatus, type HydratedUrGameState } from '../model/gameState.js'
import { buyBlock, heldInKingdom } from '../model/land.js'
import { Table, engine } from '../testing/table.js'
import { isStopAutopass } from './autopass.js'
import { isPassSettlement } from './settlement.js'

function settling(): Table {
    return new Table(3).playBotUntil(MachineState.Settlement, new Prng({ seed: 3, invocations: 0 }))
}

function declare(table: Table, playerId: string, stops?: AutopassStop[]) {
    return table.act(playerId, {
        type: ActionType.SetAutopass,
        outOfTurn: true,
        supersedable: true,
        ...(stops ? { stops } : {})
    })
}

// The seat after the active player, who is waiting for their turn.
function next(table: Table): string {
    const order = table.state.turnManager.turnOrder
    return order[(order.indexOf(table.active) + 1) % order.length]
}

function pass(table: Table) {
    return table.act(table.active, { type: ActionType.PassSettlement })
}

function autoPasses(actions: GameAction[], playerId: string) {
    return actions.filter(
        (action) =>
            isPassSettlement(action) &&
            action.playerId === playerId &&
            action.source === ActionSource.System &&
            action.instructedBy !== undefined
    )
}

// A state with plenty of open land, and that land.
function openKingdom(table: Table) {
    const kingdomId = hex(LAND_HEX_IDS[0]).kingdom
    const free = LAND_HEX_IDS.filter(
        (id) => hex(id).kingdom === kingdomId && table.state.land[id] === undefined
    )
    expect(free.length).toBeGreaterThanOrEqual(6)
    return { kingdomId, free }
}

function hold(state: HydratedUrGameState, playerId: string, hexIds: string[]) {
    for (const id of hexIds) state.land[id] = { playerId, flipped: false }
}

// Barahshum dissolved and land sold, behind a waiting player's back.
function dissolveAndSell(state: HydratedUrGameState) {
    state.nation(NationId.Barahshum).status = NationStatus.Dissolved
    if (state.settlement) state.settlement.saleCount = 3
}

describe('autopass', () => {
    it('is declared out of turn and passes when the turn comes', () => {
        const table = settling()
        const waiting = next(table)
        declare(table, waiting, DEFAULT_AUTOPASS_STOPS)
        expect(declaredAutopass(table.hydrated, waiting)?.stops).toEqual(DEFAULT_AUTOPASS_STOPS)

        const processed = pass(table)

        expect(autoPasses(processed, waiting)).toHaveLength(1)
        expect(table.active).not.toBe(waiting)
        expect(declaredAutopass(table.hydrated, waiting)?.stopped).toBeUndefined()
    })

    it('passes at once when declared at the start of the player’s own turn', () => {
        const table = settling()
        const player = table.active
        const processed = declare(table, player, [])
        expect(autoPasses(processed, player)).toHaveLength(1)
        expect(table.active).not.toBe(player)
    })

    it('declared in a turn the player has bought in, starts on their next turn', () => {
        const table = settling()
        const buyer = table.active
        const kingdom = hex(LAND_HEX_IDS[0]).kingdom
        table.edit((state) => {
            for (const id of LAND_HEX_IDS.filter((id) => hex(id).kingdom === kingdom).slice(0, 2))
                state.land[id] = { playerId: buyer, flipped: false }
        })
        const hexId = LAND_HEX_IDS.find((id) => buyBlock(table.hydrated, buyer, id) === undefined)
        table.act(buyer, { type: ActionType.BuyLand, hexId })
        expect(autoPasses(declare(table, buyer, []), buyer)).toHaveLength(0)
        expect(table.active).toBe(buyer)

        let processed = table.act(buyer, { type: ActionType.EndSettlementTurn })
        while (!autoPasses(processed, buyer).length && table.active !== buyer)
            processed = pass(table)
        expect(autoPasses(processed, buyer)).toHaveLength(1)
    })

    it('ends with the settlement phase', () => {
        const table = settling()
        for (const playerId of table.state.turnManager.turnOrder) {
            if (playerId !== table.active) declare(table, playerId, [])
        }
        pass(table)
        expect(table.state.machineState).not.toBe(MachineState.Settlement)
        expect(table.state.settlement).toBeUndefined()
    })

    it('can be withdrawn, and only when declared', () => {
        const table = settling()
        const waiting = next(table)
        expect(() => declare(table, waiting)).toThrow()
        declare(table, waiting, [])
        declare(table, waiting)
        expect(declaredAutopass(table.hydrated, waiting)).toBeUndefined()
        pass(table)
        expect(table.active).toBe(waiting)
    })

    it('stops when its player is outbid for primogeniture', () => {
        const table = settling()
        const holder = table.state.primogeniture.holderId
        while (table.active === holder) pass(table)
        declare(table, holder, DEFAULT_AUTOPASS_STOPS)
        const bidder = table.active
        table.edit((state) => {
            state.getPlayerState(bidder).money = 100
        })

        let processed = table.act(bidder, { type: ActionType.BidPrimogeniture, amount: 5 })
        while (table.active !== holder) processed = pass(table)

        const stop = processed.find(isStopAutopass)
        expect(stop?.reason).toEqual({ code: AutopassStop.Outbid, playerId: bidder })
        expect(table.active).toBe(holder)
        expect(declaredAutopass(table.hydrated, holder)?.stopped).toEqual(stop?.reason)
    })

    it('stops when a rival comes to hold as much land in a state its player rules', () => {
        const table = settling()
        const monarch = next(table)
        const rival = table.active
        const kingdomId = hex(LAND_HEX_IDS[0]).kingdom
        const free = LAND_HEX_IDS.filter(
            (id) => hex(id).kingdom === kingdomId && table.state.land[id] === undefined
        )
        table.edit((state) => {
            for (const id of free.slice(0, 2))
                state.land[id] = { playerId: monarch, flipped: false }
            state.land[free[2]] = { playerId: rival, flipped: false }
            state.kingdom(kingdomId).monarchId = monarch
        })
        declare(table, monarch, DEFAULT_AUTOPASS_STOPS)
        const hexId = free.slice(3).find((id) => buyBlock(table.hydrated, rival, id) === undefined)

        let processed = table.act(rival, { type: ActionType.BuyLand, hexId })
        if (table.active === rival)
            processed = table.act(rival, { type: ActionType.EndSettlementTurn })
        while (table.active !== monarch) processed = pass(table)

        expect(heldInKingdom(table.hydrated, rival, kingdomId)).toBe(2)
        expect(processed.find(isStopAutopass)?.reason).toEqual({
            code: AutopassStop.Monarchy,
            kingdomId,
            playerId: rival,
            lost: false
        })
    })

    it('stops when a second rival ties a state that was already tied', () => {
        const table = settling()
        const monarch = next(table)
        const [first, second] = table.state.turnManager.turnOrder.filter((id) => id !== monarch)
        const { kingdomId, free } = openKingdom(table)
        table.edit((state) => {
            hold(state, monarch, free.slice(0, 2))
            hold(state, first, free.slice(2, 4))
            hold(state, second, free.slice(4, 5))
            state.kingdom(kingdomId).monarchId = monarch
        })
        declare(table, monarch, DEFAULT_AUTOPASS_STOPS)
        table.edit((state) => hold(state, second, free.slice(5, 6)))

        let processed = pass(table)
        while (table.active !== monarch) processed = pass(table)

        expect(processed.find(isStopAutopass)?.reason).toEqual({
            code: AutopassStop.Monarchy,
            kingdomId,
            playerId: second,
            lost: false
        })
    })

    it('watches a state its player comes to rule while autopassing', () => {
        const table = settling()
        const player = next(table)
        const rival = table.active
        const { kingdomId, free } = openKingdom(table)
        declare(table, player, DEFAULT_AUTOPASS_STOPS)
        table.edit((state) => {
            hold(state, player, free.slice(0, 2))
            hold(state, rival, free.slice(2, 3))
            state.kingdom(kingdomId).monarchId = player
        })
        // The rival settles elsewhere, so the phase does not end on three passes.
        const elsewhere = LAND_HEX_IDS.find(
            (id) =>
                hex(id).kingdom !== kingdomId && buyBlock(table.hydrated, rival, id) === undefined
        )
        let processed = table.act(rival, { type: ActionType.BuyLand, hexId: elsewhere })
        if (table.active === rival)
            processed = table.act(rival, { type: ActionType.EndSettlementTurn })
        expect(autoPasses(processed, player)).toHaveLength(1)

        while (table.active !== rival) pass(table)
        const hexId = free.slice(3).find((id) => buyBlock(table.hydrated, rival, id) === undefined)
        processed = table.act(rival, { type: ActionType.BuyLand, hexId })
        if (table.active === rival)
            processed = table.act(rival, { type: ActionType.EndSettlementTurn })
        while (table.active !== player) processed = pass(table)

        expect(processed.find(isStopAutopass)?.reason).toEqual({
            code: AutopassStop.Monarchy,
            kingdomId,
            playerId: rival,
            lost: false
        })
        expect(declaredAutopass(table.hydrated, player)?.stoppedAtTurn).toBe(
            table.hydrated.turnManager.currentTurn()?.start
        )
    })

    it('stops for a sale or Barahshum only when asked to', () => {
        const table = settling()
        const waiting = next(table)
        declare(table, waiting, [...DEFAULT_AUTOPASS_STOPS, AutopassStop.Barahshum])
        table.edit(dissolveAndSell)
        const processed = pass(table)
        expect(processed.find(isStopAutopass)?.reason).toEqual({ code: AutopassStop.Barahshum })

        const quiet = settling()
        const other = next(quiet)
        declare(quiet, other, DEFAULT_AUTOPASS_STOPS)
        quiet.edit(dissolveAndSell)
        expect(autoPasses(pass(quiet), other)).toHaveLength(1)
    })

    it('stops when its player undoes a pass it made, leaving them on that turn', () => {
        const table = settling()
        const waiting = next(table)
        declare(table, waiting, [])
        const processed = pass(table)
        const [instructed] = autoPasses(processed, waiting)

        let restored = table.state
        for (const action of processed.slice(processed.indexOf(instructed)).toReversed())
            restored = engine.undoProcessedAction({ state: restored, action })
        for (const action of engine.actionsAfterUndo({
            undone: instructed,
            state: restored,
            game: table.game,
            reapplied: []
        }))
            restored = engine.executeCanonicalAction({
                game: table.game,
                state: restored,
                action
            }).updatedState
        table.state = restored

        expect(table.active).toBe(waiting)
        expect(declaredAutopass(table.hydrated, waiting)?.stopped).toEqual({ code: 'undone' })
    })
})
