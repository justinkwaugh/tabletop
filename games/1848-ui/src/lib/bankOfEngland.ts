import {
    BankOfEnglandId1848,
    BoeEndLoans1848,
    BoePrices1848,
    LoanSupply1848,
    MajorIds1848,
    SharesPerCompany1848,
    boeIncome,
    boePrice,
    type HydratedState1848
} from '@tabletop/1848'
import { companyLoans, finiteCashOwnedBy, loansOutstanding } from '@tabletop/18xx'

/** A space of the Bank of England's loan track: the price it shows once that many loans are out. */
export type BoeTrackSpace = {
    loans: number
    price: number
    /** The space the Bank of England's price stands on now. */
    current: boolean
    /** Lending the loan that uncovers it ends the game (§13.1). */
    endsGame: boolean
    /** Covered by a loan marker still in the bank. */
    taken: boolean
}

/** What the Bank of England's panel shows: its loan track, its lending, its takings and owners. */
export type BankOfEnglandView = {
    track: readonly BoeTrackSpace[]
    loans: number
    supply: number
    /** Loans left to lend before the one that ends the game. */
    loansBeforeEnd: number
    price: number
    cash: number
    income: number
    perShare: number
    /** The companies that have borrowed, with their loans, those in receivership included. */
    borrowers: readonly { companyId: string; loans: number }[]
    stationLocationIds: readonly string[]
}

export function bankOfEnglandView(state: HydratedState1848): BankOfEnglandView {
    const loans = loansOutstanding(state)
    const income = boeIncome(state)
    return {
        track: BoePrices1848.map((price, index) => ({
            loans: index,
            price,
            current: index === loans,
            endsGame: index === BoeEndLoans1848,
            taken: index < loans
        })),
        loans,
        supply: LoanSupply1848,
        loansBeforeEnd: Math.max(0, BoeEndLoans1848 - loans),
        price: boePrice(state),
        cash: finiteCashOwnedBy(state, { kind: 'company', companyId: BankOfEnglandId1848 }),
        income,
        perShare: income / SharesPerCompany1848,
        borrowers: MajorIds1848.flatMap((companyId) => {
            const count = companyLoans(state, companyId)
            return count ? [{ companyId, loans: count }] : []
        }),
        stationLocationIds: state.stations.flatMap((station) =>
            station.companyId === BankOfEnglandId1848 && station.status === 'placed'
                ? [station.position.locationId]
                : []
        )
    }
}
