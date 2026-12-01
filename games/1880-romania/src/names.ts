import { titleNames } from '@tabletop/18xx'
import { ForeignInvestorsRomania, MajorsRomania, PrivatesRomania } from './companies.js'

/** The bank's shares on sale: there is no bank pool, sold shares return here (§VI.4). */
export const BankPoolIdRomania = 'bank'
/** Each company's shares beneath the "100% operating capital" card, on sale from phase B (§IV). */
export const ReservePoolIdRomania = 'reserve'
/** Route bonuses (§II.3.1 P4). */
export const DanubeBonusId = 'danube-port'

/** Amira's director's certificates (§XI.3). */
export const AmiraPoolIdRomania = 'amira'

const PoolNames: Readonly<Record<string, string>> = {
    [BankPoolIdRomania]: 'Bank',
    [ReservePoolIdRomania]: 'Reserved',
    [AmiraPoolIdRomania]: 'Amira'
}

export const NamesRomania = titleNames(
    Object.fromEntries([
        ...MajorsRomania.map((company) => [company.id, company.name]),
        ...PrivatesRomania.map((company) => [company.id, company.name]),
        ...ForeignInvestorsRomania.map((investor) => [investor.id, investor.name])
    ]),
    (poolId) => PoolNames[poolId],
    { [DanubeBonusId]: 'Danube port' }
)
