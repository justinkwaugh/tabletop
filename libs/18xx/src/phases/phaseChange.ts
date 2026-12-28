import type { MapStateData } from '../map/mapState.js'
import { PrivateEffect } from '../privates/privateRules.js'
import type { StockState } from '../stock/stockState.js'
import * as Type from 'typebox'
import { assert, assertExists } from '@tabletop/common'
import { Owner, controllingOwner, getCompany } from '../finance/finance.js'
import type { StockMarketChart } from '../stock/stockMarket.js'
import {
    releaseTrains,
    type Train,
    type TrainDestination,
    type TrainState,
    type TrainPurchaseState
} from '../trains/train.js'
import { trainsOverLimit, type TrainRules } from '../trains/trainPurchase.js'
import {
    DeparturePayments,
    settleTrainDepartures,
    type TrainDeparture
} from '../trains/trainDepartures.js'
const Id = Type.String({ minLength: 1 })
export const PhaseOccurrence = Type.Object(
    { id: Id, trainId: Id, definitionId: Id, fromPhaseId: Id, toPhaseId: Id },
    { additionalProperties: false }
)
export type PhaseOccurrence = Type.Static<typeof PhaseOccurrence>
export const RustedTrain = Type.Object(
    {
        trainId: Id,
        definitionId: Id,
        /** Who held it: absent for a train in the open market, and in games recorded before this. */
        owner: Type.Optional(Owner)
    },
    { additionalProperties: false }
)
export type RustedTrain = Type.Static<typeof RustedTrain>
export const PhaseEvent = Type.Object(
    {
        ...PhaseOccurrence.properties,
        privateEffects: Type.Array(PrivateEffect),
        rustedTrains: Type.Array(RustedTrain),
        pendingRustTrainIds: Type.Array(Id),
        departurePayments: DeparturePayments
    },
    { additionalProperties: false }
)
export type PhaseEvent = Type.Static<typeof PhaseEvent>
export const OperatingContinuation = Type.Object(
    { machineState: Id, companyId: Type.Optional(Id) },
    { additionalProperties: false }
)
export type OperatingContinuation = Type.Static<typeof OperatingContinuation>
export const PhaseChange = Type.Object(
    {
        event: PhaseOccurrence,
        continuation: OperatingContinuation,
        discardCompanyIds: Type.Array(Id, { uniqueItems: true })
    },
    { additionalProperties: false }
)
export type PhaseChange = Type.Static<typeof PhaseChange>
export const PhaseFields = {
    phaseEvents: Type.Array(PhaseOccurrence),
    phaseChange: Type.Optional(PhaseChange)
}
export type PhaseState = Type.Static<Type.TObject<typeof PhaseFields>> & { phaseId: string }
export type PhaseChangeState = StockState & TrainState & PhaseState & MapStateData
/**
 * A title's own changes as a phase begins, such as closing its minor companies or removing its
 * markers, recorded in the phase Action under the title's schema.
 */
export interface PhaseChanges<Changes extends Type.TObject = Type.TObject> {
    schema: Changes
    /** Runs once the new phase is current, before its trains rust and its private effects apply. */
    apply(state: PhaseChangeState, event: PhaseOccurrence): Type.Static<Changes>
}
export interface PhaseRules {
    activePlayers?(state: PhaseChangeState, companyId: string): string[]
    rustTiming(state: TrainPurchaseState, train: Train): 'immediate' | 'after-operation' | undefined
    /** Companies in discard order, starting from the operating company when there is one. */
    discardOrder(state: PhaseChangeState, companyId: string | undefined): string[]
    discardDestination: TrainDestination
    changes?: PhaseChanges
    /**
     * The title's decision the phase change waits on before its discards, as 1880's forced
     * exchange of the Rocket of China (§VI): the machine state deciding it, while it is pending.
     */
    decisionState?(state: PhaseChangeState): string | undefined
}
export function marketDiscardOrder(
    market: StockMarketChart,
    state: PhaseChangeState,
    companyId: string | undefined,
    after: readonly string[] = []
): string[] {
    return [
        ...new Set([
            ...(companyId ? [companyId] : []),
            ...market.order(state.stockMarket),
            ...after
        ])
    ].filter((id) => !getCompany(state, id).closed)
}
export function preparePhaseChange(
    state: PhaseState,
    trainId: string,
    definitionId: string,
    toPhaseId: string,
    continuation: OperatingContinuation
): void {
    assert(!state.phaseChange, 'Another phase change is unresolved')
    if (toPhaseId === state.phaseId) return
    state.phaseChange = {
        event: {
            id: `phase:${trainId}`,
            trainId,
            definitionId,
            fromPhaseId: state.phaseId,
            toPhaseId
        },
        continuation: { ...continuation },
        discardCompanyIds: []
    }
}
export type PhaseAdvance = { event: PhaseEvent; changes?: Type.Static<Type.TObject> }
/** Begins the pending phase: the title's changes, then train rusting and the discards it forces. */
export function advancePhase(
    state: PhaseChangeState,
    rules: PhaseRules,
    trainRules: TrainRules
): PhaseAdvance {
    const change = state.phaseChange
    assertExists(change, 'No pending phase change')
    assert(
        state.phaseId === change.event.fromPhaseId &&
            !state.phaseEvents.some((event) => event.id === change.event.id),
        'This phase occurrence was already applied'
    )
    state.phaseId = change.event.toPhaseId
    const changes = rules.changes?.apply(state, change.event)
    const event: PhaseEvent = {
        ...change.event,
        privateEffects: [],
        rustedTrains: [],
        pendingRustTrainIds: []
    }
    const departures: TrainDeparture[] = []
    state.trainInventory.trains = state.trainInventory.trains.map((train) => {
        const rustTiming = rules.rustTiming(state, train)
        if (rustTiming === 'after-operation' && train.status === 'owned') {
            event.pendingRustTrainIds.push(train.id)
            return { ...train, rustsAfterOperation: true }
        }
        if (rustTiming) {
            const rusted: RustedTrain = {
                trainId: train.id,
                definitionId: train.definitionId,
                ...(train.status === 'owned' ? { owner: { ...train.owner } } : {})
            }
            event.rustedTrains.push(rusted)
            departures.push({ ...rusted, cause: 'rust' })
        }
        return train
    })
    releaseTrains(
        state.trainInventory,
        event.rustedTrains.map((train) => train.trainId),
        'removed'
    )
    const payments = settleTrainDepartures(state, trainRules, departures)
    if (payments.length) event.departurePayments = payments
    state.phaseEvents.push({ ...change.event })
    change.discardCompanyIds = rules
        .discardOrder(state, change.continuation.companyId)
        .filter((companyId) => trainsOverLimit(state, trainRules, companyId).length > 0)
    return changes === undefined ? { event } : { event, changes }
}
export function phaseDecisionPlayers(
    state: PhaseChangeState,
    companyId: string,
    rules?: Pick<PhaseRules, 'activePlayers'>
): string[] {
    if (rules?.activePlayers) return rules.activePlayers(state, companyId)
    const owner = controllingOwner(state, companyId)
    assertExists(owner, 'The deciding company requires a controlling owner')
    return [owner.playerId]
}
export function continuePhaseChange(
    state: PhaseChangeState,
    rules?: Pick<PhaseRules, 'activePlayers' | 'decisionState'>
): string {
    const change = state.phaseChange
    assertExists(change, 'Phase change requires a continuation')
    const decision = rules?.decisionState?.(state)
    if (decision) return decision
    const companyId = change.discardCompanyIds[0] ?? change.continuation.companyId
    if (companyId) state.activePlayerIds = phaseDecisionPlayers(state, companyId, rules)
    if (change.discardCompanyIds.length) return 'DiscardingTrains'
    const next = change.continuation.machineState
    delete state.phaseChange
    return next
}

const PhaseDecisionStates = ['AdvancingPhase', 'DiscardingTrains']
export function validatePhaseChange(
    state: PhaseState & {
        machineState: string
        companies: readonly { id: string }[]
        trainPurchaseStep?: { companyId: string }
        trackStep?: { companyId: string }
        stationStep?: { companyId: string }
        routeStep?: { companyId: string }
    },
    titleDecisionStates: readonly string[] = []
): void {
    const decisionStates = [...PhaseDecisionStates, ...titleDecisionStates]
    assert(
        new Set(state.phaseEvents.map((event) => event.id)).size === state.phaseEvents.length,
        'Duplicate phase occurrence'
    )
    const change = state.phaseChange
    if (!change) {
        assert(!PhaseDecisionStates.includes(state.machineState), 'Missing phase change')
        return
    }
    assert(
        decisionStates.includes(state.machineState),
        'Pending phase change requires its decision state'
    )
    assert(
        change.continuation.companyId ===
            (state.trainPurchaseStep?.companyId ??
                state.trackStep?.companyId ??
                state.stationStep?.companyId ??
                state.routeStep?.companyId),
        'Phase continuation must preserve the operating company'
    )
    assert(
        change.discardCompanyIds.every((id) =>
            state.companies.some((company) => company.id === id)
        ),
        'Unknown company in discard order'
    )
    assert(
        state.machineState === 'AdvancingPhase'
            ? state.phaseId === change.event.fromPhaseId &&
                  !state.phaseEvents.some((event) => event.id === change.event.id)
            : state.phaseId === change.event.toPhaseId &&
                  (change.discardCompanyIds.length > 0 ||
                      titleDecisionStates.includes(state.machineState)) &&
                  state.phaseEvents.some((event) => event.id === change.event.id),
        'Phase effects must match pending decisions'
    )
}
