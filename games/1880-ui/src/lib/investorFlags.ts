import { investorFlags } from '@tabletop/18xx-ui'

/** Each foreign investor's country (§VII). */
const Investors = investorFlags({
    A1: 'russia',
    A2: 'japan',
    A3: 'belgium',
    A4: 'germany',
    A5: 'unitedKingdom',
    A6: 'portugal',
    A7: 'france'
})

export const investorToken = Investors.token
export const investorFlag = Investors.flag
