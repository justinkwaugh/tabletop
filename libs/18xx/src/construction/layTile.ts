import { EighteenXXPlayerAction } from '../actions/eighteenXXPlayerAction.js'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    ActionSource,
    HydratableAction,
    assert,
    type GameAction,
    type HydratedGameState
} from '@tabletop/common'
import type { Owner } from '../finance/finance.js'
import { settleCashPayments } from '../finance/cashPayments.js'
import { closePrivate } from '../privates/privateCompany.js'
import type { LocationMarker, LocationMarkerState } from '../map/locationMarkers.js'
import {
    TrackRequest,
    TrackLayDetails,
    TrackConstruction,
    type ConstructionState,
    type TrackRules
} from './trackConstruction.js'

export const LayTile = Type.Object(
    {
        ...EighteenXXPlayerAction.properties,
        ...TrackRequest.properties,
        type: Type.Literal('LayTile'),
        expectedCost: Type.Integer({ minimum: 0 }),
        metadata: Type.Optional(TrackLayDetails)
    },
    { additionalProperties: false }
)
export type LayTile = Type.Static<typeof LayTile>
const Validator = Compile(LayTile)
export function isLayTile(action: GameAction): action is LayTile {
    return (
        action instanceof HydratedLayTile || (action.type === 'LayTile' && Validator.Check(action))
    )
}
export class HydratedLayTile extends HydratableAction<typeof LayTile> implements LayTile {
    declare type: 'LayTile'
    declare playerId: string
    declare companyId: string
    declare locationId: string
    declare definitionId: string
    declare rotation: LayTile['rotation']
    declare nodeMapping: LayTile['nodeMapping']
    declare expectedCost: number
    declare metadata?: TrackLayDetails
    readonly #rules: TrackRules
    constructor(data: LayTile, rules: TrackRules) {
        super(data instanceof HydratedLayTile ? data.dehydrate() : data, Validator)
        this.#rules = rules
    }
    apply(state: HydratedGameState & ConstructionState): void {
        const construction = new TrackConstruction(state, this.#rules)
        assert(
            this.source === ActionSource.User &&
                state.activePlayerIds.includes(this.playerId) &&
                construction.canAct(this.playerId, this.companyId),
            'Only the operating company’s controlling owner may lay track'
        )
        const result = construction.evaluate(this)
        assert(result.details, result.reason ?? 'Invalid track lay')
        const details = result.details
        assert(details.cost === this.expectedCost, 'Construction cost has changed')
        const consenters = construction.consenters(this)
        assert(
            !consenters.length || consenters.includes(this.playerId),
            'This track requires another player’s agreement'
        )
        this.metadata = applyTrackLay(
            state,
            this.#rules,
            details,
            { kind: 'company', companyId: this.companyId },
            true
        )
    }
}

export function applyTrackLay(
    state: ConstructionState,
    rules: TrackRules,
    details: TrackLayDetails,
    payer: Owner,
    countsAsOrdinaryLay: boolean,
    privateCompanyId?: string
): TrackLayDetails {
    const construction = new TrackConstruction(state, rules, payer)
    const inventory = construction.inventoryAfter(details)
    const { stations, stationReservations, hexReservations } = construction.stationsAfter(details)
    const loans =
        payer.kind === 'company' && details.cost
            ? (rules.borrowing?.borrowFor(state, payer.companyId, details.cost) ?? [])
            : []
    const recipient = details.allowanceRecipient
    const bankCost = recipient ? details.cost - details.allowanceCost : details.cost
    settleCashPayments(state, [
        ...(bankCost ? [{ from: payer, to: { kind: 'bank' as const }, amount: bankCost }] : []),
        ...(recipient && details.allowanceCost
            ? [{ from: payer, to: recipient, amount: details.allowanceCost }]
            : [])
    ])
    state.tileInventory = inventory
    state.stations = stations
    state.stationReservations = stationReservations
    if (hexReservations) state.hexReservations = hexReservations
    followNodeMapping(state, details)
    if (countsAsOrdinaryLay) {
        assert(state.trackStep, 'An ordinary lay requires a track step')
        state.trackStep.lays.push({
            locationId: details.locationId,
            definitionId: details.definitionId,
            ...(details.upgrade === undefined ? {} : { upgrade: details.upgrade })
        })
    } else if (privateCompanyId && state.trackStep?.companyId === details.companyId)
        (state.trackStep.extraLays ??= []).push({
            locationId: details.locationId,
            definitionId: details.definitionId,
            privateCompanyId
        })
    const borrowed = loans.length ? { ...details, loans } : details
    const effects = rules.afterLay?.(state, details, payer, countsAsOrdinaryLay)
    if (!effects) return borrowed
    settleCashPayments(state, effects.payments)
    for (const privateId of effects.closedPrivateIds) closePrivate(state, privateId)
    return effects.payments.length || effects.closedPrivateIds.length
        ? { ...borrowed, effects }
        : borrowed
}

/**
 * A location marker standing on one of a hex's revenue centers moves with it to the new tile's
 * center, as 1880 Romania's Danube port token on one town of a double town (§II.3.1 P4).
 */
function followNodeMapping(
    state: Partial<LocationMarkerState>,
    details: Pick<TrackLayDetails, 'locationId' | 'nodeMapping'>
): void {
    const markers = state.locationMarkers
    // The new node of a marker on one of the hex's mapped centers.
    const mapped = (marker: LocationMarker) =>
        marker.locationId === details.locationId && marker.nodeId !== undefined
            ? details.nodeMapping[marker.nodeId]
            : undefined
    if (!markers?.some((marker) => mapped(marker) !== undefined)) return
    state.locationMarkers = markers.map((marker) => {
        const nodeId = mapped(marker)
        return nodeId === undefined ? marker : { ...marker, nodeId }
    })
}
