import {
    companyMarketSpaceId,
    directsWithPrivate,
    ownsNoTrain,
    phaseLetter,
    type RouteRevenuePolicy,
    type RouteRules,
    type TrainDefinition,
    type TrainRunningState
} from '@tabletop/18xx'
import { P4Id } from './companies.js'
import { MapRomania } from './map.js'
import { DanubeBonusId } from './names.js'
import { DanubeBonus, danubePort } from './privatePowers.js'
import { requireStateRomania } from './state.js'
import { isInvestor } from './stock.js'
import { marketBonus } from './stockMarket.js'
import { TileSetRomania } from './tiles.js'
import { PayingStopLimitsRomania, TenderId, TrainDepotRomania } from './trains.js'

/** Express trains count their best six or eight stops, one of them their company's (§VII.3.5.1). */
function revenuePolicy(train: TrainDefinition): RouteRevenuePolicy {
    const payingStopLimit = PayingStopLimitsRomania[train.id]
    return payingStopLimit ? { payingStopLimit, requirePayingStation: true } : {}
}

/** Whether the stop carries P4's token and the company's director owns P4 (§II.3.1). */
function danubeBonus(
    state: TrainRunningState,
    companyId: string,
    center: { locationId: string; nodeId: string }
): boolean {
    const port = danubePort(requireStateRomania(state))
    return (
        !!port &&
        port.locationId === center.locationId &&
        port.nodeId === center.nodeId &&
        directsWithPrivate(state, companyId, P4Id)
    )
}

/**
 * The tender lets the train it is attached to visit one more town: a 2-train runs as a 2+1, a
 * 2+2 as a 2+3 (§II.3.1 P5; Lonny, BGG 2026-10-25).
 */
function withTender(train: TrainDefinition): TrainDefinition {
    const distance = train.distance
    if (distance.measure !== 'revenue-centers') return train
    return {
        ...train,
        name: `${train.name}+1`,
        distance: { ...distance, extraTowns: (distance.extraTowns ?? 0) + 1 }
    }
}

export const RouteRulesRomania: RouteRules = {
    map: MapRomania,
    tileSet: TileSetRomania,
    depot: TrainDepotRomania,
    // Off-board connections and ports pay their phase's value: A, B, C or D (§VII.3.6).
    revenueStage: (state) => [phaseLetter(state.phaseId)],
    requiresCity: () => false,
    revenuePolicy,
    stopBonus: (state, _train, companyId, center) =>
        danubeBonus(state, companyId, center) ? DanubeBonus : 0,
    stopBonusSourceIds: (state, _train, companyId, center) =>
        danubeBonus(state, companyId, center) ? [DanubeBonusId] : [],
    attachedDefinition: (_state, train, attachments) =>
        attachments.length === 1 && attachments[0].id === TenderId
            ? withTender(train)
            : 'Only REMAR’s tender attaches to a train.',
    // A company whose price stands on a bonus space adds ten times its bonus to its income, if it
    // owns a train (rules supplement §VII.3.6.1).
    runBonus: (state, companyId) =>
        isInvestor(companyId) || ownsNoTrain(state, companyId)
            ? 0
            : marketBonus(companyMarketSpaceId(requireStateRomania(state).stockMarket, companyId))
}
