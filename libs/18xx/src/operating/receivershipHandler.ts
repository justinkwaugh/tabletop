import {
    ActionSource,
    type HydratedAction,
    type HydratedGameState,
    type MachineContext,
    type MachineStateHandler
} from '@tabletop/common'
import type * as Type from 'typebox'
import { FinishTrack } from '../construction/finishTrack.js'
import { FinishStations } from '../stations/finishStations.js'
import { BuyTrain } from '../trains/buyTrain.js'
import { TrainPurchase, ownsRequiredTrain, type TrainRules } from '../trains/trainPurchase.js'
import type { TrainPurchaseState } from '../trains/train.js'
import type { MapStateData } from '../map/mapState.js'
import {
    ReceivershipDecidedSteps,
    inReceivership,
    type ReceiverPurchase,
    type ReceivershipRules
} from '../finance/receivership.js'
import { FinishOperatingTurn, type OperatingTurnState } from './finishOperatingTurn.js'
import { nextOperatingCompany } from './operatingSet.js'
import type { OperatingStepState } from './operatingSteps.js'
import type { ConstructionState } from '../construction/trackConstruction.js'
import type { StationPlacementState } from '../stations/stationPlacement.js'
import type { DistributionState } from '../earnings/earningsDistribution.js'
import type { PhaseState } from '../phases/phaseChange.js'

type State = HydratedGameState &
    OperatingTurnState &
    ConstructionState &
    StationPlacementState &
    DistributionState &
    PhaseState
type Automatic = {
    schema: Type.TObject<{ type: Type.TLiteral<string> }>
    fields: Record<string, unknown>
}
/** The step whose decision the receivers make themselves; every other step decides itself. */
const ReceiverDecision: OperatingStepState = 'RunningTrains'

/** The cheapest train the receiver can pay for, from the depot or the market: the usual policy. */
export function cheapestAffordableTrain(
    state: TrainPurchaseState & MapStateData,
    companyId: string,
    rules: TrainRules
): ReceiverPurchase | undefined {
    if (ownsRequiredTrain(state, rules, companyId) || !rules.requiresTrain(state, companyId))
        return undefined
    const purchase = new TrainPurchase(state, rules)
    const offers = [
        ...purchase.offers().map((offer) => offer.evaluation),
        ...purchase.marketOffers()
    ].flatMap((evaluation) => (evaluation.details ? [evaluation.details] : []))
    const cheapest = offers.toSorted((a, b) => a.price - b.price)[0]
    if (!cheapest) return undefined
    const { price, ...request } = cheapest
    return { ...request, expectedPrice: price }
}

/**
 * A company in receivership runs its operating step without a president: it lays nothing unless
 * its title names players to decide its track and stations, its receivers run its trains, its
 * earnings go where the title's receivership rules say, and it buys the train those rules choose
 * when it needs one. Every other decision is a system action.
 */
export class ReceivershipHandler<S extends State> implements MachineStateHandler<
    HydratedAction,
    S
> {
    constructor(
        private readonly step: OperatingStepState,
        private readonly handler: MachineStateHandler<HydratedAction, S>,
        private readonly rules: { trainRules: TrainRules; receivershipRules: ReceivershipRules }
    ) {}
    private receiver(state: S): string | undefined {
        const companyId = nextOperatingCompany(state)
        return companyId && inReceivership(state, companyId) ? companyId : undefined
    }
    /** The players the title names to act for the receiver in this step, if any. */
    private stepOperators(state: S, companyId: string): string[] | undefined {
        const step = ReceivershipDecidedSteps.find((decided) => decided === this.step)
        return step && this.rules.receivershipRules.stepOperators?.(state, companyId, step)
    }
    /** Whether players decide this step for the receiver rather than the receiver passing it. */
    private decided(state: S, companyId: string): boolean {
        return this.step === ReceiverDecision || !!this.stepOperators(state, companyId)?.length
    }
    private automatic(state: S, companyId: string): Automatic | undefined {
        switch (this.step) {
            case 'LayingTrack':
                return state.trackStep?.companyId === companyId &&
                    !state.trackStep.completed &&
                    !this.decided(state, companyId)
                    ? { schema: FinishTrack, fields: { companyId } }
                    : undefined
            case 'PlacingStation':
                return state.stationStep?.companyId === companyId &&
                    !state.stationStep.completed &&
                    !this.decided(state, companyId)
                    ? { schema: FinishStations, fields: { companyId } }
                    : undefined
            case 'RunningTrains':
                return undefined
            case 'DistributingEarnings':
                return undefined
            case 'BuyingTrains': {
                if (state.trainPurchaseStep?.companyId !== companyId) return undefined
                const purchase = this.rules.receivershipRules.trainPurchase(
                    state,
                    companyId,
                    this.rules.trainRules
                )
                return purchase
                    ? { schema: BuyTrain, fields: purchase }
                    : { schema: FinishOperatingTurn, fields: { companyId } }
            }
        }
    }
    isValidAction(action: HydratedAction, context: MachineContext<S>): boolean {
        const companyId = this.receiver(context.gameState)
        if (companyId && action.source === ActionSource.System) {
            const automatic = this.automatic(context.gameState, companyId)
            if (automatic && action.type === automatic.schema.properties.type.const) return true
        }
        return this.handler.isValidAction(action, context)
    }
    validActionsForPlayer(playerId: string, context: MachineContext<S>): string[] {
        const companyId = this.receiver(context.gameState)
        if (companyId && !this.decided(context.gameState, companyId)) return []
        return this.handler.validActionsForPlayer(playerId, context)
    }
    enter(context: MachineContext<S>): void {
        const receiver = this.receiver(context.gameState)
        const operators = receiver ? this.stepOperators(context.gameState, receiver) : undefined
        if (operators?.length) context.gameState.activePlayerIds = [...operators]
        this.handler.enter(context)
        const automatic = receiver ? this.automatic(context.gameState, receiver) : undefined
        // A step that finishes itself, as a station step with nothing to place does, needs no
        // second finish from the receiver; a step whose own system action comes first, as an 1861
        // company's loans are settled, is entered again once it has applied.
        if (automatic && !context.getPendingActions().length)
            context.addSystemAction(automatic.schema, automatic.fields)
    }
    onAction(action: HydratedAction, context: MachineContext<S>): string {
        return this.handler.onAction(action, context)
    }
}
