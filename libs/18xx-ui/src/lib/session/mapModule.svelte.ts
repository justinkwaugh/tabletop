import { tileGroupOf } from '../maps/tileGroups.js'
import { assert, assertExists } from '@tabletop/common'
import {
    RailwayMapState,
    TrackNetwork,
    companyAuctionHomeReservation,
    liftedPrivateBlocks,
    replaceableStation,
    sameStationPosition,
    type CompanyAuctionState,
    type EighteenXXState,
    type HexReservation,
    type PrivateRules,
    type StationPosition,
    type StationState,
    type TileFace
} from '@tabletop/18xx'
import {
    createMapDrawing,
    isMapSelectionValid,
    overfullCityKeys,
    type MapDrawing,
    type MapSelection
} from '../maps/mapDrawing.js'
import { untrack } from 'svelte'
import {
    stationMapTokens,
    withStateMarkers,
    type MapViewDefinition
} from '../maps/stationPresentation.js'
import { shownReservations } from '../maps/shownReservations.js'
import type { ModuleSession } from './moduleSession.js'
import {
    ClassicTileAppearance,
    CustomTileAppearance,
    MakerTileAppearance,
    MutedTileAppearance,
    type TileAppearance
} from '../tiles/tileAppearance.js'
import type { RoutesModule, RoutesSession } from './routesModule.svelte.js'
import type { StationsModule, StationsState } from './stationsModule.svelte.js'
import type { TrackModule } from './trackModule.svelte.js'
import type { TilePlanModule } from './tilePlanModule.svelte.js'
import type { CompanyAuctionModule } from './companyAuctionModule.svelte.js'

type MapState = Parameters<typeof stationMapTokens>[0] &
    Pick<
        EighteenXXState,
        | 'companies'
        | 'certificates'
        | 'stations'
        | 'tileInventory'
        | 'stationStep'
        | 'trackStep'
        | 'phaseId'
    > &
    Pick<CompanyAuctionState, 'companyAuction'> & {
        locationMarkers?: readonly Pick<
            import('@tabletop/18xx').LocationMarker,
            'kind' | 'locationId'
        >[]
    }
export type MapSession = ModuleSession<MapState, { privateRules: Pick<PrivateRules, 'blocking'> }>
export const MapStyles = ['classic', 'muted', 'maker', 'custom'] as const
/** The tile style games draw in until a player picks another. */
export const DefaultMapStyle: MapStyle = 'custom'
export type MapStyle = (typeof MapStyles)[number]
export const MapStyleAppearances: Readonly<Record<MapStyle, TileAppearance>> = {
    classic: ClassicTileAppearance,
    muted: MutedTileAppearance,
    maker: MakerTileAppearance,
    custom: CustomTileAppearance
}

type Track = Pick<
    TrackModule,
    | 'selection'
    | 'preview'
    | 'displayedPreview'
    | 'displayedStations'
    | 'tileInFlight'
    | 'construction'
    | 'showChoices'
    | 'canBuild'
    | 'locationIds'
    | 'selectLocation'
    | 'rotatePreview'
    | 'stationCityChoice'
    | 'moveStationsTo'
>
type Stations = Pick<
    StationsModule<StationsState>,
    | 'selection'
    | 'preview'
    | 'displayState'
    | 'openReservations'
    | 'canPlace'
    | 'locationIds'
    | 'choices'
    | 'selectPosition'
    | 'confirm'
    | 'homeChoice'
    | 'homeLocationIds'
    | 'chooseHome'
    | 'privateStationPositions'
    | 'placePrivateStation'
>
/** A module offering home cities on the map: a company auction's opening, a company's start. */
export type HomeOffer = Pick<CompanyAuctionModule, 'homePositions' | 'chooseHome' | 'chosenHome'>
type CityOffer = { locationIds: readonly string[]; select(selection: MapSelection): void }
type Routes = Pick<RoutesModule<RoutesSession['state']>, 'tap'>
type Plan = Pick<TilePlanModule, 'locationId' | 'inventory' | 'stations' | 'tap' | 'clear'>

export class MapModule {
    showTrackAccess = $state(true)
    private inspectedCompanyId: string | undefined = $state()
    private inspection: { selection: MapSelection; face: TileFace } | undefined = $state.raw()
    private styles: Record<string, MapStyle> = $state({})
    constructor(
        private readonly session: MapSession,
        private readonly view: () => MapViewDefinition,
        private readonly track: Track,
        private readonly stations: Stations,
        private readonly routes: Routes,
        private readonly homeOffers: readonly HomeOffer[],
        private readonly plan: Plan,
        private readonly displayState: () => MapState = () => session.state,
        /**
         * Home hexes shown reserved beyond the state's: picked for a start or a title's choice, or
         * left by a title's rules as a company's only place.
         */
        private readonly pickedHomeHexes: () => readonly HexReservation[] = () => []
    ) {}

    /**
     * The cities offered for a choice, the first that offers any taking precedence: a home
     * before the company's turn, a home as a company opens or starts, a private's token.
     */
    private cityOffers = $derived.by((): CityOffer[] => {
        const stations = this.stations
        const homeChoice = stations.homeLocationIds.length ? stations.homeChoice : undefined
        return [
            cityOffer(
                homeChoice?.positions ?? [],
                (position) => void stations.chooseHome(position)
            ),
            ...this.homeOffers.map((offer) =>
                cityOffer(offer.homePositions, (position) => offer.chooseHome(position))
            ),
            cityOffer(
                stations.privateStationPositions,
                (position) => void stations.placePrivateStation(position)
            )
        ]
    })
    private cityOffer = $derived(this.cityOffers.find((offer) => offer.locationIds.length))
    offeredCityLocationIds = $derived(this.cityOffer?.locationIds ?? [])

    // Held apart and keyed, so a display state that only moves tokens, or an action that leaves the
    // map as it was, doesn't redraw the board.
    private tileInventoryKey = $derived.by(() => JSON.stringify(this.displayState().tileInventory))
    private tileInventory = $derived.by(() => {
        void this.tileInventoryKey
        return untrack(() => this.displayState().tileInventory)
    })
    private placedLocationMarkerKey = $derived.by(() =>
        JSON.stringify(this.displayState().locationMarkers)
    )
    private placedLocationMarkers = $derived.by(() => {
        void this.placedLocationMarkerKey
        return untrack(() => this.displayState().locationMarkers)
    })
    private stateMarkers = $derived.by(() => this.view().stateMarkers?.(this.displayState()) ?? [])
    // Keyed, so a display state implying the same markers doesn't redraw the board.
    private stateMarkerKey = $derived.by(() => JSON.stringify(this.stateMarkers))
    private locationMarkers = $derived.by(() => {
        // Read for its key alone, so the same markers again keep the board as it is.
        void this.stateMarkerKey
        return withStateMarkers(
            this.placedLocationMarkers,
            untrack(() => this.stateMarkers)
        )
    })
    private overfullCityKey = $derived.by(() =>
        this.overfullCityKeyOf(this.displayState().stations, this.displayState().tileInventory)
    )
    private overfullCities = $derived(this.overfullCityKey ? this.overfullCityKey.split('|') : [])
    private companies = $derived.by(() => this.displayState().companies)
    private certificates = $derived.by(() => this.displayState().certificates)
    private phaseId = $derived.by(() => this.displayState().phaseId)
    private liftedPrivateBlockKey = $derived.by(() =>
        liftedPrivateBlocks(this.view().map.markedPrivateIds, this.session.rules.privateRules, {
            companies: this.companies,
            certificates: this.certificates,
            phaseId: this.phaseId
        }).join('|')
    )
    private liftedPrivateBlocks = $derived(
        this.liftedPrivateBlockKey ? this.liftedPrivateBlockKey.split('|') : []
    )
    // The last board drawn, whose unchanged locations the next drawing reuses.
    private drawnScene: MapDrawing | undefined
    scene = $derived.by(() => (this.drawnScene = this.draw(this.tileInventory, this.drawnScene)))
    tokens = $derived.by(() => stationMapTokens(this.displayState(), this.view()))
    tileCounts = $derived.by(() => this.view().tileSet.counts(this.session.state.tileInventory))
    /** The tiles of the supply, which the manifest lists; the board's own tiles are not among them. */
    manifestTiles = $derived.by(() => {
        const { tileSet, boardTiles = {} } = this.view()
        return tileSet.definitions.filter((tile) => !(tile.id in boardTiles))
    })
    private landedLay = $derived.by(() =>
        this.track.tileInFlight ? undefined : this.track.displayedPreview
    )
    private landedLayStations = $derived.by(() =>
        this.track.tileInFlight ? undefined : this.track.displayedStations
    )
    private previewTileInventory = $derived.by(() =>
        this.landedLay ? this.track.construction.inventoryAfter(this.landedLay) : undefined
    )
    displayedTileInventory = $derived.by(
        () => this.plan.inventory ?? this.previewTileInventory ?? this.tileInventory
    )
    displayedStationState = $derived.by(
        (): StationState =>
            this.plan.stations ?? this.landedLayStations ?? this.stations.displayState
    )
    private displayedOverfullCityKey = $derived.by(() =>
        this.overfullCityKeyOf(this.displayedStationState.stations, this.displayedTileInventory)
    )
    displayedScene = $derived.by(() => {
        const inventory = this.plan.inventory ?? this.previewTileInventory
        if (!inventory) return this.scene
        const key = this.displayedOverfullCityKey
        return this.draw(inventory, this.scene, key ? key.split('|') : [])
    })
    displayedTokens = $derived.by(() => {
        const laidStations = this.plan.stations ?? this.landedLayStations
        if (laidStations)
            return stationMapTokens({ ...this.displayState(), ...laidStations }, this.view())
        return this.stations.preview
            ? stationMapTokens(this.stations.displayState, this.view())
            : this.tokens
    })
    private displayedMap = $derived.by(() => ({
        ...this.displayedStationState,
        tileInventory: this.displayedTileInventory
    }))
    /** Where a company without a station on the map belongs. */
    homes = $derived.by(() => {
        const state = this.stations.displayState
        return shownReservations(state.stationReservations, this.view(), state)
    })
    private mapWithPickedHomes = $derived.by(() => {
        const map = this.displayedMap
        const held = map.hexReservations ?? []
        // A preview of the start may already hold them.
        const picked = this.pickedHomeHexes().filter(
            (home) =>
                !held.some(
                    (reservation) =>
                        reservation.companyId === home.companyId &&
                        reservation.locationId === home.locationId
                )
        )
        if (!picked.length) return map
        return { ...map, hexReservations: [...held, ...picked] }
    })
    displayedReservations = $derived.by(() => [
        ...shownReservations(this.stations.openReservations(this.mapWithPickedHomes), this.view(), {
            ...this.displayState(),
            ...this.displayedMap
        }),
        ...[
            companyAuctionHomeReservation(this.displayState()),
            ...this.homeOffers.map((offer) => offer.chosenHome)
        ].filter((reservation) => reservation !== undefined)
    ])
    style = $derived.by((): MapStyle =>
        this.session.playerId
            ? (this.styles[this.session.playerId] ?? DefaultMapStyle)
            : DefaultMapStyle
    )
    selection = $derived.by((): MapSelection | undefined => {
        if (this.session.publishing) return undefined
        const constructionLocation = this.track.selection.locationId?.value
        if (constructionLocation) return { kind: 'hex', locationId: constructionLocation }
        const plannedLocation = this.plan.locationId
        if (plannedLocation) return { kind: 'hex', locationId: plannedLocation }
        const stationPosition = this.stations.selection.placement?.value.position
        if (stationPosition) return { kind: 'slot', ...stationPosition }
        const inspection = this.inspection
        if (!inspection || !isMapSelectionValid(this.scene, inspection.selection)) return undefined
        const face = this.scene.locations.find(
            (entry) => entry.location.id === inspection.selection.locationId
        )?.face
        return inspection.selection.kind === 'hex' || face === inspection.face
            ? inspection.selection
            : undefined
    })

    networkCompanies = $derived.by(() =>
        this.session.state.companies.filter((company) =>
            this.session.state.stations.some(
                (station) => station.companyId === company.id && station.status === 'placed'
            )
        )
    )
    networkCompanyId = $derived.by(
        () =>
            this.inspectedCompanyId ??
            this.session.state.stationStep?.companyId ??
            this.session.state.trackStep?.companyId ??
            this.networkCompanies[0]?.id
    )
    private network = $derived.by(() =>
        this.networkCompanyId
            ? new TrackNetwork(
                  new RailwayMapState(
                      this.view().map,
                      this.view().tileSet,
                      this.session.state.tileInventory
                  ),
                  this.stations.displayState,
                  this.networkCompanyId
              )
            : undefined
    )
    networkRoutes = $derived.by(() => {
        const network = this.network
        return this.showTrackAccess && !this.session.publishing && !this.track.preview && network
            ? [
                  {
                      id: 'track-access',
                      color: '#168da8',
                      segments: this.scene.locations.flatMap((entry) =>
                          entry.face.paths
                              .filter((path) => network.usesPath(entry.location.id, path.id))
                              .map((path) => ({ locationId: entry.location.id, pathId: path.id }))
                      )
                  }
              ]
            : []
    })
    blockedCities = $derived.by(() =>
        this.scene.locations.flatMap((entry) =>
            entry.face.nodes
                .filter((node) => this.network?.isBlocked(entry.location.id, node.id))
                .map((node) => ({
                    locationId: entry.location.id,
                    nodeId: node.id,
                    name: entry.location.name
                }))
        )
    )

    inspectCompanyNetwork(companyId: string) {
        assert(
            this.networkCompanies.some((company) => company.id === companyId),
            'Choose a company with a station'
        )
        this.inspectedCompanyId = companyId
    }
    inspect(selection: MapSelection) {
        assert(isMapSelectionValid(this.scene, selection), 'Invalid map selection')
        const entry = this.scene.locations.find(
            (entry) => entry.location.id === selection.locationId
        )
        assertExists(entry, 'Selection requires a map location')
        this.inspection = { selection, face: entry.face }
    }
    clearInspection() {
        this.inspection = undefined
    }
    setStyle(style: MapStyle) {
        assertExists(this.session.playerId, 'A map preference requires a player')
        this.styles[this.session.playerId] = style
    }
    select(selection: MapSelection, allowInspection = true) {
        if (this.track.showChoices) {
            this.plan.clear()
            const legal = this.track.locationIds
            const piece = tileGroupOf(this.view(), selection.locationId) ?? [selection.locationId]
            const previewed = this.track.preview?.locationId
            if (this.track.canBuild && previewed && piece.includes(previewed))
                this.tapPreview(selection, previewed)
            else if (this.track.canBuild) {
                const target = legal.includes(selection.locationId)
                    ? selection.locationId
                    : piece.find((id) => legal.includes(id))
                if (target) this.track.selectLocation(target)
            }
            return
        }
        if (this.routes.tap(selection)) return
        if (this.cityOffer?.locationIds.includes(selection.locationId))
            this.cityOffer.select(selection)
        else if (this.stations.canPlace && this.stations.locationIds.includes(selection.locationId))
            this.placeStation(selection)
        else if (allowInspection) this.inspect(selection)
        else this.plan.tap(selection.locationId)
    }

    /** A tap on a city a station may move to moves it there; any other tap turns the tile. */
    private tapPreview(selection: MapSelection, previewedLocationId: string) {
        const city =
            selection.locationId === previewedLocationId && 'nodeId' in selection
                ? selection.nodeId
                : undefined
        if (city && this.track.stationCityChoice?.nodeIds.includes(city))
            this.track.moveStationsTo(city)
        else this.track.rotatePreview()
    }
    private placeStation(selection: MapSelection) {
        const location = this.scene.locations.find(
            (entry) => entry.location.id === selection.locationId
        )
        assertExists(location, 'Station placement requires a map location')
        const separateCities = location.face.nodes.filter((node) => node.kind === 'city').length > 1
        if (separateCities && selection.kind !== 'slot' && selection.kind !== 'node') return
        const inCity = this.stations.choices.filter(
            (choice) =>
                choice.position.locationId === selection.locationId &&
                (!separateCities ||
                    ((selection.kind === 'slot' || selection.kind === 'node') &&
                        choice.position.nodeId === selection.nodeId))
        )
        // The space tapped, else an empty one before one whose station it would replace (1839 §14.4).
        const choice =
            (selection.kind === 'slot'
                ? inCity.find((choice) => sameStationPosition(choice.position, selection))
                : undefined) ??
            inCity.find((choice) => !this.replacesStation(choice.position)) ??
            inCity[0]
        if (!choice) return
        this.stations.selectPosition(choice)
        void this.stations.confirm()
    }
    /** Whether a station placed there takes the place of a station already in the space. */
    private replacesStation(position: StationPosition): boolean {
        const { map } = this.view()
        return this.session.state.stations.some(
            (station) =>
                station.status === 'placed' &&
                replaceableStation(map, station) &&
                sameStationPosition(station.position, position)
        )
    }
    private overfullCityKeyOf(
        stations: StationState['stations'],
        inventory: MapState['tileInventory']
    ): string {
        const { map, tileSet } = this.view()
        return overfullCityKeys(stations, new RailwayMapState(map, tileSet, inventory)).join('|')
    }
    private draw(
        inventory: MapState['tileInventory'],
        previous?: MapDrawing,
        overfullCities: readonly string[] = this.overfullCities
    ) {
        const view = this.view()
        return createMapDrawing(
            view.map,
            {
                tileSet: view.tileSet,
                inventory,
                markers: this.locationMarkers,
                liftedPrivateBlocks: this.liftedPrivateBlocks,
                overfullCities
            },
            view,
            previous
        )
    }
}

function cityOffer<Position extends { locationId: string; nodeId: string }>(
    positions: readonly Position[],
    choose: (position: Position) => void
): CityOffer {
    return {
        locationIds: [...new Set(positions.map((position) => position.locationId))],
        select(selection) {
            const position = offeredCity(positions, selection)
            if (position) choose(position)
        }
    }
}

function offeredCity<Position extends { locationId: string; nodeId: string }>(
    positions: readonly Position[],
    selection: MapSelection
): Position | undefined {
    const offered = positions.filter((position) => position.locationId === selection.locationId)
    if (offered.length === 1) return offered[0]
    return selection.kind === 'slot' || selection.kind === 'node'
        ? offered.find((position) => position.nodeId === selection.nodeId)
        : undefined
}
