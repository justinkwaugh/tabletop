import { nextOperatingCompany, type OperatingState } from '../operating/operatingSet.js'
import { trainsRustingAfterOperation } from '../trains/rustTrains.js'
import type { TrainRules } from '../trains/trainPurchase.js'
import {
    ActionSource,
    assertExists,
    type HydratedAction,
    type HydratedGameState,
    type MachineContext,
    type MachineStateHandler
} from '@tabletop/common'
import { RunTrains, isRunTrains, type HydratedRunTrains } from './runTrains.js'
import { RouteEvaluation, type RouteRules } from './routeEvaluation.js'
import type { TrainRunningState } from './route.js'
import { actionMayOperate, automaticStepCredit } from '../finance/receivership.js'
import {
    consumeInstructedRun,
    isCompelledRun,
    nextCompelledRun,
    type RunInstructionState
} from './instructedRuns.js'
type State = HydratedGameState & OperatingState & TrainRunningState & RunInstructionState
export class RunningTrainsHandler implements MachineStateHandler<HydratedRunTrains, State> {
    constructor(
        private readonly rules: RouteRules,
        private readonly nextState: string,
        private readonly trainRules?: Pick<TrainRules, 'rustsAfterRun'>
    ) {}
    isValidAction(action: HydratedAction, context: MachineContext<State>): boolean {
        const state = context.gameState
        if (
            !isRunTrains(action) ||
            (action.source !== ActionSource.User &&
                !(
                    action.source === ActionSource.System &&
                    ((action.routes.length === 0 &&
                        new RouteEvaluation(state, this.rules).cannotRun(action.companyId)) ||
                        isCompelledRun(state, this.rules, action))
                )) ||
            !actionMayOperate(state, action, action.companyId)
        )
            return false
        const running = new RouteEvaluation(state, this.rules)
        return (
            running.canAct(action.playerId, action.companyId) &&
            Boolean(running.evaluate(action.companyId, action.routes).result)
        )
    }
    validActionsForPlayer(playerId: string, context: MachineContext<State>): string[] {
        const state = context.gameState,
            companyId = state.routeStep?.companyId
        return companyId &&
            state.activePlayerIds.includes(playerId) &&
            new RouteEvaluation(state, this.rules).canAct(playerId, companyId)
            ? ['RunTrains']
            : []
    }
    enter(context: MachineContext<State>): void {
        const state = context.gameState
        assertExists(state.routeStep, 'Running Trains is entered with its route step')
        const companyId = state.routeStep.companyId
        if (state.routeStep.result) return
        const running = new RouteEvaluation(state, this.rules)
        const routes = running.cannotRun(companyId)
            ? []
            : nextCompelledRun(state, this.rules, companyId)?.routes
        // A run kept from an earlier turn may no longer be legal; its company then waits for one.
        if (routes && running.evaluate(companyId, routes).result)
            context.addSystemAction(RunTrains, {
                companyId,
                ...automaticStepCredit(state, companyId),
                routes: structuredClone(routes)
            })
    }
    onAction(action: HydratedRunTrains, context: MachineContext<State>): string {
        if (
            action.source === ActionSource.System &&
            isCompelledRun(context.gameState, this.rules, action)
        )
            consumeInstructedRun(context.gameState, action.companyId)
        return trainsRustingAfterOperation(context.gameState, action.companyId, this.trainRules)
            .length
            ? 'RustingTrains'
            : this.nextState
    }
}

export function startRouteStep(state: State): void {
    if (state.routeStep) return
    const companyId = nextOperatingCompany(state)
    assertExists(companyId, 'Step entry requires an operating company')
    state.routeStep = { companyId }
}
