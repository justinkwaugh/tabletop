import { StationPlacement, type ReceivershipRules } from '@tabletop/18xx'
import { amiraDeciders } from './amira.js'
import { requireStateRomania, type HydratedStateRomania } from './state.js'
import { StationRulesRomania } from './stations.js'

/** Whether her company has a station to place now, free as her stations are (§XI.3). */
function hasStationToPlace(state: HydratedStateRomania, companyId: string): boolean {
    const placement = new StationPlacement(state, StationRulesRomania)
    return state.stations.some(
        (station) => station.companyId === companyId && placement.choices(station.id).length > 0
    )
}

/**
 * Whether the player placing her company's stations had its station step this turn: they placed
 * one, or had one to place; otherwise the step passed by and the track builder kept the turn.
 */
function stationStepTaken(state: HydratedStateRomania, companyId: string): boolean {
    const step = state.stationStep
    return (
        step?.companyId === companyId &&
        (step.placedStationIds.length > 0 || hasStationToPlace(state, companyId))
    )
}

/**
 * Her companies run without a president: the players build their track and place their
 * stations, the earnings always paid out and no train bought (§XI.3). The turn passes to the
 * player placing stations only when there is one to place; her trains run the best run, pressed
 * by whoever is acting for her company when its run comes (owner decision).
 */
export const ReceivershipRulesRomania: ReceivershipRules = {
    operators: (state, companyId) => [amiraDeciders(state, companyId).track],
    stepOperators(stockState, companyId, step) {
        const state = requireStateRomania(stockState)
        const { track, station } = amiraDeciders(state, companyId)
        if (step === 'LayingTrack') return [track]
        if (step === 'PlacingStation')
            return [hasStationToPlace(state, companyId) ? station : track]
        return [stationStepTaken(state, companyId) ? station : track]
    },
    earningsChoice: () => 'pay',
    trainPurchase: () => undefined
}
