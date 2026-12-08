import { ActionSource, assert, assertExists } from '@tabletop/common'
import * as Type from 'typebox'
import {
    CashPayment,
    RailwayMapState,
    fullCapitalizationPayments,
    getCompany,
    reachRoutes,
    rotateTileFace,
    settleCashPayments,
    systemEvent,
    type FinancialState,
    type MapStateData
} from '@tabletop/18xx'
import { CommonwealthId1848 } from './companies.js'
import { Map1848 } from './map.js'
import { requireState1848 } from './state.js'
import { Charters1848 } from './stock.js'
import { TileSet1848 } from './tiles.js'
import { Phases1848 } from './trains.js'

export const SydneyId1848 = 'F9'
export const AdelaideId1848 = 'G3'
export const ComHomeIds1848: readonly string[] = [SydneyId1848, AdelaideId1848]

/** The first 6/6+ lets the COM operate without the link (§5.3.5, §9.6). */
const ComWithoutLinkPhaseId = '6'

/**
 * Whether a train of any length could run from Sydney to Adelaide, every station ignored: the
 * COM's second condition to operate (§5.3.2).
 */
export function sydneyAdelaideLinked(state: Pick<MapStateData, 'tileInventory'>): boolean {
    const mapState = new RailwayMapState(Map1848, TileSet1848, state.tileInventory)
    const face = (locationId: string) => {
        const tile = mapState.tile(locationId)
        return rotateTileFace(tile.face, tile.rotation)
    }
    const city = (locationId: string) =>
        face(locationId).nodes.find((node) => node.kind === 'city')?.id
    const sydney = city(SydneyId1848)
    const adelaide = city(AdelaideId1848)
    if (!sydney || !adelaide) return false
    let linked = false
    reachRoutes(
        Map1848,
        face,
        [{ locationId: SydneyId1848, nodeId: sydney }],
        (_locationId, node) => node.kind === 'offboard',
        {
            reached(locationId, endpoint) {
                if (
                    locationId === AdelaideId1848 &&
                    endpoint.kind === 'node' &&
                    endpoint.nodeId === adelaide
                )
                    linked = true
            }
        }
    )
    return linked
}

/** Whether the COM, once floated, may operate: Sydney and Adelaide linked, or a 6 bought. */
export function comLaunched(
    state: Pick<FinancialState, 'companies'> &
        Pick<MapStateData, 'tileInventory'> & { phaseId: string }
): boolean {
    return (
        !!getCompany(state, CommonwealthId1848).floated &&
        (Phases1848.isAtLeast(state.phaseId, ComWithoutLinkPhaseId) || sydneyAdelaideLinked(state))
    )
}

/** Whether the COM has launched and not yet had its starting capital (§5.3.4). */
export function comCapitalDue(stateObject: object): boolean {
    const state = requireState1848(stateObject)
    const com = getCompany(state, CommonwealthId1848)
    return !com.funded && !com.closed && comLaunched(state)
}

const LaunchCommonwealthAction = systemEvent('LaunchCommonwealth', {
    metadata: Type.Optional(
        Type.Object({ payments: Type.Array(CashPayment) }, { additionalProperties: false })
    )
})
export const LaunchCommonwealth = LaunchCommonwealthAction.schema
export const isLaunchCommonwealth = LaunchCommonwealthAction.is

/**
 * The COM, floated at 60% sold with nothing in its treasury, receives ten times its par once it
 * is launched: its two cities linked, or the first 6 bought (§5.3.2, §5.3.4, §5.3.5).
 */
export class HydratedLaunchCommonwealth extends LaunchCommonwealthAction.Base {
    declare metadata?: Type.Static<typeof LaunchCommonwealth>['metadata']
    apply(stateObject: object): void {
        const state = requireState1848(stateObject)
        assert(
            this.source === ActionSource.System && comCapitalDue(state),
            'Only a launched COM without its capital receives it'
        )
        const payments = fullCapitalizationPayments(state, Charters1848, CommonwealthId1848, 0)
        assertExists(payments, 'A launched COM has its capital')
        settleCashPayments(state, payments)
        getCompany(state, CommonwealthId1848).funded = true
        this.metadata = { payments }
    }
}

export const ComActions1848 = [
    LaunchCommonwealthAction.define((action) => new HydratedLaunchCommonwealth(action))
]
