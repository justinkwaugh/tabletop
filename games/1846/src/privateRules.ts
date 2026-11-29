import {
    privateOwner,
    privateOwningCompany,
    type PrivateHoldings,
    type PrivatePowerRules,
    type PrivateRules
} from '@tabletop/18xx'
import { CompanyDescriptions1846 } from './companyDescriptions.js'

/** Privates close as phase III begins; the Mail Contract survives in a railroad's hands. */
export const PrivateRules1846: PrivateRules = {
    exchangeTerms: () => undefined,
    phaseEffects(state) {
        if (state.phaseId !== 'III') return []
        return state.companies.flatMap((company) =>
            company.kind === 'private' &&
            !company.closed &&
            !(company.id === 'MAIL' && privateOwningCompany(state, company.id))
                ? [{ kind: 'close' as const, privateCompanyId: company.id }]
                : []
        )
    },
    operationEffects: () => [],
    description: (_state, id) => CompanyDescriptions1846[id] ?? '',
    blocking: privateReservesTrack
}

/**
 * The Michigan Central's and Ohio & Indiana's hexes stay closed to tiles from setup until the
 * private is bought by a corporation or removed: left out at setup, or closed (§6.47).
 */
export function privateReservesTrack(state: PrivateHoldings, privateCompanyId: string): boolean {
    return (
        state.companies.some((company) => company.id === privateCompanyId && !company.closed) &&
        privateOwner(state, privateCompanyId)?.kind !== 'company'
    )
}

/** 1846's private powers are title actions, not the family's tile, train and marker powers. */
export const PrivatePowerRules1846: PrivatePowerRules = {
    trackTerms: () => undefined,
    earlyTrainCompany: () => undefined
}
