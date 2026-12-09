import { SoldShareRedemption, getCompany } from '@tabletop/18xx'
import { isPublicCompany } from './companies.js'
import { companyOrder1839 } from './order.js'
import { BankPoolId1839 } from './names.js'
import { StockRoundRules1839 } from './stockRound.js'
import { requireState1839, type HydratedState1839 } from './state.js'
import { Market1839 } from './stockMarket.js'

/**
 * Directors redeem shares just sold before the price moves, and pool shares on their turn (§7.4).
 * A company raising money for its own purchase does not buy back what it sells (§8.4.1).
 */
export const Redemption1839 = new SoldShareRedemption<HydratedState1839>({
    market: Market1839,
    poolId: BankPoolId1839,
    direction: 'left',
    roundRules: StockRoundRules1839,
    companyOrder: companyOrder1839,
    requireState: requireState1839,
    raisesMoney(stateObject, companyId) {
        const state = requireState1839(stateObject)
        return [state.trainFunding?.purchase.companyId, state.companyFee?.companyId].includes(
            companyId
        )
    },
    mayRedeem: (state, companyId) => {
        const company = getCompany(state, companyId)
        return isPublicCompany(companyId) && !!company.floated && !company.closed
    }
})
