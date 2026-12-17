import { stateWith } from '../game/stateWith.js'
import {
    TrackConstruction,
    type TrackEvaluation,
    type TrackLayDetails,
    type TrackLayEffects,
    type TrackRequest,
    type TrackRules
} from '../construction/trackConstruction.js'
import type { Owner } from '../finance/finance.js'
import type { StationPosition } from '../map/station.js'
import type { CompanyDecisionState } from './companyDecision.js'
import { privatePowerUsed } from './companyDecision.js'
export interface PrivateTrackTerms {
    companyId: string
    locationIds: readonly string[]
    definitionIds: readonly string[]
    payer: Owner
    connected: boolean
    countsAsOrdinaryLay?: true
    // Several lays: the title's terms, not the family, decide when the power is used up.
    reusable?: true
    /**
     * The open places are laid together: the power starts only when each has a lay, and once
     * one is laid the rest must follow before the player does anything else.
     */
    together?: true
    terrainDiscount?: number
    /** Hexes whose terrain the power pays nothing for, as 1839's Laantje on H7 (§14.2.2.1.1). */
    freeTerrainLocationIds?: readonly string[]
    /**
     * What the lay itself costs, beyond its terrain, such as a construction company's charge; added
     * to the ordinary lay's cost where the lay counts as one, as 1828's D&H fee (§13.2.2.4).
     */
    layFee?: number
    /**
     * Records a lay beside the ordinary lays in the turn's track step, for a title whose
     * restrictions read the turn's tiles, as 1894 forbids upgrading a tile laid that round.
     */
    recordsLay?: true
    free?: true
    restriction?(request: TrackRequest): string | undefined
    relabels?: true
    /**
     * The tile colours the power lays, where they are not the phase's, as 1822's P11 lays the
     * next colour before the phase allows it.
     */
    colors?: readonly string[]
    /** Stops the power's tile removes, as 1822's P2 turns a small station into plain track. */
    removedStops?: TrackRules['removedStops']
    /**
     * The choices the lay must name, each laying only at its own places, as 18USA's Keystone
     * Bridge chooses its coal or ore token as it is placed (P21).
     */
    options?: readonly PrivateTrackOption[]
}
export interface PrivateTrackOption {
    id: string
    label: string
    locationIds: readonly string[]
}

/** The power's terms under the option a lay names, if the terms take that option. */
export function privateTrackTermsFor(
    terms: PrivateTrackTerms,
    option: string | undefined
): PrivateTrackTerms | undefined {
    if (!terms.options) return option === undefined ? terms : undefined
    const chosen = terms.options.find((entry) => entry.id === option)
    return chosen
        ? {
              ...terms,
              locationIds: terms.locationIds.filter((id) => chosen.locationIds.includes(id))
          }
        : undefined
}
export interface PrivatePowerRules {
    trackTerms(
        state: CompanyDecisionState,
        privateCompanyId: string,
        playerId: string
    ): PrivateTrackTerms | undefined
    earlyTrainCompany(
        state: CompanyDecisionState,
        privateCompanyId: string,
        playerId: string
    ): string | undefined
    betweenTurnsPrivateIds?: readonly string[]
    /**
     * Privates whose tile lay lets the company place its next station on that tile, free and
     * unconnected, as its station for the turn.
     */
    stationPrivateIds?: readonly string[]
    afterTrackLay?(
        state: CompanyDecisionState,
        privateCompanyId: string,
        details: TrackLayDetails,
        option?: string
    ): TrackLayEffects
    markerTerms?(
        state: CompanyDecisionState,
        privateCompanyId: string,
        playerId: string
    ): PrivateMarkerTerms | undefined
    /**
     * What follows a private's marker, such as 1849's CNM recording the company its port pays and
     * closing (§7.1).
     */
    afterMarker?(
        state: CompanyDecisionState,
        privateCompanyId: string,
        locationId: string,
        nodeId?: string
    ): void
    /**
     * Where a private lets its owning company place its next station free, apart from the
     * turn's station placement; the family records the power used once a token is placed.
     */
    tokenTerms?(
        state: CompanyDecisionState,
        privateCompanyId: string,
        playerId: string
    ): PrivateTokenTerms | undefined
}

export interface PrivateTokenTerms {
    companyId: string
    positions: readonly StationPosition[]
    /** The power places an extra station from the supply, as 18USA's Free Station subsidy does. */
    fromSupply?: true
}

export interface PrivateMarkerTerms {
    kind: string
    locationIds: readonly string[]
    /**
     * Where the marker goes on one revenue center of its location, the centers it may take; the
     * action then names its node, as 1856's port goes on one of two small cities.
     */
    stops?: readonly { locationId: string; nodeId: string }[]
}
export function privateTrackConstruction(
    state: CompanyDecisionState,
    terms: PrivateTrackTerms,
    rules: TrackRules
): TrackConstruction {
    const trackStep =
        terms.countsAsOrdinaryLay && state.trackStep?.companyId === terms.companyId
            ? { ...state.trackStep, completed: false }
            : { companyId: terms.companyId, lays: [], completed: false }
    const discount = terms.terrainDiscount ?? 0
    const { colors } = terms
    return new TrackConstruction(
        stateWith(state, { trackStep }),
        {
            ...rules,
            allowance: terms.countsAsOrdinaryLay
                ? (allowanceState, color, upgrade) => {
                      const allowed = rules.allowance(allowanceState, color, upgrade)
                      return 'cost' in allowed
                          ? { ...allowed, cost: allowed.cost + (terms.layFee ?? 0) }
                          : allowed
                  }
                : () => ({ cost: terms.layFee ?? 0 }),
            restriction: (_state, request) =>
                terms.locationIds.includes(request.locationId) &&
                terms.definitionIds.includes(request.definitionId)
                    ? terms.restriction?.(request)
                    : 'This private cannot place that tile here.',
            useful: terms.connected ? rules.useful : () => true,
            ...(colors ? { availableColors: () => colors } : {}),
            ...(terms.removedStops ? { removedStops: terms.removedStops } : {}),
            relabels: (locationId, definitionId) =>
                !!terms.relabels &&
                terms.locationIds.includes(locationId) &&
                terms.definitionIds.includes(definitionId),
            terrainCost: (constructionState, request, cost) =>
                terms.free || terms.freeTerrainLocationIds?.includes(request.locationId)
                    ? 0
                    : Math.max(
                          0,
                          (rules.terrainCost?.(constructionState, request, cost) ?? cost) - discount
                      )
        },
        terms.payer
    )
}
export function evaluatePrivateTrack(
    state: CompanyDecisionState,
    privateCompanyId: string,
    playerId: string,
    request: TrackRequest,
    powers: PrivatePowerRules,
    track: TrackRules,
    option?: string
): TrackEvaluation {
    const offered = powers.trackTerms(state, privateCompanyId, playerId)
    const terms = offered && privateTrackTermsFor(offered, option)
    if (
        !terms ||
        terms.companyId !== request.companyId ||
        privatePowerUsed(state, privateCompanyId)
    )
        return { reason: 'This private tile lay is unavailable.' }
    const construction = privateTrackConstruction(state, terms, track)
    if (!togetherLaysOpen(state, terms, construction))
        return { reason: 'These tiles are laid together, and one of them has no lay.' }
    return construction.evaluate(request)
}

/** Whether a power laid together may start: each of its open places has a lay. */
export function togetherLaysOpen(
    state: Pick<CompanyDecisionState, 'privateTrackLay'>,
    terms: PrivateTrackTerms,
    construction: TrackConstruction
): boolean {
    return (
        !terms.together ||
        !!state.privateTrackLay?.required ||
        terms.locationIds.every((locationId) => construction.hasChoice(locationId))
    )
}
