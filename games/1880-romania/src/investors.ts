import { foreignInvestors, type ForeignInvestors } from '@tabletop/18xx'
import { isAmiraCompany } from './amira.js'
import { ForeignInvestorsRomania } from './companies.js'
import { MapRomania } from './map.js'
import { BankPoolIdRomania } from './names.js'
import type { HydratedStateRomania } from './state.js'
import { MajorIdsRomania } from './stock.js'
import { TileSetRomania } from './tiles.js'
import { TrainDepotRomania, PhasesRomania } from './trains.js'
import { trainOnSale } from './trainRules.js'

/** Foreign investors build and lease trains until the end of phase B1 (§VII.1). */
export function investorsActive(state: { phaseId: string }): boolean {
    return !PhasesRomania.isAtLeast(state.phaseId, 'B2')
}

/**
 * The foreign investors (§II.3.2, §V.2, §VII.1, §VII.3.7): chosen free after the auction, each
 * leases the train on sale, lays one tile and withholds until the end of phase B1, and merges
 * once its track joins a station of the company whose share it reserves.
 */
export const InvestorsRomania: ForeignInvestors<HydratedStateRomania> =
    foreignInvestors<HydratedStateRomania>({
        investors: ForeignInvestorsRomania,
        get majorIds() {
            return MajorIdsRomania
        },
        map: MapRomania,
        tileSet: TileSetRomania,
        depot: TrainDepotRomania,
        onSalePoolId: BankPoolIdRomania,
        active: investorsActive,
        trainOnSale: (state) => trainOnSale(state),
        // Amira's companies lease the train on sale as investors do, to the end (§XI.3).
        alsoLeases: (state, companyId) => isAmiraCompany(state, companyId)
    })
