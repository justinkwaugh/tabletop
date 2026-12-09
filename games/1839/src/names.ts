import { isTreasuryPoolId, titleNames } from '@tabletop/18xx'
import { GovernmentId1839 } from './ids.js'
import { Privates1839, PublicCompanies1839 } from './companies.js'

export const IpoPoolId1839 = 'initial-offering'
export const BankPoolId1839 = 'open-market'

const PoolNames: Readonly<Record<string, string>> = {
    [IpoPoolId1839]: 'IPO',
    [BankPoolId1839]: 'Bank Pool'
}

export const Names1839 = titleNames(
    Object.fromEntries([
        ...PublicCompanies1839.map((company) => [company.id, company.name]),
        ...Privates1839.map((company) => [company.id, company.name]),
        [GovernmentId1839, 'Nederlandse Spoorwegen']
    ]),
    (poolId) => (isTreasuryPoolId(poolId) ? 'Treasury' : PoolNames[poolId])
)
