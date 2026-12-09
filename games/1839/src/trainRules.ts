import { trainsOwnedBy, type TrainRules } from '@tabletop/18xx'
import { isLocal } from './companies.js'
import { requireState1839 } from './state.js'
import {
    LocalTrainId1839,
    MajorTrainId1839,
    Phases1839,
    TrainDepot1839,
    TrainLimit1839
} from './trains.js'

export const TrainRules1839: TrainRules = {
    depot: TrainDepot1839,
    // A floated company ends every turn with a train (§8.3.5).
    requiresTrain: () => true,
    exchangePrice: () => undefined,
    availableDefinitions(state) {
        const next = TrainDepot1839.nextDefinitionId(state.trainInventory)
        return next ? TrainDepot1839.certificateDefinitions(next) : []
    },
    phaseAfterPurchase: (state, definitionId) =>
        Phases1839.phaseAfterPurchase(state.phaseId, definitionId),
    trainLimit: () => TrainLimit1839,
    // M trains are the majors', L trains the locals', and a 2× train counts as two (§16.3.2).
    limitReason(state, companyId, definitionId) {
        if (definitionId === MajorTrainId1839 && isLocal(companyId))
            return 'M trains are for major companies.'
        if (definitionId !== LocalTrainId1839) return undefined
        if (!isLocal(companyId)) return 'L trains are for local companies.'
        const owned = trainsOwnedBy(state, { kind: 'company', companyId }).length
        const size = TrainDepot1839.trainDefinition(definitionId).trainsPerCertificate ?? 1
        return owned + size > TrainLimit1839
            ? 'A 2× train counts as two trains of the three a company may own.'
            : undefined
    },
    purchaseLimit: () => 'unlimited',
    // A train left unrun as it rusts stays until it has run a route (§16.3.2.5).
    rustsAfterRun: (state, train) =>
        requireState1839(state).ranTrainIds.includes(train.id) ||
        (state.routeStep?.result?.routes ?? []).some(
            (route) => route.trainId === train.id && route.revenue > 0
        )
}
