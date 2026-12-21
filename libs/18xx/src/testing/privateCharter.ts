import type { FinancialState, Owner } from '../finance/finance.js'

/** Adds an open private company with its charter, held by the owner. */
export function addPrivateCharter(
    state: Pick<FinancialState, 'companies' | 'certificates'>,
    privateCompanyId: string,
    owner: Owner
): void {
    state.companies.push({ id: privateCompanyId, kind: 'private' })
    state.certificates.push({
        id: `${privateCompanyId}:charter`,
        companyId: privateCompanyId,
        kind: 'private',
        owner
    })
}
