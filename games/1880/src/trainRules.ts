import {
    BoughtTrainMark,
    RemovedTrainsMark,
    closePrivate,
    getCompany,
    privateOwner,
    settleCashPayments,
    trainMarker,
    type TrainMarker,
    type TrainPurchaseState,
    type TrainRules
} from '@tabletop/18xx'
import { P0Id, P0Payments } from './companies.js'
import { Rocket1880 } from './privatePowers.js'
import { requireState1880, type HydratedState1880 } from './state.js'
import { MajorIds1880 } from './stock.js'
import { Phases1880, RestoredTwoId, TrainDepot1880 } from './trains.js'

export { BoughtTrainMark, RemovedTrainsMark }

export const LastEightReason = 'The last 8-train has left the bank'

/** P0's last payment, which comes unclaimed with the last 3+3-train (§VI). */
const LastP0Payment = 100

/** Pays P0's owner its one-off payment; P0 then closes (§VI). */
export function payP0(state: HydratedState1880, amount: number): void {
    const owner = privateOwner(state, P0Id)
    if (owner?.kind === 'player')
        settleCashPayments(state, [{ from: { kind: 'bank' }, to: owner, amount }])
    closePrivate(state, P0Id)
}

/** The P0 payment the last train of this kind earns, if P0 is still open (§VI). */
export function p0Payment(state: TrainPurchaseState, definitionId: string): number | undefined {
    const payment = P0Payments.find((entry) => entry.definitionId === definitionId)
    return payment && !getCompany(state, P0Id).closed ? payment.amount : undefined
}

/**
 * The train marker (§X, §XII, §XV): trains whose running out brings no share round are the 2R,
 * 8E and 10; the 2R and 10 never leave for going unbought, nor any train once the first 8E-train
 * is bought or both removed; the last 8-train starts the three final rounds. When the 4-trains
 * leave with the Rocket of China still open, one stays for its forced exchange (R53). Finishing
 * when the trains on sale are due to leave removes them, and the company buys on after them:
 * after the share round they bring, or at once after the 8E-trains, as 18xx.games has it (the
 * designers have not ruled; owner's choice). The last 3+3-train pays P0 its ¥100 if no earlier
 * payment was taken (§VI).
 */
export const TrainMarker1880: TrainMarker<HydratedState1880> = trainMarker<HydratedState1880>(
    {
        depot: TrainDepot1880,
        phases: Phases1880,
        majorIds: MajorIds1880,
        restoredTwos: { definitionId: RestoredTwoId, fromPhaseId: 'C2' },
        noStockRoundIds: [RestoredTwoId, '8E', '10'],
        neverRemovedIds: [RestoredTwoId, '10'],
        removalsEnded: (state) => TrainDepot1880.remaining(state.trainInventory, '8E') !== 2,
        finalTrainId: '8',
        finalRound: {
            read: (state) => state.lastEightRound,
            record(state, round) {
                state.lastEightRound = round
            }
        },
        finalRounds: 3,
        keptBack: (state, definitionId): number => Rocket1880.keptBack(state, definitionId),
        afterLastOfKind(state, definitionId) {
            if (p0Payment(state, definitionId) === LastP0Payment) payP0(state, LastP0Payment)
        },
        endingReason: LastEightReason
    },
    requireState1880
)

export const TrainRules1880: TrainRules = TrainMarker1880.trainRules

/** The kind of new train the bank sells now; restored 2-trains aside (§X). */
export const trainOnSale = TrainMarker1880.trainOnSale

/**
 * What the last train of a kind leaving the bank brings: a share round, the company resuming its
 * turn after it, and from the last 8-train the game's final rounds (§XII, §XV).
 */
export const afterLastOfKind = TrainMarker1880.afterLastOfKind
