import { EighteenNinetyFourCharters } from './charters.js'
import { EighteenNinetyFourMarket } from './stockMarket.js'
import { payOrWithholdEarningsRules, type EarningsRules } from '@tabletop/18xx'

// IPO shares pay the company and bank pool shares pay nobody; shares in the company's own
// treasury pay it as their holder (§7.3.6). A payout moves the price one space, in the gray area
// too: the extra space of §10.1 belongs to the end of a stock round (§10.2).
export const EighteenNinetyFourEarningsRules: EarningsRules = payOrWithholdEarningsRules(
    EighteenNinetyFourMarket,
    EighteenNinetyFourCharters,
    {
        unpaidPoolIds: ['open-market'],
        companyPoolIds: ['initial-offering']
    }
)
