import {
    EighteenXXTransferTiming,
    controllingOwner,
    getCompany,
    privateOwner,
    privatePowerUsed,
    sameOwner,
    type CompanyDecisionState,
    type PrivatePowerRules,
    type PrivateTrackTerms
} from '@tabletop/18xx'
import { OodnadattaId } from './companies.js'
import { Map1848 } from './map.js'
import { PrivateClosurePhaseId1848, TradingPhaseId1848 } from './operating.js'
import { Phases1848 } from './trains.js'

/** The desert hexes, where the Oodnadatta's lay saves the £40 (§4.3). */
export const DesertIds1848: readonly string[] = Map1848.definition.locations
    .filter((location) => location.terrain?.kinds.includes('desert'))
    .map((location) => location.id)

const YellowTrackIds = ['18xx:7', '18xx:8', '18xx:9']

/**
 * The operating company that may use a private's power: one owning it, or one its owner directs,
 * from the first 3-train (§4.1).
 */
export function privatePowerCompany(
    state: CompanyDecisionState,
    privateCompanyId: string,
    playerId: string
): string | undefined {
    const companyId = EighteenXXTransferTiming.operatingCompany(state)
    if (
        !companyId ||
        getCompany(state, privateCompanyId).closed ||
        !Phases1848.isAtLeast(state.phaseId, TradingPhaseId1848)
    )
        return undefined
    const director = controllingOwner(state, companyId)
    const owner = privateOwner(state, privateCompanyId)
    if (director?.playerId !== playerId || !owner) return undefined
    return sameOwner(owner, { kind: 'company', companyId }) || sameOwner(owner, director)
        ? companyId
        : undefined
}

function oodnadattaTerms(
    state: CompanyDecisionState,
    playerId: string
): PrivateTrackTerms | undefined {
    const companyId = privatePowerCompany(state, OodnadattaId, playerId)
    if (!companyId || privatePowerUsed(state, OodnadattaId) || state.machineState !== 'LayingTrack')
        return undefined
    return {
        companyId,
        locationIds: DesertIds1848.filter((id) => !state.tileInventory.placements[id]),
        definitionIds: YellowTrackIds,
        payer: { kind: 'company', companyId },
        connected: true,
        countsAsOrdinaryLay: true,
        terrainDiscount: 40
    }
}

export const PrivatePowerRules1848: PrivatePowerRules = {
    trackTerms(state, privateCompanyId, playerId) {
        return privateCompanyId === OodnadattaId ? oodnadattaTerms(state, playerId) : undefined
    },
    earlyTrainCompany: () => undefined,
    // The Oodnadatta kept open for its unused power closes as the power is used (§4.3).
    afterTrackLay: (state, privateCompanyId) => ({
        payments: [],
        closedPrivateIds:
            privateCompanyId === OodnadattaId &&
            Phases1848.isAtLeast(state.phaseId, PrivateClosurePhaseId1848)
                ? [OodnadattaId]
                : []
    })
}
