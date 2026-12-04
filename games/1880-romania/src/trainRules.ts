import {
    FinalTrainRoundField,
    trainMarker,
    type TrainMarker,
    type TrainRules
} from '@tabletop/18xx'
import { isAmiraCompany } from './amira.js'
import { Electroputere } from './privatePowers.js'
import { requireStateRomania, type HydratedStateRomania } from './state.js'
import { MajorIdsRomania } from './stock.js'
import { PhasesRomania, RestoredTwoId, TenderId, TrainDepotRomania } from './trains.js'

export const LastSixEReason = 'The last 6E-train has left the bank'

/**
 * The train purchase marker (§II.4, §VII.3.8, §VII.3.10, §IX): the last train of a kind, bought
 * or exported, brings a stock round, the company then buying on; the last 6E-train brings the
 * final stock round and starts the three last rounds, the marker company's turn the game's last.
 * Restored 2-trains bring no stock round and are never exported, nor are the 8E-trains. After the
 * final stock round the 8-trains bring none (as 18xx.games has it; the rules are silent). When
 * the 3+3-trains are exported with Electroputere still open, one stays for its exchange.
 */
export const TrainMarkerRomania: TrainMarker<HydratedStateRomania> =
    trainMarker<HydratedStateRomania>(
        {
            depot: TrainDepotRomania,
            phases: PhasesRomania,
            get majorIds(): readonly string[] {
                return MajorIdsRomania
            },
            restoredTwos: { definitionId: RestoredTwoId, fromPhaseId: 'C2' },
            noStockRoundIds: [RestoredTwoId, '8', '8E'],
            neverRemovedIds: [RestoredTwoId, '8E'],
            finalTrainId: '6E',
            finalRound: FinalTrainRoundField,
            finalRounds: 3,
            keptBack: (state, definitionId): number => Electroputere.keptBack(state, definitionId),
            endingReason: LastSixEReason
        },
        requireStateRomania
    )

/** REMAR's tender counts toward no limit and meets no train obligation (§II.3.1 P5). */
const isTender = (definitionId: string) => definitionId === TenderId

export const TrainRulesRomania: TrainRules = {
    ...TrainMarkerRomania.trainRules,
    // Amira's companies lease theirs and never buy (§XI.3).
    requiresTrain: (state, companyId) =>
        !isAmiraCompany(state, companyId) &&
        TrainMarkerRomania.trainRules.requiresTrain(state, companyId),
    countsForLimit: (_state, train) => !isTender(train.definitionId),
    // Each share company must own a train at the end of its turn; a restored 2-train does not
    // count (§VII.3.8).
    satisfiesRequirement: (_state, train) =>
        train.definitionId !== RestoredTwoId && !isTender(train.definitionId)
}

/** The kind of new train the bank sells now; restored 2-trains aside (§VII.3.8). */
export const trainOnSale = TrainMarkerRomania.trainOnSale
