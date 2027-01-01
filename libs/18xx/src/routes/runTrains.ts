import { EighteenXXOperatingAction } from '../actions/eighteenXXPlayerAction.js'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    ActionSource,
    HydratableAction,
    assert,
    assertExists,
    type GameAction,
    type HydratedGameState
} from '@tabletop/common'
import { TrainRoute, OperatingResult, type TrainRunningState } from './route.js'
import { RouteEvaluation, type RouteRules } from './routeEvaluation.js'
import { getCompany } from '../finance/finance.js'
import { settleCashPayments } from '../finance/cashPayments.js'
import { actionMayOperate } from '../finance/receivership.js'
import { isCompelledRun, isInstructedRun, type RunInstructionState } from './instructedRuns.js'
export const RunTrains = Type.Object(
    {
        ...EighteenXXOperatingAction.properties,
        type: Type.Literal('RunTrains'),
        companyId: Type.String({ minLength: 1 }),
        routes: Type.Array(TrainRoute),
        metadata: Type.Optional(OperatingResult)
    },
    { additionalProperties: false }
)
export type RunTrains = Type.Static<typeof RunTrains>
const Validator = Compile(RunTrains)
export function isRunTrains(action: GameAction): action is RunTrains {
    return (
        action instanceof HydratedRunTrains ||
        (action.type === 'RunTrains' && Validator.Check(action))
    )
}
/** Whether the run is made with nobody deciding: the company cannot run, or the rules compel it. */
export function isForcedRun(
    state: TrainRunningState & RunInstructionState,
    rules: RouteRules,
    action: { companyId: string; routes: readonly TrainRoute[] }
): boolean {
    return (
        (action.routes.length === 0 &&
            new RouteEvaluation(state, rules).cannotRun(action.companyId)) ||
        isCompelledRun(state, rules, action)
    )
}
export class HydratedRunTrains extends HydratableAction<typeof RunTrains> implements RunTrains {
    declare type: 'RunTrains'
    declare playerId?: string
    declare companyId: string
    declare routes: TrainRoute[]
    declare metadata?: OperatingResult
    readonly #rules: RouteRules
    constructor(data: RunTrains, rules: RouteRules) {
        super(data instanceof HydratedRunTrains ? data.dehydrate() : data, Validator)
        this.#rules = rules
    }
    apply(state: HydratedGameState & TrainRunningState & RunInstructionState): void {
        const running = new RouteEvaluation(state, this.#rules)
        assert(
            (this.source === ActionSource.User ||
                (this.source === ActionSource.System &&
                    (isForcedRun(state, this.#rules, this) || isInstructedRun(state, this)))) &&
                actionMayOperate(state, this, this.companyId) &&
                running.canAct(this.playerId, this.companyId),
            'Only the operating company’s controlling owner may run trains'
        )
        const evaluation = running.evaluate(this.companyId, this.routes)
        assert(evaluation.result, evaluation.reason ?? 'Invalid routes')
        applyTrainRun(state, evaluation.result)
        this.metadata = evaluation.result
    }
}
/** Records a company's evaluated run, its treasury receiving any subsidy from the bank. */
export function applyTrainRun(state: TrainRunningState, result: OperatingResult): void {
    assertExists(state.routeStep, 'A run belongs to the running step')
    state.routeStep.result = result
    getCompany(state, result.companyId).lastRunRevenue = result.revenue
    if (result.subsidy)
        settleCashPayments(state, [
            {
                from: { kind: 'bank' },
                to: { kind: 'company', companyId: result.companyId },
                amount: result.subsidy
            }
        ])
}
