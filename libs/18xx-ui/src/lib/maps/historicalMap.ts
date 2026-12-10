import { withTileGroups } from './tileGroups.js'
import type { MapSession } from '../session/mapModule.svelte.js'
import {
    RailwayMapState,
    isChooseHomeStation,
    isLayTile,
    isPlacePrivateMarker,
    isPlacePrivateStation,
    isPlaceStation,
    isPrivateTileLay,
    isRunTrains,
    trainsOwnedBy,
    type EighteenXXState,
    type RunTrains
} from '@tabletop/18xx'
import { assertExists, RecordedHistory, type GameAction, type GameState } from '@tabletop/common'
import { recordedRunRoutes, trainRouteOverlays } from '../routes/routePresentation.js'
import {
    createMapDrawing,
    overfullCityKeys,
    routeLocationIds,
    type MapRoute
} from './mapDrawing.js'
import {
    stationMapTokens,
    withPlayedMarkerArt,
    withStateMarkers,
    type LocationMarkerArt,
    type MapViewDefinition
} from './stationPresentation.js'
import { shownReservations, type ShownReservation } from './shownReservations.js'
import type { TitlePresentation } from '../session/titlePresentation.js'
import { runEarningsMark, type EarningsMark } from '../earnings/earningsMark.js'

/** Where an action changed the map, for the map preview its history row opens. */
export type HistoryMapPlacement = {
    /** What the preview's heading calls it, such as "station" or "Port token". */
    kind: string
    /** The company the preview's heading names. */
    companyId: string
    locationIds: readonly string[]
}

function familyMapPlacement(action: GameAction): HistoryMapPlacement | undefined {
    if (isLayTile(action) || isPrivateTileLay(action))
        return { kind: 'track lay', companyId: action.companyId, locationIds: [action.locationId] }
    if (isPlaceStation(action))
        return {
            kind: 'station',
            companyId: action.companyId,
            locationIds: [action.position.locationId]
        }
    if (isPlacePrivateStation(action))
        return {
            kind: 'station',
            companyId: action.metadata?.companyId ?? action.privateCompanyId,
            locationIds: [action.position.locationId]
        }
    if (isChooseHomeStation(action))
        return {
            kind: 'home station',
            companyId: action.companyId,
            locationIds: [action.locationId]
        }
    if (isPlacePrivateMarker(action))
        return {
            kind: 'marker',
            companyId: action.privateCompanyId,
            locationIds: [action.locationId]
        }
    return undefined
}

export type HistoricalMapState = MapSession['state'] &
    Pick<EighteenXXState, 'operatingSet' | 'trainInventory'>

export class HistoricalMaps<State extends GameState = EighteenXXState> {
    private source?: State
    private actions?: readonly GameAction[]
    private view?: MapViewDefinition
    private readonly cache = new Map<string, HistoricalMap>()
    /**
     * ``currentView`` is read per preview so presentation changes (token artwork) invalidate the
     * cache; each snapshot lays its own ``playedMarkerArt`` over it.
     */
    constructor(
        private readonly currentView: () => MapViewDefinition,
        private readonly companyName: (companyId: string) => string,
        private readonly read: (state: State) => HistoricalMapState,
        /** The reservations that still hold a space, as the title's station rules judge them. */
        private readonly openReservations: (
            state: HistoricalMapState
        ) => HistoricalMapState['stationReservations'] = (state) => state.stationReservations,
        private readonly titlePlacement: TitlePresentation['historyMapPlacement'] = undefined,
        private readonly liftedPrivateBlocks: (
            state: HistoricalMapState
        ) => readonly string[] = () => [],
        private readonly playedMarkerArt: (state: State) => LocationMarkerArt = () => ({})
    ) {}

    previews(action: GameAction): boolean {
        return !!this.subject(action)
    }

    private subject(action: GameAction): HistoryMapPlacement | undefined {
        // A company that ran no trains has no run to show.
        if (isRunTrains(action))
            return action.routes.length
                ? { kind: 'run', companyId: action.companyId, locationIds: [] }
                : undefined
        return familyMapPlacement(action) ?? this.titlePlacement?.(action)
    }

    preview(state: State, actions: readonly GameAction[], action: GameAction) {
        const view = this.currentView()
        if (this.source !== state || this.actions !== actions || this.view !== view) {
            this.source = state
            this.actions = actions
            this.view = view
            this.cache.clear()
        }
        const cached = this.cache.get(action.id)
        if (cached) {
            this.cache.delete(action.id)
            this.cache.set(action.id, cached)
            return cached
        }
        const subject = this.subject(action)
        assertExists(subject, 'Historical map requires a map action')
        const snapshotState = new RecordedHistory(state, actions).after(action.id)
        const snapshot = this.read(snapshotState)
        const company = snapshot.companies.find((company) => company.id === subject.companyId)
        assertExists(company, 'Historical map requires its operating company')
        const set = snapshot.operatingSet
        const run = isRunTrains(action) ? action : undefined
        const routes = trainRouteOverlays(run ? recordedRunRoutes(run) : [])
        // A lay outlines every hex its tile covers.
        const pieceIds =
            subject.kind === 'track lay'
                ? withTileGroups(view, subject.locationIds)
                : subject.locationIds
        const preview: HistoricalMap = {
            actionId: action.id,
            label: `${this.companyName(company.id)}${set ? ` · OR ${set.number}.${set.roundNumber}` : ''}`,
            kind: subject.kind,
            ...(run ? { run: this.runSummary(actions, snapshot, run, routes) } : {}),
            scene: createMapDrawing(
                view.map,
                {
                    tileSet: view.tileSet,
                    inventory: snapshot.tileInventory,
                    markers:
                        withStateMarkers(
                            snapshot.locationMarkers,
                            view.stateMarkers?.(snapshot) ?? []
                        ) ?? [],
                    liftedPrivateBlocks: this.liftedPrivateBlocks(snapshot),
                    overfullCities: overfullCityKeys(
                        snapshot.stations,
                        new RailwayMapState(view.map, view.tileSet, snapshot.tileInventory)
                    )
                },
                withPlayedMarkerArt(view, this.playedMarkerArt(snapshotState))
            ),
            tokens: stationMapTokens(snapshot, view),
            reservations: shownReservations(this.openReservations(snapshot), view, snapshot),
            stationAppearances: view.stations,
            routes,
            outlinedLocationIds: pieceIds,
            locations: run ? routeLocationIds(routes, view) : [...pieceIds]
        }
        this.cache.set(action.id, preview)
        if (this.cache.size > 3) this.cache.delete(this.cache.keys().next().value!)
        return preview
    }

    private runSummary(
        actions: readonly GameAction[],
        snapshot: HistoricalMapState,
        run: RunTrains,
        routes: readonly MapRoute[]
    ): HistoricalRunSummary {
        assertExists(run.metadata, 'A recorded run carries its result')
        const ownedTrainIds = new Set(
            trainsOwnedBy(snapshot, { kind: 'company', companyId: run.companyId }).map(
                (train) => train.id
            )
        )
        return {
            revenue: run.metadata.revenue,
            earningsMark: runEarningsMark(actions, run),
            trains: run.metadata.routes.map((route, index) => ({
                definitionId: route.definitionId,
                attachedDefinitionIds: route.attachedDefinitionIds ?? [],
                leased: !ownedTrainIds.has(route.trainId),
                revenue: route.revenue,
                color: routes[index].color
            }))
        }
    }
}

export type HistoricalRunTrain = {
    definitionId: string
    attachedDefinitionIds: readonly string[]
    leased: boolean
    revenue: number
    color: string
}

export type HistoricalRunSummary = {
    revenue: number
    earningsMark: EarningsMark | undefined
    trains: HistoricalRunTrain[]
}

export type HistoricalMap = {
    actionId: string
    label: string
    kind: string
    run?: HistoricalRunSummary
    scene: ReturnType<typeof createMapDrawing>
    tokens: ReturnType<typeof stationMapTokens>
    reservations: ShownReservation[]
    stationAppearances: MapViewDefinition['stations']
    routes: MapRoute[]
    /** The hexes the action placed on. */
    outlinedLocationIds: readonly string[]
    locations: string[]
}
