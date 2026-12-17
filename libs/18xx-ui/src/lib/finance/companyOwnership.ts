import {
    controllingOwner,
    inReceivership,
    presidentCertificate,
    sameOwner,
    signedShares,
    type FinancialState,
    type Owner
} from '@tabletop/18xx'

export type CompanyOwnership = {
    owner: Owner
    poolId?: string
    shares: number
    certificateNumbers: number[]
}

export function holdsReceiverPresidentCertificate(
    state: FinancialState,
    companyId: string,
    poolId: string
): boolean {
    return (
        inReceivership(state, companyId) &&
        presidentCertificate(state, companyId)?.poolId === poolId
    )
}

export function isInvestor(owner: Owner, companyId: string): boolean {
    return owner.kind === 'player' || (owner.kind === 'company' && owner.companyId !== companyId)
}

export function hasInvestors(state: FinancialState, companyId: string): boolean {
    return ownershipRows(state, companyId, []).some((row) => isInvestor(row.owner, companyId))
}

export function companyOwnership(
    state: FinancialState & { players: readonly { playerId: string }[] },
    companyId: string,
    retainedOwners: readonly Owner[] = []
): CompanyOwnership[] {
    const rows = ownershipRows(state, companyId, retainedOwners)
    const players = state.players.flatMap(({ playerId }) =>
        rows.filter((row) => row.owner.kind === 'player' && row.owner.playerId === playerId)
    )
    const investors: CompanyOwnership[] = []
    const corporate = rows.filter(
        (row) => row.owner.kind === 'company' && isInvestor(row.owner, companyId)
    )
    for (const row of players) {
        investors.push(row)
        for (const entry of corporate) {
            const investorId = entry.owner.kind === 'company' ? entry.owner.companyId : undefined
            const controller =
                investorId && state.companies.some((candidate) => candidate.id === investorId)
                    ? controllingOwner(state, investorId)
                    : undefined
            if (controller && sameOwner(controller, row.owner)) investors.push(entry)
        }
    }
    for (const entry of corporate) if (!investors.includes(entry)) investors.push(entry)
    return [...investors, ...rows.filter((row) => !isInvestor(row.owner, companyId))]
}

function ownershipRows(
    state: FinancialState,
    companyId: string,
    retainedOwners: readonly Owner[]
): CompanyOwnership[] {
    const rows: CompanyOwnership[] = []
    for (const certificate of state.certificates) {
        if (certificate.kind === 'private' || certificate.companyId !== companyId) continue
        let row = rows.find(
            (entry) =>
                sameOwner(entry.owner, certificate.owner) && entry.poolId === certificate.poolId
        )
        if (!row) {
            row = {
                owner: certificate.owner,
                poolId: certificate.poolId,
                shares: 0,
                certificateNumbers: []
            }
            rows.push(row)
        }
        row.shares += signedShares(certificate)
        if (certificate.kind === 'share' && certificate.number !== undefined)
            row.certificateNumbers.push(certificate.number)
    }
    for (const owner of retainedOwners) {
        if (!rows.some((row) => sameOwner(row.owner, owner))) {
            rows.push({ owner, shares: 0, certificateNumbers: [] })
        }
    }
    for (const row of rows) row.certificateNumbers.sort((a, b) => a - b)
    return rows
}
