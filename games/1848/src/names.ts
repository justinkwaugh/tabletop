import { titleNames } from '@tabletop/18xx'
import { BankOfEnglandId1848, Majors1848, Privates1848 } from './companies.js'

export const IpoPoolId1848 = 'initial-offering'
export const MarketPoolId1848 = 'open-market'
/** The Bank of England's charter, where its unsold shares wait and sold ones return (§12.4.2). */
export const BoeCharterPoolId1848 = 'boe-charter'

const PoolNames: Readonly<Record<string, string>> = {
    [IpoPoolId1848]: 'IPO',
    [MarketPoolId1848]: 'Bank Pool',
    [BoeCharterPoolId1848]: 'Bank of England'
}

export const KBonusSourceId1848 = 'K'

export const Names1848 = titleNames(
    Object.fromEntries([
        ...Majors1848.map((company) => [company.id, company.name]),
        ...Privates1848.map((company) => [company.id, company.name]),
        [BankOfEnglandId1848, 'Bank of England']
    ]),
    (poolId) => PoolNames[poolId],
    { [KBonusSourceId1848]: 'K-K bonus' }
)
