import { investorFlags } from '@tabletop/18xx-ui'

/** Each foreign investor's country (§II.3.2). */
const Investors = investorFlags({
    F1: 'austriaHungary',
    F2: 'russia',
    F3: 'unitedKingdom',
    F4: 'serbia',
    F5: 'france',
    F6: 'germany'
})

export const investorToken = Investors.token
export const investorFlag = Investors.flag
