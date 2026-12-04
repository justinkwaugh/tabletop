import { assert, assertExists } from '@tabletop/common'
import * as Type from 'typebox'
import type { EndingState, GameEnding } from '../ending/gameEnding.js'
import type { HydratedEighteenXXState } from '../game/eighteenXXState.js'
import { exportDepotTrains, type TrainExport } from '../operating/exportTrains.js'
import { hasTurnMark, markTurn } from '../operating/finishOperatingTurn.js'
import { nextOperatingCompany } from '../operating/operatingSet.js'
import { interruptForStockRound } from '../operating/stockRoundInterruption.js'
import type { PhaseTable } from '../phases/phaseTable.js'
import { trainsOwnedBy, type TrainPurchaseState } from './train.js'
import type { TrainDepot } from './trainDepot.js'
import type { TrainRules } from './trainPurchase.js'

/**
 * The train marker of 1880: China (§X, §XII, §XV) and 1880 Romania (§II.4, §VII.3.8–VII.3.10,
 * §IX): operating rounds run on endlessly; each new train bought from the bank moves the marker to
 * the buying company; when the marker company finishes a turn without buying, a whole round has
 * passed unbought and the trains on sale leave the game, each as though bought; the last train of
 * a kind interrupts the operating turn for a stock round; and the last of the game's final kind
 * starts the three last rounds, ending after the marker company's turn.
 */

const Id = Type.String({ minLength: 1 })

export const TrainMarkerFields = {
    /** The company that last bought a new train from the bank. */
    trainMarker: Type.Optional(Id)
}
export type TrainMarkerRecords = Type.Static<Type.TObject<typeof TrainMarkerFields>>

/** The final rounds' start, recorded where the title keeps it. */
export interface FinalTrainRound<S> {
    read(state: S): number | undefined
    record(state: S, round: number): void
}

/** A Field for the round in which the last of the final kind of train left the bank. */
export const FinalTrainRoundFields = {
    /** The operating round in which the last train of the game's final kind left the bank. */
    finalTrainRound: Type.Optional(Type.Integer({ minimum: 1 }))
}
export type FinalTrainRoundRecords = Type.Static<Type.TObject<typeof FinalTrainRoundFields>>
export const FinalTrainRoundField: FinalTrainRound<FinalTrainRoundRecords> = {
    read: (state) => state.finalTrainRound,
    record(state, round) {
        state.finalTrainRound = round
    }
}

/** Marks the train-marker company's turn once it has bought from the bank. */
export const BoughtTrainMark = 'bought-new-train'
/** Marks the turn in which the trains on sale were removed, so its company may then finish. */
export const RemovedTrainsMark = 'removed-unbought-trains'

export type TrainMarkerState = HydratedEighteenXXState & TrainMarkerRecords

export interface TrainMarkerRules<S extends TrainMarkerState> {
    depot: TrainDepot
    phases: PhaseTable
    /** The companies that buy trains; others, such as foreign investors, lease theirs. */
    majorIds: readonly string[]
    /** The restored 2-trains: on sale beside the rest, one a company, not a required train. */
    restoredTwos?: { definitionId: string; fromPhaseId: string }
    /** Trains whose running out brings no stock round. */
    noStockRoundIds: readonly string[]
    /** Trains never removed for going unbought. */
    neverRemovedIds: readonly string[]
    /** Whether unbought trains no longer leave, as 1880's after the first 8E-train. */
    removalsEnded?(state: S): boolean
    /** The kind whose last train starts the game's three final rounds: 1880's 8, Romania's 6E. */
    finalTrainId: string
    finalRound: FinalTrainRound<S>
    /** The rounds every company still operates after the final train's round. */
    finalRounds: number
    /** The trains of the kind kept back as the rest leave, for a private's forced exchange. */
    keptBack?(state: S, definitionId: string): number
    /** What else the last train of a kind brings, such as 1880's P0 payment. */
    afterLastOfKind?(state: S, definitionId: string): void
    /** The reason the game ends, for its history. */
    endingReason: string
}

export interface TrainMarker<S extends TrainMarkerState> {
    trainRules: TrainRules
    trainOnSale(state: TrainPurchaseState): string
    afterLastOfKind(state: S, definitionId: string, companyId: string, resumeState?: string): void
    /** The game's end: after the final rounds, the marker company's turn the last. */
    endingTrigger(state: EndingState): GameEnding | undefined
}

export function trainMarker<S extends TrainMarkerState>(
    rules: TrainMarkerRules<S>,
    requireState: (state: object) => S
): TrainMarker<S> {
    const { depot, phases } = rules
    const restoredTwoId = rules.restoredTwos?.definitionId
    const remaining = (state: TrainPurchaseState, definitionId: string) =>
        depot.remaining(state.trainInventory, definitionId)

    function trainOnSale(state: TrainPurchaseState): string {
        const definitionId = depot.nextDefinitionId(state.trainInventory)
        assertExists(definitionId, 'The bank always sells a train')
        return definitionId
    }

    function restoredTwosOnSale(state: TrainPurchaseState): boolean {
        const restored = rules.restoredTwos
        return (
            !!restored &&
            phases.isAtLeast(state.phaseId, restored.fromPhaseId) &&
            remaining(state, restored.definitionId) !== 0
        )
    }

    /**
     * Whether the train-marker company, finishing without buying, ends a whole round without a
     * new train: the trains on sale then leave the game. Not again in the turn they first left.
     */
    function removalDue(state: S, companyId: string): boolean {
        return (
            state.trainMarker === companyId &&
            !hasTurnMark(state, BoughtTrainMark) &&
            !hasTurnMark(state, RemovedTrainsMark) &&
            !rules.removalsEnded?.(state) &&
            !rules.neverRemovedIds.includes(trainOnSale(state))
        )
    }

    /**
     * What the last train of a kind leaving the bank brings, bought, removed or taken by a
     * private's exchange: a stock round, the company resuming its turn after it where it was,
     * and from the last of the final kind the game's final rounds. A stock round already due is
     * not brought twice.
     */
    function afterLastOfKind(
        state: S,
        definitionId: string,
        companyId: string,
        resumeState = 'BuyingTrains'
    ): void {
        if (definitionId === rules.finalTrainId) {
            const set = state.operatingSet
            assertExists(set, 'The last final train leaves in an operating round')
            rules.finalRound.record(state, set.roundNumber)
        }
        rules.afterLastOfKind?.(state, definitionId)
        if (!rules.noStockRoundIds.includes(definitionId) && !state.stockRoundInterruption)
            interruptForStockRound(state, companyId, resumeState)
    }

    /**
     * The trains on sale leave the game, each as though bought, so that the first of a kind
     * starts its phase; a stock round follows. Trains kept back for a private's forced exchange
     * stay in the bank.
     */
    function removeUnboughtTrains(state: S, companyId: string): TrainExport {
        const definitionId = trainOnSale(state)
        const count = remaining(state, definitionId)
        assert(count !== 'unlimited', 'Only a finite supply is removed')
        const kept = rules.keptBack?.(state, definitionId) ?? 0
        assert(count > kept, 'The first of the removed trains starts its phase')
        markTurn(state, RemovedTrainsMark)
        const removed = exportDepotTrains(
            state,
            trainRules,
            Array.from({ length: count - kept }, () => definitionId),
            { machineState: 'BuyingTrains', companyId }
        )
        afterLastOfKind(state, definitionId, companyId)
        return removed
    }

    const trainRules: TrainRules = {
        depot,
        exchangePrice: () => undefined,
        // Each major must own a train at the end of its turn; a restored 2-train does not count.
        requiresTrain: (_state, companyId) => rules.majorIds.includes(companyId),
        satisfiesRequirement: (_state, train) => train.definitionId !== restoredTwoId,
        availableDefinitions: (state) => [
            trainOnSale(state),
            ...(restoredTwoId && restoredTwosOnSale(state) ? [restoredTwoId] : [])
        ],
        limitReason(state, companyId, definitionId) {
            if (!rules.majorIds.includes(companyId)) return 'Foreign investors lease their trains.'
            if (
                definitionId === restoredTwoId &&
                trainsOwnedBy(state, { kind: 'company', companyId }).some(
                    (train) => train.definitionId === restoredTwoId
                )
            )
                return 'A company owns at most one restored 2-train.'
            return undefined
        },
        phaseAfterPurchase: (state, definitionId) =>
            phases.phaseAfterPurchase(state.phaseId, definitionId),
        trainLimit: (state) => phases.phase(state.phaseId).trainLimit,
        purchaseLimit: () => 'unlimited',
        // Finishing when the trains on sale are due to leave removes them, and the company buys
        // on after them: after the stock round they bring.
        declineResumes: (state, companyId) => removalDue(requireState(state), companyId),
        declineTrains(stateObject, companyId) {
            const state = requireState(stateObject)
            return removalDue(state, companyId) ? removeUnboughtTrains(state, companyId) : undefined
        },
        // A new train from the bank moves the train marker, until the last of the final kind;
        // the last of a kind brings a stock round.
        afterTrainsDepart(stateObject, departures) {
            const state = requireState(stateObject)
            for (const departure of departures) {
                if (departure.cause !== 'purchase' || departure.owner) continue
                if (departure.definitionId === restoredTwoId) continue
                const companyId = nextOperatingCompany(state)
                assertExists(companyId, 'A train is bought in an operating turn')
                if (rules.finalRound.read(state) === undefined) state.trainMarker = companyId
                markTurn(state, BoughtTrainMark)
                // The bought train is still counted in the bank as its departure settles.
                if (remaining(state, departure.definitionId) === 1)
                    afterLastOfKind(state, departure.definitionId, companyId)
            }
            return []
        }
    }

    function endingTrigger(stateObject: EndingState): GameEnding | undefined {
        const state = requireState(stateObject)
        const round = rules.finalRound.read(state)
        if (round === undefined) return undefined
        const set = state.operatingSet
        assertExists(set, 'The last final train leaves in an operating round')
        assertExists(state.trainMarker, 'The last final train leaves the train marker in place')
        return {
            reason: rules.endingReason,
            finalOperatingSet: set.number,
            finalOperatingRound: round + rules.finalRounds,
            finalCompanyId: state.trainMarker
        }
    }

    return { trainRules, trainOnSale, afterLastOfKind, endingTrigger }
}
