import {
    ActionSource,
    type HydratedAction,
    type HydratedGameState,
    type MachineContext,
    type MachineStateHandler
} from '@tabletop/common'
import * as Value from 'typebox/value'
import { BuyShares, isBuyShares } from './buyShares.js'
import { FinishStockTurn, isFinishStockTurn } from './finishStockTurn.js'
import { isSetStockInstruction, stockInstructionProblem } from './setStockInstruction.js'
import {
    isSetStockInstructionStops,
    stockInstructionStopsProblem
} from './setStockInstructionStops.js'
import { StopStockInstruction, isStopStockInstruction } from './stopStockInstruction.js'
import {
    isStockInstructionAction,
    isStockInstructionDeclaration
} from './stockInstructionActions.js'
import { standingStockInstructionFor, type StandingStockInstruction } from './stockInstruction.js'
import {
    evaluateStockInstruction,
    type StockInstructionOutcome
} from './stockInstructionEvaluation.js'
import { sameOwner } from '../finance/finance.js'
import { instructedTurnKey } from '../game/instructionKeys.js'
import type { StockRules } from './stockRules.js'
import type { PrivateRules, PrivateState } from '../privates/privateRules.js'

type Evaluation = { standing: StandingStockInstruction; outcome: StockInstructionOutcome }

export class StockInstructionHandler<
    State extends HydratedGameState & PrivateState
> implements MachineStateHandler<HydratedAction, State> {
    constructor(
        private readonly handler: MachineStateHandler<HydratedAction, State>,
        private readonly rules: StockRules,
        private readonly privateRules: Pick<PrivateRules, 'exchangeTerms'>
    ) {}

    private evaluate(context: MachineContext<State>): Evaluation | undefined {
        const state = context.gameState
        const playerId = state.turnManager.currentTurn()?.playerId
        if (!playerId || state.stockRound.completed) return undefined
        if (this.rules.instructions?.held?.(state)) return undefined
        const anotherPlayerDecidingInThisTurn = !state.activePlayerIds.includes(playerId)
        if (anotherPlayerDecidingInThisTurn) return undefined
        const standing = standingStockInstructionFor(state, playerId)
        if (!standing) return undefined
        const available = this.handler.validActionsForPlayer(playerId, context)
        return {
            standing,
            outcome: evaluateStockInstruction(
                state,
                standing,
                this.rules,
                this.privateRules,
                available
            )
        }
    }

    private matchesOutcome(action: HydratedAction, evaluation: Evaluation): boolean {
        const { standing, outcome } = evaluation
        if (action.playerId !== standing.playerId) return false
        if (isStopStockInstruction(action))
            return (
                outcome.kind === 'stop' &&
                Value.Equal(action.reason, outcome.reason) &&
                Value.Equal(action.replacement, outcome.replacement)
            )
        if (isFinishStockTurn(action)) return outcome.kind === 'pass'
        if (isBuyShares(action))
            return (
                outcome.kind === 'buy' &&
                action.certificateId === outcome.request.certificateId &&
                sameOwner(action.buyer, outcome.request.buyer) &&
                action.expectedPrice === outcome.price
            )
        return false
    }

    private declarationProblem(action: HydratedAction, state: State): string | undefined {
        if (isSetStockInstruction(action)) return stockInstructionProblem(state, action)
        if (isSetStockInstructionStops(action)) return stockInstructionStopsProblem(state, action)
        return undefined
    }

    private stopsUndoneTurn(action: HydratedAction, evaluation: Evaluation): boolean {
        const { standing, outcome } = evaluation
        return (
            isStopStockInstruction(action) &&
            action.reason.code === 'undone' &&
            action.replacement === undefined &&
            action.playerId === standing.playerId &&
            (outcome.kind === 'pass' || outcome.kind === 'buy')
        )
    }

    isValidAction(action: HydratedAction, context: MachineContext<State>): boolean {
        if (isStockInstructionDeclaration(action))
            return (
                action.source === ActionSource.User &&
                this.declarationProblem(action, context.gameState) === undefined
            )
        if (action.source === ActionSource.System) {
            const evaluation = this.evaluate(context)
            if (
                evaluation &&
                (this.matchesOutcome(action, evaluation) ||
                    this.stopsUndoneTurn(action, evaluation))
            )
                return true
            if (isStopStockInstruction(action)) return false
        }
        return this.handler.isValidAction(action, context)
    }

    validActionsForPlayer(playerId: string, context: MachineContext<State>): string[] {
        const actions = this.handler.validActionsForPlayer(playerId, context)
        const state = context.gameState
        if (
            stockInstructionProblem(state, { playerId, instruction: { kind: 'pass' } }) ===
            undefined
        )
            actions.push('SetStockInstruction')
        if (stockInstructionStopsProblem(state, { playerId }) === undefined)
            actions.push('SetStockInstructionStops')
        return actions
    }

    enter(context: MachineContext<State>): void {
        this.handler.enter(context)
        if (context.getPendingActions().length > 0) return
        const evaluation = this.evaluate(context)
        if (!evaluation) return
        const { standing, outcome } = evaluation
        const playerId = standing.playerId
        switch (outcome.kind) {
            case 'pass':
                context.addSystemAction(FinishStockTurn, {
                    playerId,
                    instructedBy: instructedTurnKey({ kind: 'stock' }, context.gameState)
                })
                return
            case 'buy':
                context.addSystemAction(BuyShares, {
                    playerId,
                    instructedBy: instructedTurnKey({ kind: 'stock' }, context.gameState),
                    buyer: outcome.request.buyer,
                    certificateId: outcome.request.certificateId,
                    expectedPrice: outcome.price
                })
                return
            case 'stop':
                context.addSystemAction(StopStockInstruction, {
                    playerId,
                    reason: outcome.reason,
                    ...(outcome.replacement ? { replacement: outcome.replacement } : {})
                })
                return
            case 'wait':
                return
        }
    }

    onAction(action: HydratedAction, context: MachineContext<State>): string {
        if (isStockInstructionAction(action)) return context.gameState.machineState
        return this.handler.onAction(action, context)
    }
}
