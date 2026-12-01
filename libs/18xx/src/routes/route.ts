import type { AccessRightState } from '../rights/accessRights.js'
import * as Type from 'typebox'
import type { FinancialState } from '../finance/finance.js'
import type { MapStateData } from '../map/mapState.js'
import type { TrainState } from '../trains/train.js'
import { assert } from '@tabletop/common'
const Id = Type.String({ minLength: 1 })
export const RevenueCenter = Type.Object(
    { locationId: Id, nodeId: Id },
    { additionalProperties: false }
)
export type RevenueCenter = Type.Static<typeof RevenueCenter>
export const RoutePath = Type.Object(
    { locationId: Id, pathId: Id },
    { additionalProperties: false }
)
export type RoutePath = Type.Static<typeof RoutePath>
export const TrainRoute = Type.Object(
    {
        trainId: Id,
        start: RevenueCenter,
        /** The track run from the start; none where a train runs at its station alone. */
        paths: Type.Array(RoutePath),
        /** Track beyond the route's end, counting no stops, that earns an interconnection. */
        extension: Type.Optional(Type.Array(RoutePath, { minItems: 1 })),
        /** Rolling stock attached to the train for this run, such as a Pullman carriage. */
        attachmentIds: Type.Optional(Type.Array(Id, { minItems: 1, uniqueItems: true })),
        /** Stops along the route the train runs by without calling, as 1860's halts (RT-2). */
        passedStops: Type.Optional(Type.Array(RevenueCenter, { minItems: 1, uniqueItems: true }))
    },
    { additionalProperties: false }
)
export type TrainRoute = Type.Static<typeof TrainRoute>
export const RoutePayment = Type.Object(
    { ...RevenueCenter.properties, amount: Type.Integer({ minimum: 0 }) },
    { additionalProperties: false }
)
export type RoutePayment = Type.Static<typeof RoutePayment>
export const RouteBonus = Type.Object(
    {
        locationId: Id,
        /** What the route earns more, or less where a charge, such as 1880's ferry fee. */
        amount: Type.Integer(),
        /** What earned the bonus, such as a private company, by the ids the title names. */
        sourceIds: Type.Optional(Type.Array(Id, { minItems: 1, uniqueItems: true })),
        /** The bonus arrows printed beside the board that paid it. */
        arrowIds: Type.Optional(Type.Array(Id, { minItems: 1, uniqueItems: true }))
    },
    { additionalProperties: false }
)
export type RouteBonus = Type.Static<typeof RouteBonus>
export const RouteResult = Type.Object(
    {
        ...TrainRoute.properties,
        definitionId: Type.String(),
        /** The kind of each piece of rolling stock attached, in the order of ``attachmentIds``. */
        attachedDefinitionIds: Type.Optional(Type.Array(Type.String(), { minItems: 1 })),
        visits: Type.Array(RevenueCenter),
        payments: Type.Array(RoutePayment),
        bonuses: Type.Optional(Type.Array(RouteBonus, { minItems: 1 })),
        distance: Type.Integer({ minimum: 0 }),
        revenue: Type.Integer({ minimum: 0 }),
        /** What the route's stops paid the treasury beside its revenue, as 1860's halts. */
        subsidy: Type.Optional(Type.Integer({ minimum: 1 }))
    },
    { additionalProperties: false }
)
export type RouteResult = Type.Static<typeof RouteResult>
export const OperatingResult = Type.Object(
    {
        companyId: Id,
        routes: Type.Array(RouteResult),
        revenue: Type.Integer({ minimum: 0 }),
        /** What the bank paid the treasury for the run beside its revenue, such as a subsidy. */
        subsidy: Type.Optional(Type.Integer({ minimum: 1 })),
        /** The part of the revenue the run earned beside its routes, such as 1880's price bonus. */
        bonus: Type.Optional(Type.Integer({ minimum: 1 }))
    },
    { additionalProperties: false }
)
export type OperatingResult = Type.Static<typeof OperatingResult>
export function trainRoutesOf(result: OperatingResult): TrainRoute[] {
    return result.routes.map(
        ({ trainId, start, paths, extension, attachmentIds, passedStops }) => ({
            trainId,
            start,
            paths,
            ...(extension ? { extension } : {}),
            ...(attachmentIds ? { attachmentIds } : {}),
            ...(passedStops ? { passedStops } : {})
        })
    )
}
export const RouteStep = Type.Object(
    { companyId: Id, result: Type.Optional(OperatingResult) },
    { additionalProperties: false }
)
export type RouteStep = Type.Static<typeof RouteStep>
export const RouteFields = { routeStep: Type.Optional(RouteStep) }
export type RouteState = Type.Static<Type.TObject<typeof RouteFields>>
export type TrainRunningState = FinancialState &
    MapStateData &
    TrainState &
    RouteState &
    AccessRightState & { phaseId: string }

export function validateRouteStep(state: {
    machineState: string
    routeStep?: RouteStep
    operatingSet?: { companyOrder: readonly string[] }
}): void {
    if (state.machineState !== 'RunningTrains' && state.machineState !== 'DistributingEarnings')
        return
    assert(
        state.routeStep && state.operatingSet?.companyOrder.includes(state.routeStep.companyId),
        'Routes require an operating company'
    )
    assert(
        (state.machineState === 'DistributingEarnings') === Boolean(state.routeStep.result),
        'Route result must match operation progress'
    )
}

/** The state as the company's running step would see it, wherever its turn stands. */
export function atRunningStep<State extends TrainRunningState>(
    state: State,
    companyId: string
): State & { routeStep: RouteStep } {
    return { ...state, routeStep: { companyId } }
}
