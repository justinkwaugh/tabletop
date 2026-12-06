import {
    certificatesInPool,
    getCompany,
    totalCertificateShares,
    type ShareCertificate,
    type StockRules,
    type StockState
} from '@tabletop/18xx'
import { holdsReceiverPresidentCertificate } from '../finance/companyOwnership.js'

/** A company's shares in the bank pool, the price of one, and whether its president's certificate is there. */
export type BankShareLot = { companyId: string; shares: number; price?: number; president: boolean }

type BankStockRules = Pick<StockRules, 'purchaseTerms'>

/**
 * The shares sold from the bank pool, with the president's certificate of a company in receivership
 * that lies there.
 */
export function bankShares(
    state: StockState,
    rules: BankStockRules,
    poolId: string
): BankShareLot[] {
    const certificates = certificatesInPool(state, poolId).filter(
        (certificate) => certificate.kind === 'share'
    )
    return [...new Set(certificates.map(({ companyId }) => companyId))].flatMap((companyId) => {
        const company = getCompany(state, companyId)
        if (!company.started || company.closed) return []
        const president = holdsReceiverPresidentCertificate(state, companyId, poolId)
        const held = certificates.filter((certificate) => certificate.companyId === companyId)
        const sold = held.flatMap((certificate) => {
            const price = salePrice(state, rules, certificate)
            return price === undefined ? [] : [{ certificate, price }]
        })
        const listed = held.filter(
            (certificate) =>
                (president && certificate.president) ||
                sold.some((sale) => sale.certificate === certificate)
        )
        if (!listed.length) return []
        const [smallest] = sold.toSorted((a, b) => a.certificate.shares - b.certificate.shares)
        return [
            {
                companyId,
                shares: totalCertificateShares(listed),
                // 18MEX rounds an odd NdM price down for one 5% share (3.2).
                ...(smallest
                    ? { price: Math.floor(smallest.price / smallest.certificate.shares) }
                    : {}),
                president
            }
        ]
    })
}

/** What a player pays for the certificate. Some titles refuse a player in debt but no one else. */
function salePrice(
    state: StockState,
    rules: BankStockRules,
    certificate: ShareCertificate
): number | undefined {
    for (const { playerId } of state.players) {
        const terms = rules.purchaseTerms(state, certificate, { kind: 'player', playerId })
        if (typeof terms !== 'string') return terms.price
    }
    return undefined
}
