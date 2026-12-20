import {
    ActionSource,
    assertExists,
    type GameAction,
    type HydratedAction,
    type MachineContext
} from '@tabletop/common'
import * as Value from 'typebox/value'
import {
    StopAutopass,
    isSetAutopass,
    isStopAutopass,
    setAutopassProblem
} from '../actions/autopass.js'
import { HydratedDissolveBarahshum } from '../actions/development.js'
import {
    EndSettlement,
    HydratedBidPrimogeniture,
    HydratedBuyLand,
    HydratedEndSettlementTurn,
    HydratedPassSettlement,
    HydratedSellLand,
    HydratedUseDer,
    PassSettlement,
    isEndSettlement,
    isPassSettlement
} from '../actions/settlement.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedUrGameState } from '../model/gameState.js'
import {
    autopassBlock,
    autopassStopReason,
    autopassTurnKey,
    standingAutopass,
    type AutopassStopReason
} from '../model/autopass.js'
import { settlementOf, settlementOver } from '../model/rounds.js'
import { UrStateHandler, type UrContext } from './handler.js'

// What the autopass of the player whose turn is starting does with it.
type AutopassMove =
    | { kind: 'pass'; playerId: string; instructedBy: string }
    | { kind: 'stop'; playerId: string; reason: AutopassStopReason }

function autopassMove(state: HydratedUrGameState): AutopassMove | undefined {
    if (state.machineState !== MachineState.Settlement || settlementOver(state)) return undefined
    const playerId = state.turnManager.currentTurn()?.playerId
    if (!playerId || settlementOf(state).turn.acted) return undefined
    const autopass = standingAutopass(state, playerId)
    if (!autopass) return undefined
    const reason = autopassStopReason(state, autopass)
    if (reason) return { kind: 'stop', playerId, reason }
    const instructedBy = autopassTurnKey(state)
    assertExists(instructedBy, 'An autopass plays a turn')
    return { kind: 'pass', playerId, instructedBy }
}

function matchesMove(action: HydratedAction, move: AutopassMove): boolean {
    if (action.playerId !== move.playerId) return false
    if (isPassSettlement(action))
        return move.kind === 'pass' && action.instructedBy === move.instructedBy
    if (isStopAutopass(action))
        return move.kind === 'stop' && Value.Equal(action.reason, move.reason)
    return false
}

// Undo of a pass an autopass made leaves its player on that turn, with the autopass stopped,
// so it does not pass again (ADR 0007).
export function stopUndoneAutopass(instructed: GameAction, context: MachineContext) {
    assertExists(instructed.playerId, 'An autopass passes for its player')
    context.addSystemAction(StopAutopass, {
        playerId: instructed.playerId,
        reason: { code: 'undone' }
    })
}

export class SettlementStateHandler extends UrStateHandler {
    protected readonly accepts = [
        ActionType.BuyLand,
        ActionType.SellLand,
        ActionType.UseDer,
        ActionType.DissolveBarahshum,
        ActionType.BidPrimogeniture,
        ActionType.PassSettlement,
        ActionType.EndSettlementTurn,
        ActionType.EndSettlement,
        ActionType.SetAutopass,
        ActionType.StopAutopass
    ]

    override isValidAction(action: HydratedAction, context: UrContext): boolean {
        const state = context.gameState
        if (isSetAutopass(action))
            return action.source === ActionSource.User && !setAutopassProblem(state, action)
        if (action.source === ActionSource.System) {
            const move = autopassMove(state)
            if (move && matchesMove(action, move)) return true
            if (isStopAutopass(action))
                return action.reason.code === 'undone' && move?.playerId === action.playerId
            if (action.instructedBy !== undefined) return false
        }
        return super.isValidAction(action, context)
    }

    protected override available(playerId: string, state: HydratedUrGameState) {
        const result: [ActionType, boolean][] = [
            [ActionType.BuyLand, HydratedBuyLand.canBuy(state, playerId)],
            [ActionType.SellLand, HydratedSellLand.canSell(state, playerId)],
            [ActionType.UseDer, HydratedUseDer.canUse(state, playerId)],
            [ActionType.DissolveBarahshum, HydratedDissolveBarahshum.canDissolve(state, playerId)],
            [ActionType.BidPrimogeniture, HydratedBidPrimogeniture.canBid(state, playerId)],
            [ActionType.PassSettlement, HydratedPassSettlement.canPass(state, playerId)],
            [ActionType.EndSettlementTurn, HydratedEndSettlementTurn.canEnd(state, playerId)],
            [ActionType.SetAutopass, autopassBlock(state, playerId) === undefined]
        ]
        return result
    }

    // Order of play: turns go clockwise until all players pass in a row.
    enter(context: UrContext) {
        const state = context.gameState
        if (settlementOver(state)) {
            state.activePlayerIds = []
            context.addSystemAction(EndSettlement, {})
            return
        }
        const turn =
            state.turnManager.currentTurn() ??
            state.turnManager.startTurn(
                state.turnManager.nextPlayer(state.turnManager.lastPlayer()),
                state.actionCount
            )
        state.activePlayerIds = [turn.playerId]
        if (context.getPendingActions().length > 0) return
        const move = autopassMove(state)
        if (move?.kind === 'pass')
            context.addSystemAction(PassSettlement, {
                playerId: move.playerId,
                instructedBy: move.instructedBy
            })
        if (move?.kind === 'stop')
            context.addSystemAction(StopAutopass, { playerId: move.playerId, reason: move.reason })
    }

    onAction(action: HydratedAction, _context: UrContext): MachineState {
        return isEndSettlement(action) ? MachineState.PayingTribute : MachineState.Settlement
    }
}
