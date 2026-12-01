import { RailwayMapState, routeRevenue, sharesOwned, type CashPayment } from '@tabletop/18xx'
import type { HydratedState1848 } from './state.js'
import { BankOfEnglandId1848, SharesPerCompany1848 } from './companies.js'
import { Map1848 } from './map.js'
import { TileSet1848 } from './tiles.js'
import { Phases1848, revenueStage1848 } from './trains.js'

/** The Bank of England's least total dividend by phase colour: £0, £100, £200, £300 (§5.4.3). */
const BasicIncome: Readonly<Record<string, number>> = {
    yellow: 0,
    green: 100,
    brown: 200,
    gray: 300
}

/** The colour of the phase, whose basic income the Bank of England pays. */
function phaseColor(phaseId: string): string {
    const colors = Phases1848.phase(phaseId).tileColors
    return colors[colors.length - 1]
}

/**
 * The Bank of England's income: its phase's basic income and the value of the city under each of
 * its stations, each counted (§5.4.3, §5.5.7).
 */
export function boeIncome(state: HydratedState1848): number {
    const mapState = new RailwayMapState(Map1848, TileSet1848, state.tileInventory)
    const stage = revenueStage1848(state.phaseId)
    const cities = state.stations.reduce((sum, station) => {
        if (station.companyId !== BankOfEnglandId1848 || station.status !== 'placed') return sum
        const node = mapState
            .tile(station.position.locationId)
            .face.nodes.find((entry) => entry.id === station.position.nodeId)
        return node && node.kind !== 'junction' ? sum + routeRevenue(node.revenue, stage) : sum
    }, 0)
    return BasicIncome[phaseColor(state.phaseId)] + cities
}

/** The players holding Bank of England shares, and how many each holds (§5.4.2). */
export function boeHoldings(state: HydratedState1848): { playerId: string; shares: number }[] {
    return state.players.flatMap(({ playerId }) => {
        const shares = sharesOwned(state, BankOfEnglandId1848, { kind: 'player', playerId })
        return shares ? [{ playerId, shares }] : []
    })
}

/** The Bank of England's dividend, a tenth of its income to each share players hold (§5.4.3). */
export function boeDividendPayments(state: HydratedState1848): CashPayment[] {
    const perShare = boeIncome(state) / SharesPerCompany1848
    if (!perShare) return []
    return boeHoldings(state).map(({ playerId, shares }) => ({
        from: { kind: 'bank' as const },
        to: { kind: 'player' as const, playerId },
        amount: shares * perShare
    }))
}
