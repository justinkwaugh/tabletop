import { floatedCompaniesInMarketOrder, type StockState } from '@tabletop/18xx'
import { isLocal } from './companies.js'
import { Market1839 } from './stockMarket.js'

/** Floated companies in operating order: majors, then locals, each by price (§8.2). */
export function companyOrder1839(state: Pick<StockState, 'companies' | 'stockMarket'>): string[] {
    const order = floatedCompaniesInMarketOrder(Market1839, state)
    return [...order.filter((id) => !isLocal(id)), ...order.filter(isLocal)]
}

/** Every company with a marker, floated or not, in operating order (§7.1). */
export function marketOrder1839(state: Pick<StockState, 'stockMarket'>): string[] {
    const order = Market1839.order(state.stockMarket)
    return [...order.filter((id) => !isLocal(id)), ...order.filter(isLocal)]
}
