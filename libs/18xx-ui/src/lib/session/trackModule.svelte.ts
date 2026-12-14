import { assert, assertExists } from '@tabletop/common'
import {
    FinishTrack,
    LayTile,
    RequestTrackConsent,
    TrackConstruction,
    isPrivateTileLay,
    isLayTile,
    isRespondToTrackConsent,
    pendingHomeChoice,
    privateTrackConstruction,
    privateTrackTermsFor,
    type EighteenXXState,
    type EighteenXXTitleRules,
    type OperatingStationState,
    type StationState,
    type BoardTile,
    type TrackLayDetails,
    type TrackRequest
} from '@tabletop/18xx'
import type { MapViewDefinition } from '../maps/stationPresentation.js'
import { withTileGroups } from '../maps/tileGroups.js'
import { nextLayCharges, type LayCharge } from '../maps/layCharge.js'
import type { CompanyDecisionsModule } from './companyDecisionsModule.svelte.js'
import type { PrivateActionsModule } from './privateActionsModule.svelte.js'
import type { ModuleSession } from './moduleSession.js'
import { StagedSelection } from './stagedSelection.svelte.js'
import { TrackStageOrder, type TrackSelection, type TrackStages } from './trackSelection.js'

type TrackState = ConstructorParameters<typeof TrackConstruction>[0] &
    Parameters<typeof privateTrackConstruction>[0] &
    OperatingStationState &
    Pick<EighteenXXState, 'machineState' | 'trackStep' | 'trackConsent' | 'privateStation'>

export type TrackSession = ModuleSession<
    TrackState,
    Pick<EighteenXXTitleRules, 'trackRules' | 'privatePowerRules' | 'stationRules'>
>
type TrackMap = {
    map: Pick<MapViewDefinition['map'], 'definition'>
    tileSet: Pick<MapViewDefinition['tileSet'], 'definitions'>
    tileGroups?: MapViewDefinition['tileGroups']
}
type PrivateActions = Pick<PrivateActionsModule, 'selection' | 'trackPowerSelection' | 'titlePower'>
/** The construction a lay the title applies itself is chosen from. */
export type TitleTrackConstruction = Pick<
    TrackConstruction,
    'choices' | 'hasChoice' | 'canReach' | 'evaluate' | 'inventoryAfter' | 'stationsAfter'
>
/**
 * A lay the title asks for outside a company's track step, such as 1860's home tile as a company
 * floats in a stock round: chosen on the map as any lay is, and committed as the title's Action.
 */
export type TitleTrackLay = {
    construction: TitleTrackConstruction
    commit(details: TrackLayDetails): Promise<void>
}
type Decisions = Pick<CompanyDecisionsModule, 'selectPrivateTile' | 'confirm'>
export type StationCityChoice = { nodeIds: readonly string[]; companyIds: readonly string[] }
type CityOccupant = { key: string; companyId: string; nodeId: string }

function sameLayout(first: TrackRequest, second: TrackRequest): boolean {
    return (
        first.rotation === second.rotation &&
        JSON.stringify(first.nodeMapping) === JSON.stringify(second.nodeMapping)
    )
}

export class TrackModule {
    readonly stages = new StagedSelection<TrackStages>(TrackStageOrder)
    constructor(
        private readonly session: TrackSession,
        private readonly mapView: () => TrackMap,
        private readonly privateActions: PrivateActions,
        private readonly decisions: Decisions,
        private readonly onLocationChosen: () => void,
        private readonly active: () => boolean = () => true,
        private readonly titleLayOffer: () => TitleTrackLay | undefined = () => undefined
    ) {}

    private titleLay = $derived.by(() => this.titleLayOffer())
    // A lay can open a home choice mid-step, as on 1828's Buffalo/Dunkirk; the map's taps go to
    // the choice until it is made.
    private homeChoicePending = $derived.by(
        () => !!pendingHomeChoice(this.session.state, this.session.rules.stationRules)
    )
    private laying = $derived.by(
        () =>
            !!this.titleLay ||
            (this.active() &&
                (!!this.privateActions.trackPowerSelection ||
                    (this.session.state.machineState === 'LayingTrack' &&
                        !this.session.state.privateStation &&
                        !this.homeChoicePending &&
                        !this.privateActions.selection)))
    )
    selection = $derived.by((): TrackSelection =>
        this.session.selectionsVisible && this.laying ? this.stages.state : {}
    )
    private titlePower = $derived.by(() => {
        const power = this.privateActions.titlePower
        return power?.kind === 'track' ? power : undefined
    })
    construction = $derived.by((): TitleTrackConstruction => {
        if (this.titleLay) return this.titleLay.construction
        if (this.titlePower) return this.titlePower.construction
        const { state, rules } = this.session
        const power = this.privateActions.trackPowerSelection?.value
        if (!power) return new TrackConstruction(state, rules.trackRules)
        const offered = rules.privatePowerRules.trackTerms(
            state,
            power.privateCompanyId,
            power.playerId
        )
        const terms = offered && privateTrackTermsFor(offered, power.option?.id)
        assertExists(terms, 'Selected private tile power requires construction terms')
        return privateTrackConstruction(state, terms, rules.trackRules)
    })
    layCharges = $derived.by((): readonly LayCharge[] => {
        const { state, rules } = this.session
        const ownStep =
            this.laying &&
            !this.titleLay &&
            !this.titlePower &&
            !this.privateActions.trackPowerSelection &&
            !!state.trackStep &&
            !state.trackStep.completed
        return ownStep ? nextLayCharges(state, rules.trackRules) : []
    })
    canBuild = $derived.by(
        () =>
            this.session.interactive &&
            (!!this.titleLay ||
                (this.active() &&
                    (!!this.privateActions.trackPowerSelection ||
                        (!this.privateActions.selection &&
                            this.session.validActionTypes.includes('FinishTrack')))))
    )
    showChoices = $derived.by(() => !this.session.viewingHistory && this.laying)
    // A private power lays only at its own locations, which may need no connection at all.
    reachableLocationIds = $derived.by(() =>
        this.showChoices && !this.titleLay && !this.privateActions.trackPowerSelection
            ? this.mapView()
                  .map.definition.locations.filter((location) =>
                      this.construction.canReach(location.id)
                  )
                  .map((location) => location.id)
            : []
    )
    locationIds = $derived.by(() =>
        this.showChoices
            ? this.mapView()
                  .map.definition.locations.filter((location) =>
                      this.construction.hasChoice(location.id)
                  )
                  .map((location) => location.id)
            : []
    )
    /** The legal hexes, with every hex a tile laid there covers too, which choose it as well. */
    pieceLocationIds = $derived.by(() => withTileGroups(this.mapView(), this.locationIds))
    choices = $derived.by(() =>
        this.showChoices && this.selection.locationId
            ? this.construction.choices(this.selection.locationId.value)
            : []
    )
    tiles = $derived.by(() =>
        this.mapView().tileSet.definitions.filter((tile) =>
            this.choices.some((choice) => choice.definitionId === tile.id)
        )
    )
    placements = $derived.by(() =>
        this.choices.filter((choice) => choice.definitionId === this.selection.definitionId?.value)
    )
    preview = $derived.by(() =>
        this.selection.placement
            ? this.construction.evaluate(this.selection.placement.value).details
            : undefined
    )
    // The selection a tile animation started on; it no longer counts once the selection changes.
    private tileFlightSelection = $state.raw<object>()
    get tileInFlight() {
        return this.tileFlightSelection !== undefined && this.tileFlightSelection === this.selection
    }
    set tileInFlight(inFlight: boolean) {
        this.tileFlightSelection = inFlight ? this.selection : undefined
    }
    // A confirmed placement stays on the map until the state that records it is published.
    private committed = $state.raw<{
        details: TrackLayDetails
        stations: StationState
        state: TrackState
    }>()
    private displayedCommitted = $derived.by(() =>
        this.committed?.state === this.session.state ? this.committed : undefined
    )
    displayedPreview = $derived.by(
        () =>
            this.session.state.trackConsent?.details ??
            this.preview ??
            this.displayedCommitted?.details
    )
    // A confirmed placement keeps the stations it was confirmed with: the construction it is
    // drawn over may by then include the lay.
    displayedStations = $derived.by(() => {
        const pending = this.session.state.trackConsent?.details ?? this.preview
        return pending
            ? this.construction.stationsAfter(pending)
            : this.displayedCommitted?.stations
    })
    constructionActions = $derived.by(() =>
        this.session.recordedActions.flatMap((action) => {
            const details =
                isLayTile(action) || isPrivateTileLay(action)
                    ? action.metadata
                    : isRespondToTrackConsent(action) && action.metadata?.accepted
                      ? action.metadata.request.details
                      : undefined
            return details
                ? [
                      {
                          id: action.id,
                          locationId: details.locationId,
                          definitionId: details.definitionId,
                          rotation: details.rotation,
                          cost: details.cost
                      }
                  ]
                : []
        })
    )

    /** A lay's tiles: its own, and those it places beside it as one piece. */
    pieceOf(details: TrackLayDetails): readonly BoardTile[] {
        const { locationId, definitionId, rotation } = details
        const { state, rules } = this.session
        return [
            { locationId, definitionId, rotation },
            ...(rules.trackRules.companionTiles?.(state, details) ?? [])
        ]
    }
    selectLocation(locationId: string) {
        assert(
            this.canBuild && this.locationIds.includes(locationId),
            'No legal construction at this location'
        )
        this.stages.clear()
        this.stages.choose('locationId', locationId)
        const choices = this.choices
        if (new Set(choices.map((choice) => choice.definitionId)).size === 1) {
            this.chooseTile(choices[0].definitionId, choices.slice(0, 1), 'auto')
            this.tileInFlight = true
        }
        this.onLocationChosen()
    }
    selectTile(definitionId: string) {
        assert(this.canBuild && this.selection.locationId, 'Choose a construction location')
        const choices = this.choices.filter((choice) => choice.definitionId === definitionId)
        assert(choices.length, 'No legal placement for this tile')
        this.chooseTile(definitionId, choices)
    }
    previewTile(definitionId: string) {
        this.selectTile(definitionId)
        this.chooseTile(definitionId, this.placements.slice(0, 1))
    }
    /** Turns the previewed tile, keeping each station on the tile city it is on. */
    rotatePreview() {
        assert(this.canBuild && this.preview, 'Choose a track tile to rotate')
        const next = this.nextRotation(this.preview)
        if (next) this.selectPlacement(next)
    }
    /**
     * Where the previewed rotation lets the hex's stations or reservations take another city, as
     * a yellow OO tile laid over a station (1839 §15.3.1): the cities a tap moves them between,
     * and whose they are.
     */
    stationCityChoice = $derived.by((): StationCityChoice | undefined => {
        const preview = this.preview
        if (!preview) return undefined
        const arrangements = this.sameRotation(preview).map((placement) =>
            this.cityOccupants(placement)
        )
        if (arrangements.length < 2) return undefined
        const movers = [...new Set(arrangements.flat().map((occupant) => occupant.key))].flatMap(
            (key) => {
                const places = arrangements.flatMap((occupants) =>
                    occupants.filter((occupant) => occupant.key === key)
                )
                return new Set(places.map((place) => place.nodeId)).size > 1 ? places : []
            }
        )
        return {
            nodeIds: [...new Set(movers.map((mover) => mover.nodeId))].sort(),
            companyIds: [...new Set(movers.map((mover) => mover.companyId))]
        }
    })
    /** Moves the previewed tile's movable stations so the tapped city's occupants change. */
    moveStationsTo(nodeId: string) {
        const preview = this.preview
        assert(
            this.canBuild && preview && this.stationCityChoice?.nodeIds.includes(nodeId),
            'Choose a city a station may move to'
        )
        const held = this.occupantKeysAt(preview, nodeId)
        const placements = this.sameRotation(preview)
        const index = placements.findIndex((placement) => sameLayout(placement, preview))
        const next = [...placements.slice(index + 1), ...placements.slice(0, index)].find(
            (placement) => this.occupantKeysAt(placement, nodeId) !== held
        )
        assertExists(next, 'A movable city has another arrangement')
        this.selectPlacement(next)
    }
    selectPlacement(request: TrackRequest) {
        assert(
            this.canBuild &&
                this.selection.definitionId?.value === request.definitionId &&
                this.construction.evaluate(request).details,
            'Choose a legal tile rotation'
        )
        this.stages.choose('placement', request)
    }
    back() {
        this.stages.back()
    }
    cancel() {
        this.stages.clear()
    }
    /** What the loans the building company may take for track would add to its cash. */
    borrowable = $derived.by(() => {
        const { state, rules } = this.session
        const companyId = state.trackStep?.companyId
        return companyId ? (rules.trackRules.borrowing?.capacity(state, companyId) ?? 0) : 0
    })
    /**
     * The players whose agreement the previewed lay needs, any one of whom may be asked; none
     * where the player on turn is one of them.
     */
    consentersToAsk = $derived.by((): readonly string[] => {
        const preview = this.preview
        // A lay made with a private company's power is settled by that power.
        if (!preview || this.titleLay || this.titlePower || this.privateActions.trackPowerSelection)
            return []
        const { state, rules } = this.session
        const consenters = new TrackConstruction(state, rules.trackRules).consenters(preview)
        const me = this.session.playerId
        return me !== undefined && consenters.includes(me) ? [] : consenters
    })
    /** Confirms the previewed lay, asking the named player where it needs an agreement. */
    async confirm(askedPlayerId?: string) {
        const preview = this.preview
        assert(this.canBuild && preview, 'Choose a legal track placement')
        const committed = {
            details: preview,
            stations: this.construction.stationsAfter(preview),
            state: this.session.state
        }
        this.committed = committed
        try {
            await this.commit(preview, askedPlayerId)
            await this.session.settled()
        } finally {
            if (this.committed === committed) this.committed = undefined
        }
    }
    async finish() {
        const companyId = this.session.state.trackStep?.companyId
        assert(
            companyId &&
                !this.selection.locationId &&
                this.session.validActionTypes.includes('FinishTrack') &&
                this.session.interactive,
            'Finish or cancel the construction selection'
        )
        await this.session.applyAction(this.session.createPlayerAction(FinishTrack, { companyId }))
    }

    private async commit(preview: TrackLayDetails, askedPlayerId?: string) {
        if (this.titleLay) {
            await this.titleLay.commit(preview)
            this.stages.clear()
            return
        }
        if (this.titlePower) {
            // A title may stage the lay locally for a later combined action.
            await this.titlePower.commit(preview)
            this.stages.clear()
            return
        }
        const power = this.privateActions.trackPowerSelection?.value
        if (power) {
            this.decisions.selectPrivateTile({ ...power, details: preview })
            await this.decisions.confirm()
            return
        }
        const { companyId, locationId, definitionId, rotation, nodeMapping, cost } = preview
        const lay = {
            companyId,
            locationId,
            definitionId,
            rotation,
            nodeMapping,
            expectedCost: cost
        }
        await this.session.applyAction(
            this.consentersToAsk.length
                ? this.session.createPlayerAction(RequestTrackConsent, {
                      ...lay,
                      ...(askedPlayerId ? { askedPlayerId } : {})
                  })
                : this.session.createPlayerAction(LayTile, lay)
        )
    }
    private nextRotation(preview: TrackRequest): TrackRequest | undefined {
        const rotations = [...new Set(this.placements.map((placement) => placement.rotation))]
        const rotation = rotations[(rotations.indexOf(preview.rotation) + 1) % rotations.length]
        if (rotation === preview.rotation) return undefined
        const turned = this.placements.filter((placement) => placement.rotation === rotation)
        return (
            turned.find(
                (placement) =>
                    JSON.stringify(placement.nodeMapping) === JSON.stringify(preview.nodeMapping)
            ) ?? turned[0]
        )
    }
    private sameRotation(preview: TrackRequest): TrackLayDetails[] {
        return this.placements.filter((placement) => placement.rotation === preview.rotation)
    }
    private cityOccupants(lay: TrackRequest): CityOccupant[] {
        const after = this.construction.stationsAfter(this.layDetails(lay))
        return [
            ...after.stations.flatMap((station) =>
                station.status === 'placed' && station.position.locationId === lay.locationId
                    ? [
                          {
                              key: station.id,
                              companyId: station.companyId,
                              nodeId: station.position.nodeId
                          }
                      ]
                    : []
            ),
            ...after.stationReservations
                .filter((reservation) => reservation.locationId === lay.locationId)
                .map(({ companyId, nodeId }) => ({
                    key: `reservation:${companyId}`,
                    companyId,
                    nodeId
                }))
        ]
    }
    private occupantKeysAt(lay: TrackRequest, nodeId: string): string {
        return JSON.stringify(
            this.cityOccupants(lay)
                .filter((occupant) => occupant.nodeId === nodeId)
                .map((occupant) => occupant.key)
                .sort()
        )
    }
    private layDetails(lay: TrackRequest): TrackLayDetails {
        const details = this.placements.find((placement) => sameLayout(placement, lay))
        assertExists(details, 'A previewed layout is one of the tile’s placements')
        return details
    }
    private chooseTile(
        definitionId: string,
        placements: readonly TrackRequest[],
        source: 'manual' | 'auto' = 'manual'
    ) {
        this.stages.choose('definitionId', definitionId, source)
        if (placements.length === 1) this.stages.choose('placement', placements[0], 'auto')
    }
}
