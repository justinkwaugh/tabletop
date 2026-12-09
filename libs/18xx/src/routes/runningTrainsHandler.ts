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
type State = HydratedGameState & OperatingState & TrainRunningState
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
                    action.routes.length === 0 &&
                    new RouteEvaluation(state, this.rules).cannotRun(action.companyId)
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
        if (
            !state.routeStep.result &&
            new RouteEvaluation(state, this.rules).cannotRun(companyId)
        ) {
            context.addSystemAction(RunTrains, {
                companyId,
                ...automaticStepCredit(state, companyId),
                routes: []
            })
        }
    }
    onAction(action: HydratedRunTrains, context: MachineContext<State>): string {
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
