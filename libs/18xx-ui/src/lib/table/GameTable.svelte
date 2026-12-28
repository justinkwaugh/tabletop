<script lang="ts">
    import PlaceText from '../places/PlaceText.svelte'
    import './playerTint.css'
    import {
        DefaultCompanyPricePresentation,
        type CompanyPricePresentation
    } from './companyPresentation.js'
    import {
        defaultTableView,
        firstTabbedView,
        initialTableLayout,
        openedPanes,
        tabbedTableLayout,
        restoreTableWorkspace,
        saveTableWorkspace
    } from './tableWorkspace.js'
    import { historyMapFocus } from '../maps/historyMapFocus.js'
    import {
        routeColorVariables,
        runLocationIds,
        trainRouteOverlays
    } from '../routes/routePresentation.js'
    import { LatestRouteSolver } from '../routes/latestRouteSolver.js'
    import type { QueuedRouteWorker } from '../routes/routeSolveQueue.js'
    import { provideTableRouteSolver } from '../routes/tableRouteSolver.js'
    import TableNotices from './TableNotices.svelte'
    import PrivatePowerControls from '../privates/PrivatePowerControls.svelte'
    import PositionPanel from './PositionPanel.svelte'
    import TurnRecap from './TurnRecap.svelte'
    import { setPlaceLinks } from '../places/placeLinks.js'
    import type { PlaceConnection } from '../session/titlePresentation.js'
    import InstructionBar, { type TitleInstructions } from './InstructionBar.svelte'
    import TurnHeading from './TurnHeading.svelte'
    import {
        companyFocusLocations,
        companyNetworkFocusLocations
    } from '../maps/companyFocusLocations.js'
    import {
        RailwayMapState,
        cashOwnedBy,
        getCompany,
        actingOperatingCompany,
        type Company,
        type Train,
        type OperatingRules,
        type CertificatePool
    } from '@tabletop/18xx'
    import OperatingSteps from './OperatingSteps.svelte'
    import StockActionStrip from './StockActionStrip.svelte'
    import type { StockMenuOption } from '../stock/stockActionSelection.js'
    import CompanyDetails from './CompanyDetails.svelte'
    import CompanyCardLayout from './CompanyCardLayout.svelte'
    import Lightbox from '../presentation/Lightbox.svelte'
    import CompanyOrder from './CompanyOrder.svelte'
    import CompanyOrderOverview from './CompanyOrderOverview.svelte'
    import { onMount, untrack, tick, type Snippet } from 'svelte'
    import { MediaQuery } from 'svelte/reactivity'
    import {
        DefaultTableLayout,
        GameToaster,
        TabWorkspace,
        chainSidewaysScroll,
        workspaceLayout,
        DebouncedLayout,
        HistoryControls,
        GameChat,
        ScalingWrapper,
        setGameSession,
        toastNewChatMessages
    } from '@tabletop/frontend-components'
    import type {
        EighteenXXSessionView,
        MapLocationFollowUp
    } from '../session/eighteenXXSession.svelte.js'
    import {
        isMapRouteValid,
        mapSelectionRect,
        mapShareOfViewport,
        mapViewport,
        routeLocationIds,
        viewportRect,
        type MapRoute
    } from '../maps/mapDrawing.js'
    import MapScene from '../maps/MapScene.svelte'
    import HistoricalMapViewer from '../maps/HistoricalMapViewer.svelte'
    import StockMarketScene from '../stock/StockMarketScene.svelte'
    import MarketLegend from '../stock/MarketLegend.svelte'
    import LoanRateTable from '../loans/LoanRateTable.svelte'
    import { marketGeometry, marketLowerRightSpace } from '../stock/marketTokenLayout.js'
    import BoardInset from '../maps/BoardInset.svelte'
    import BoardFocus from './BoardFocus.svelte'
    import BoardAutoZoom from './BoardAutoZoom.svelte'
    import TileManifest from '../tiles/TileManifest.svelte'
    import type { NumberedShareNames } from './companyPresentation.js'
    import { companiesOnOffer, spreadsheetCompanies } from './spreadsheetCompanies.js'
    import UnstartedCompanyCard from './UnstartedCompanyCard.svelte'
    import CompanyStartContent from '../stock/CompanyStartContent.svelte'
    import OwnershipSpreadsheet from './OwnershipSpreadsheet.svelte'
    import TrackTilePicker from '../maps/TrackTilePicker.svelte'
    import TilePlanPicker from '../maps/TilePlanPicker.svelte'
    import LocationFollowUpPicker from '../maps/LocationFollowUpPicker.svelte'
    import LocationTileChoice from '../maps/LocationTileChoice.svelte'
    import PlayersPanel from './PlayersPanel.svelte'
    import EntityColumns from './EntityColumns.svelte'
    import { entityColumns, type EntityHolders } from './entityColumns.js'
    import { assertExists, type BoundingBox, type GameAction } from '@tabletop/common'
    import type { TitleActionDescription } from './historyDescription.js'
    import History from './History.svelte'
    import { tabOptions } from './tabOptions.js'
    import { TableHistory } from './tableHistory.svelte.js'
    import PrivateCards from './PrivateCards.svelte'
    import BankCard from '../bank/BankCard.svelte'
    import GameLog from './GameLog.svelte'
    import {
        resolveTabSettings,
        sharedTabSettings,
        withTabSetting,
        type PlayerCardFormat,
        type TabSettings
    } from './tabSettings.js'
    import { readsAsLines } from './historyLines.js'
    import RoundTabSettings from './RoundTabSettings.svelte'
    import { openRoundTab, roundKind, roundTabChoice } from './roundTabs.js'
    import LayoutSettings from './LayoutSettings.svelte'
    import { TableLayouts } from './tableLayouts.svelte.js'
    import CompanyStartPopover from '../stock/CompanyStartPopover.svelte'
    import { controlMiddleY } from './cardPress.js'
    import { flip } from 'svelte/animate'
    import { prefersReducedMotion } from 'svelte/motion'
    import HistoryLines from './HistoryLines.svelte'
    import TableHeader from './TableHeader.svelte'
    import { inlineVariables, tablePaletteVariables } from '../colors/tablePalette.js'
    import { PhoneLayoutQuery } from './displayChoices.js'
    import TrainBadge from '../trains/TrainBadge.svelte'
    import PhaseChart from '../phases/PhaseChart.svelte'
    import PhaseNotice from '../phases/PhaseNotice.svelte'
    import PhaseChartContent from '../phases/PhaseChartContent.svelte'
    import WealthChart from './WealthChart.svelte'
    import { seatOrderFrom } from './spreadsheetSort.js'
    import { LabelStacking } from './labelStacking.svelte.js'
    import {
        currentDepotCertificates,
        marketCertificates,
        type DepotCertificate,
        type PhaseChartData
    } from '../phases/phaseChart.js'
    type MapFocus = { key: string; outlinedLocationId?: string }
    const MapHexDiameter = 140
    const HexRadius = MapHexDiameter / 2
    const FocusRadius = 220
    // A place a link points to is shown with about four hexes of the map around it, enough to
    // see where on the board it lies.
    const PlaceRevealRadius = 4 * MapHexDiameter
    const RevealMargin = 24
    let {
        session,
        additionalStockActions = [],
        offTurnPanel,
        gameInformation,
        boardInformation,
        auctionLotDescription,
        numberedShareLocation,
        actions,
        historyDescription,
        historySetup,
        privateOperationDescription,
        createRouteWorker,
        boardPanel,
        playerCardsExtra,
        titleInstructions
    }: {
        session: EighteenXXSessionView
        additionalStockActions?: readonly StockMenuOption[]
        /** The title's own panel for a player acting while the game waits on another. */
        offTurnPanel?: Snippet
        gameInformation?: Snippet
        boardInformation?: Snippet
        auctionLotDescription?: (id: string) => string
        numberedShareLocation?: (companyId: string, number: number) => string | undefined
        actions: Snippet<[(locationId: string) => void, (trainId: string) => void]>
        historyDescription?: TitleActionDescription
        /** A title's account of its setup, shown as the oldest history entry. */
        historySetup?: Snippet
        privateOperationDescription: (
            privateCompanyId: string,
            companyId: string
        ) => string | undefined
        createRouteWorker: () => QueuedRouteWorker
        /** The title's own panel on the board, given a way to reveal a hex on the map. */
        boardPanel?: { label: string; content: Snippet<[(locationId: string) => void]> }
        /** A title's card after the players', for a player its rules run, as 1880 Romania's Amira. */
        playerCardsExtra?: Snippet
        /** A title's own standing instruction, shown in the instruction bar when `shown`. */
        titleInstructions?: TitleInstructions
    } = $props()
    const money = $derived(session.presentation.money)
    const terms = $derived(session.terms)
    const {
        marketPoolId,
        ipoPoolId,
        exchangePoolId,
        companyPricePresentation = DefaultCompanyPricePresentation,
        includedCompanyIds = [],
        numberedShareNames,
        mapFocusExcludedCompanyIds = [],
        trainColors,
        phaseColors,
        phaseChart: defaultPhaseChart,
        portfolioCompanyIds = [],
        includedPortfolioCompanyIds = [],
        privatePurchaseLabel = 'Buy privates'
    } = $derived(session.presentation)
    const phaseChart = $derived(
        session.presentation.phaseChartFor?.(session.gameState) ?? defaultPhaseChart
    )
    const gameOver = $derived(session.gameState.result !== undefined)
    const readOnlyPosition = $derived(
        session.isViewingHistory || gameOver || !session.myPlayer || !session.isMyTurn
    )
    const turnAttention = $derived(!readOnlyPosition && !session.isExploring)
    const auctionShownToAll = $derived(
        !session.isViewingHistory && !gameOver && session.privateAuctionActive
    )
    const auctionTurnPlayerId = $derived(
        readOnlyPosition && auctionShownToAll ? session.turnPlayerId() : undefined
    )
    let showPhaseChart = $state(false)
    const depotState = $derived({
        depot: session.trainDepot,
        inventory: session.gameState.trainInventory,
        availableDefinitionIds: session.availableTrainDefinitionIds
    })
    const currentCertificates = $derived(currentDepotCertificates(depotState))
    const openMarketCertificates = $derived(marketCertificates(depotState))

    const publishedArtwork = $derived(session.publishedArtwork)
    const tableColors = $derived(session.tablePresentation)
    const boardArtwork = $derived(publishedArtwork ? session.mapView.boardArtwork : undefined)
    const tableVariables = $derived(
        inlineVariables({
            ...tablePaletteVariables(tableColors.palette),
            ...routeColorVariables(session.routeColors),
            '--player-tint': `${session.playerTint}%`
        })
    )
    const tileAppearance = $derived(session.tileAppearance)
    // The saved preference can also change from another window or a rejected save, so
    // the fit follows the value rather than the click.
    function framePresentation(_table: HTMLElement, initial: boolean) {
        let current = initial
        return {
            update(next: boolean) {
                if (next === current) return
                current = next
                restoreRouteView = undefined
                void tick().then(() => fitMaps())
            }
        }
    }

    let mapWrapper = $state<ScalingWrapper>()
    let boardWrapper = $state<ScalingWrapper>()
    function mapViewers() {
        return [
            ...(mapWrapper ? [{ wrapper: mapWrapper, extents: mapExtents }] : []),
            ...(boardWrapper ? [{ wrapper: boardWrapper, extents: boardExtents }] : [])
        ]
    }
    function withinMap(node: Node) {
        return node instanceof Element && !!node.closest('.map-area')
    }
    function boardViewer() {
        return boardMode ? mapWrapper : boardWrapper
    }
    const boardAutoZoom = $derived(session.preferences.values.boardAutoZoom)
    function toggleBoardAutoZoom() {
        session.preferences.set({ boardAutoZoom: !boardAutoZoom }, 'family')
    }
    function autoZooms(wrapper: ScalingWrapper) {
        return boardAutoZoom || wrapper !== boardViewer()
    }
    function autoZoomViewers() {
        return mapViewers().filter(({ wrapper }) => autoZooms(wrapper))
    }
    function fitMaps(options?: { animate?: boolean }, viewers = mapViewers()) {
        for (const { wrapper } of viewers) wrapper.fitToContent(options)
    }
    function captureMaps(): ReturnType<ScalingWrapper['captureView']> {
        const views = autoZoomViewers().map(({ wrapper }) => ({
            wrapper,
            restore: wrapper.captureView()
        }))
        return (options) => {
            for (const { wrapper, restore } of views) if (autoZooms(wrapper)) restore(options)
        }
    }
    let mapBroughtForward = false
    function showMap() {
        mapBroughtForward = true
        if (!boardWrapper?.isVisible())
            selectedView = paneLayout.current && !openTabs.includes('Map') ? 'Board' : 'Map'
        // Selecting the Map tab draws its view only once the update lands.
        void tick().then(() => {
            if (mapOffScreenInEndPane())
                endPane?.scrollIntoView({ inline: 'end', block: 'nearest' })
        })
    }
    let mapFocus = $derived.by((): MapFocus | undefined => {
        session.gameState
        session.updatingVisibleState
        return undefined
    })
    async function toggleMapFocus(target: MapFocus, focus: () => void) {
        session.closeHistoricalMap()
        const restore = mapFocus?.key === target.key
        mapFocus = restore ? undefined : target
        showMap()
        await tick()
        if (restore) fitMaps({ animate: true })
        else focus()
    }
    function focusLocation(locationId: string) {
        session.map.inspect({ kind: 'hex', locationId })
        void toggleMapFocus({ key: `location:${locationId}` }, () => focusLocations([locationId]))
    }
    let revealedLocationId: string | undefined = $derived.by(() => {
        session.gameState
        return undefined
    })
    const outlinedLocationId = $derived(revealedLocationId ?? mapFocus?.outlinedLocationId)
    /** Focuses a place link's place each time it is pressed, wherever the map has since moved. */
    async function revealLocation(locationId: string) {
        session.closeHistoricalMap()
        if (mapFocus?.outlinedLocationId) mapFocus = undefined
        revealedLocationId = locationId
        showMap()
        await tick()
        // An auto-zooming map focuses the place with the map around it; another only brings it
        // into view.
        for (const viewer of mapViewers())
            if (autoZooms(viewer.wrapper))
                focusViewerLocations(viewer, [locationId], true, PlaceRevealRadius)
            else
                viewer.wrapper.revealRect(hexViewRect(locationId, HexRadius, viewer.extents), {
                    padding: RevealMargin,
                    animate: true
                })
    }
    async function focusConnection({ from, to }: PlaceConnection) {
        session.closeHistoricalMap()
        revealedLocationId = undefined
        mapFocus = { key: `connection:${from}:${to}`, outlinedLocationId: to }
        showMap()
        await tick()
        focusLocations([from, to], { radius: HexRadius })
    }
    setPlaceLinks({
        name: (locationId) => session.placeName(locationId),
        reveal: (locationId) => void revealLocation(locationId)
    })
    function focusCompany(companyId: string) {
        void toggleMapFocus({ key: `company:${companyId}` }, () => {
            const locations = companyNetworkFocusLocations(
                new RailwayMapState(
                    session.mapView.map,
                    session.mapView.tileSet,
                    session.gameState.tileInventory
                ),
                session.stations.displayState,
                companyId,
                session.map.homes
            )
            if (locations.length) focusLocations(locations)
        })
    }
    function focusRoute(trainId: string) {
        const route = (
            session.routes.shown ?? session.projectedRun.latest?.solution.result
        )?.routes.find((route) => route.trainId === trainId)
        if (!route) return
        void toggleMapFocus({ key: `route:${trainId}` }, () =>
            focusLocations(runLocationIds([route]))
        )
    }
    function previewHistoryMap(action: GameAction) {
        session.previewHistoryMap(action)
    }
    const displayedScene = $derived(session.map.displayedScene)
    const paneLayout = new MediaQuery('(min-width: 64rem)')
    const stackedTurnAttention = $derived(turnAttention && !paneLayout.current)
    const paneStripStacking = new LabelStacking()
    const actionStripStacking = new LabelStacking()
    const phoneLayout = new MediaQuery(PhoneLayoutQuery)
    let shownCompanyCardId: string | undefined = $derived.by(() => {
        paneLayout.current
        return undefined
    })
    const boardAvailable = untrack(() => !!session.mapView.boardAreas)
    const boardMode = $derived(boardAvailable && !paneLayout.current)
    const mapOverpan = $derived(paneLayout.current ? 'both' : 'focus')
    // Below the pane layout, drags may bring the map's edge 30% into the view; focusing a hex
    // still brings it to the centre.
    const MapGestureOverpanReach = 0.3
    // The tabbed layout saves whether the chips are shown; the paned layout always starts with them.
    let orderChipsShownPaned = $state(true)
    const orderChipsShown = $derived(
        paneLayout.current
            ? orderChipsShownPaned
            : session.preferences.values.operatingOrderChipsTabbed
    )
    function toggleOrderChips() {
        if (paneLayout.current) orderChipsShownPaned = !orderChipsShownPaned
        else session.preferences.set({ operatingOrderChipsTabbed: !orderChipsShown }, 'family')
    }
    let orderOverflowing = $state(false)
    let orderFirstVisible = $state(-1)
    let orderLastVisible = $state(-1)
    const orderWindowShown = $derived(orderChipsShown && orderOverflowing)
    const boardVariantId = $derived(session.gameState.tileInventory.variantId)
    const boardAreas = $derived(
        (boardVariantId ? session.mapView.variantBoardAreas?.[boardVariantId] : undefined) ??
            session.mapView.boardAreas
    )
    const bankCash = $derived.by(() => {
        const cash = cashOwnedBy(session.gameState, { kind: 'bank' })
        assertExists(cash, 'The board shows the bank, which requires a cash account')
        return cash
    })
    const boardExtents = $derived(
        [boardAreas?.market, boardAreas?.depot, boardPanel && boardAreas?.panel].filter(
            (area) => area !== undefined
        )
    )
    const boardViewport = $derived(
        mapViewport(displayedScene, MapHexDiameter, boardArtwork, boardExtents)
    )
    const mapExtents = $derived(boardMode ? boardExtents : [])
    type BoardFocusTarget = 'Full' | 'Map' | 'Market' | 'Depot'
    const boardFocusLabels = $derived<Record<BoardFocusTarget, string>>({
        Full: 'Full',
        Map: 'Map',
        Market: 'Market',
        Depot: terms.depot
    })
    let boardFocus = $state<{
        target: BoardFocusTarget
        restore: ReturnType<ScalingWrapper['captureView']>
    }>()
    function focusBoard(target: BoardFocusTarget, area?: BoundingBox) {
        const wrapper = boardViewer()
        if (!wrapper) return
        if (boardFocus?.target === target) {
            const { restore } = boardFocus
            boardFocus = undefined
            restore({ animate: true })
            return
        }
        boardFocus = { target, restore: boardFocus?.restore ?? wrapper.captureView() }
        // Markets print along the board's top, so a centred focus on a short (one-row) market pulls
        // blank space in above it; every market frames from its top edge instead.
        if (area)
            wrapper.focusRect(viewportRect(boardViewport, area), {
                animate: true,
                align: target === 'Market' ? 'top' : 'center'
            })
        else wrapper.fitToContent({ animate: true })
    }
    const boardFocusTarget = $derived(
        boardFocus?.target ?? (boardViewer()?.isZoomedOut() ? 'Full' : undefined)
    )
    // TOP prints its panels in the map's own corners, where Map would frame nearly the full board.
    const MapFocusMaxBoardShare = 0.9
    const mapFocusArea = $derived(
        mapShareOfViewport(displayedScene, boardViewport) < MapFocusMaxBoardShare
            ? displayedScene.bounds
            : undefined
    )
    const boardFocusOptions = $derived(
        (
            [
                ['Full', undefined],
                ['Map', mapFocusArea],
                ['Market', boardAreas?.market],
                ['Depot', boardAreas?.depot]
            ] as const
        )
            .filter(([target, area]) => target === 'Full' || area)
            .map(([target, area]) => ({
                label: boardFocusLabels[target],
                selected: boardFocusTarget === target,
                onSelect: () => focusBoard(target, area)
            }))
    )
    function focusLocations(
        locations: readonly string[],
        { animate = true, viewers = mapViewers(), radius = FocusRadius } = {}
    ) {
        for (const viewer of viewers) focusViewerLocations(viewer, locations, animate, radius)
    }
    function autoFocusLocations(locations: readonly string[], animate = true) {
        focusLocations(locations, { animate, viewers: autoZoomViewers() })
    }
    function hexViewRect(locationId: string, radius: number, extents: readonly BoundingBox[]) {
        return mapSelectionRect(
            displayedScene,
            { kind: 'hex', locationId },
            MapHexDiameter,
            radius,
            boardArtwork,
            extents
        )
    }
    function focusViewerLocations(
        { wrapper, extents }: ReturnType<typeof mapViewers>[number],
        locations: readonly string[],
        animate: boolean,
        radius: number
    ) {
        const rectangles = locations.map((locationId) => hexViewRect(locationId, radius, extents))
        const x = Math.min(...rectangles.map((rect) => rect.x))
        const y = Math.min(...rectangles.map((rect) => rect.y))
        const right = Math.max(...rectangles.map((rect) => rect.x + rect.width))
        const bottom = Math.max(...rectangles.map((rect) => rect.y + rect.height))
        wrapper.focusRect({ x, y, width: right - x, height: bottom - y }, { animate })
    }
    const consentPreview = $derived(session.gameState.trackConsent)
    const offeredCityLocationIds = $derived(session.map.offeredCityLocationIds)
    const choosingCity = $derived(offeredCityLocationIds.length > 0)
    const locationChoice = $derived(session.mapLocationChoice)
    const powerReservations = $derived.by(() => {
        const power = session.privateActions.titlePower
        return power?.kind === 'confirm' ? (power.reservations ?? []) : []
    })
    const maskPlacementLocations = $derived(
        !consentPreview &&
            (!!locationChoice ||
                choosingCity ||
                session.track.showChoices ||
                session.stations.canPlace)
    )
    const mapTakesTaps = $derived(
        !consentPreview &&
            (maskPlacementLocations || session.routes.editable || session.tilePlan.available)
    )
    const placementLocationIds = $derived(
        locationChoice
            ? locationChoice.locationIds
            : choosingCity
              ? offeredCityLocationIds
              : !session.privateActions.trackPowerSelection && session.stations.canPlace
                ? session.stations.locationIds
                : session.track.pieceLocationIds
    )
    const highlightedPlacementLocationIds = $derived(
        !locationChoice && session.track.showChoices
            ? [...new Set([...session.track.reachableLocationIds, ...placementLocationIds])]
            : placementLocationIds
    )
    const placementFocusKey = $derived(
        consentPreview?.id ??
            (maskPlacementLocations
                ? JSON.stringify([session.gameState.machineState, highlightedPlacementLocationIds])
                : undefined)
    )
    const activePlacementFocusKey = $derived(
        session.isViewingHistory || session.updatingVisibleState ? undefined : placementFocusKey
    )
    function framePlacement(_table: HTMLElement, initialKey: string | undefined) {
        let request = 0
        function frame(key: string | undefined) {
            const current = ++request
            if (!key) return
            const locations = consentPreview
                ? [consentPreview.details.locationId]
                : [...highlightedPlacementLocationIds]
            if (!locations.length) return
            showMap()
            void tick().then(() => {
                if (current === request) autoFocusLocations(locations)
            })
        }
        frame(initialKey)
        return {
            update: frame,
            destroy: () => {
                request++
            }
        }
    }
    let restoreRouteView: ReturnType<ScalingWrapper['captureView']> | undefined
    const runningCompanyId = $derived(
        !session.isViewingHistory && session.routes.editorVisible
            ? session.gameState.routeStep?.companyId
            : undefined
    )
    const routePreview = $derived(
        !session.isViewingHistory && session.routes.solved?.result.routes.length
            ? session.routes.solved
            : undefined
    )
    type RouteFraming = {
        runningCompanyId: string | undefined
        preview: typeof routePreview
        titleRoutes: readonly MapRoute[]
    }
    function frameRoutes(_table: HTMLElement, initial: RouteFraming) {
        let framed: RouteFraming = {
            runningCompanyId: undefined,
            preview: undefined,
            titleRoutes: []
        }
        let request = 0
        function frame(next: RouteFraming) {
            const previous = framed
            framed = next
            if (
                (previous.runningCompanyId &&
                    previous.runningCompanyId !== next.runningCompanyId) ||
                (previous.titleRoutes.length && !next.titleRoutes.length)
            ) {
                const restore = restoreRouteView
                restoreRouteView = undefined
                if (!session.isViewingHistory) restore?.({ animate: true })
            }
            if (next.preview === previous.preview && next.titleRoutes === previous.titleRoutes)
                return
            const current = ++request
            const preview = next.preview
            const titleRoutes = next.titleRoutes
            if (!preview && !titleRoutes.length) return
            mapFocus = undefined
            showMap()
            void tick().then(() => {
                if (current !== request) return
                restoreRouteView ??= captureMaps()
                autoFocusLocations(
                    preview
                        ? runLocationIds(preview.result.routes)
                        : routeLocationIds(titleRoutes, session.mapView)
                )
            })
        }
        frame(initial)
        return {
            update: frame,
            destroy: () => {
                request++
            }
        }
    }
    type StartCompanySelection = typeof session.stock.selectedStartCompany
    function frameStartCompany(_table: HTMLElement, initial: StartCompanySelection) {
        let returnTo:
            | { view: string; restore: ReturnType<ScalingWrapper['captureView']> | undefined }
            | undefined
        let request = 0
        function frame(selected: StartCompanySelection) {
            const current = ++request
            if (!selected) {
                const origin = returnTo
                returnTo = undefined
                if (
                    !origin ||
                    session.busy ||
                    session.updatingVisibleState ||
                    session.isViewingHistory
                )
                    return
                selectedView = origin.view
                void tick().then(() => {
                    if (current === request) origin.restore?.({ animate: true })
                })
                return
            }
            returnTo ??= { view, restore: captureMaps() }
            session.closeHistoricalMap()
            showMap()
            void tick().then(() => {
                if (current !== request) return
                const locations = companyFocusLocations(
                    session.stations.displayState,
                    selected.companyId,
                    session.map.homes
                )
                if (locations.length) autoFocusLocations(locations)
            })
        }
        frame(initial)
        return {
            update: frame,
            destroy: () => {
                request++
            }
        }
    }

    const historicalFocus = $derived.by(() => {
        if (!session.isViewingHistory) return undefined
        return historyMapFocus(session.gameState, session.mapView, session.actions.at(-1))
    })
    const historyMapSettled = $derived(
        !session.updatingVisibleState &&
            session.history.visibleContext.state.actionCount === session.gameState.actionCount
    )
    // While a history step is still settling, keep the last settled routes so the route mask
    // does not drop out between one step's map and the next. Only routes that still resolve on
    // the displayed scene are kept, and only while viewing history: during an undo the scene
    // changes before the routes do, and a stale segment would fail the map's overlay checks.
    let settledRoutes: MapRoute[] = []
    const mapRoutes = $derived.by((): MapRoute[] => {
        if (!historyMapSettled)
            return session.isViewingHistory
                ? settledRoutes.filter((route) => isMapRouteValid(displayedScene, route))
                : session.projectedRun.overlays
        settledRoutes = historicalFocus
            ? trainRouteOverlays(historicalFocus.routes)
            : session.titleMapRoutes.length
              ? [...session.titleMapRoutes]
              : session.routes.overlays.length
                ? session.routes.overlays
                : session.projectedRun.overlays
        return settledRoutes
    })
    const routeSolver = provideTableRouteSolver(() => createRouteWorker())
    function latestRunAction<
        Request extends { key?: string } & Parameters<typeof routeSolver.solve>[0]
    >(events: ConstructorParameters<typeof LatestRouteSolver<Request>>[1]) {
        return (_table: HTMLElement, request: Request | undefined) => {
            const solver = new LatestRouteSolver<Request>(routeSolver, events)
            solver.solve(request)
            return {
                update: (next: Request | undefined) => solver.solve(next),
                destroy: () => solver.destroy()
            }
        }
    }
    const projectRuns = latestRunAction<NonNullable<typeof session.projectedRun.request>>({
        solved: (solved, solution) => session.projectedRun.setSolved(solved, solution),
        failed: (failed) => session.projectedRun.setFailed(failed)
    })
    const resolveReplayRuns = latestRunAction<NonNullable<typeof session.replay.runRequest>>({
        solved: (solved, solution) => session.replay.setSolved(solved.key, solution),
        failed: (failed) => session.replay.setFailed(failed.key)
    })
    const mapMask = $derived.by(
        ():
            | { legalLocationIds: readonly string[]; highlightedLocationIds: readonly string[] }
            | undefined => {
            if (session.isViewingHistory)
                return mapRoutes.length
                    ? {
                          legalLocationIds: [],
                          highlightedLocationIds: routeLocationIds(mapRoutes, session.mapView)
                      }
                    : undefined
            if (session.tileSites.definitionId)
                return {
                    legalLocationIds: session.tileSites.locationIds,
                    highlightedLocationIds: session.tileSites.locationIds
                }
            if (maskPlacementLocations)
                return {
                    legalLocationIds: placementLocationIds,
                    highlightedLocationIds: highlightedPlacementLocationIds
                }
            if (session.tilePlan.locationId)
                return {
                    legalLocationIds: session.tilePlan.locationIds,
                    highlightedLocationIds: session.tilePlan.pieceLocationIds
                }
            if (
                (session.titleMapRoutes.length ||
                    (routePreview && !session.routes.editor.trainId)) &&
                mapRoutes.length
            )
                return {
                    legalLocationIds: [],
                    highlightedLocationIds: routeLocationIds(mapRoutes, session.mapView)
                }
            return undefined
        }
    )
    const settledHistoricalFocus = $derived(
        historyMapSettled && (mapWrapper || boardWrapper) ? historicalFocus : undefined
    )
    function frameHistory(_table: HTMLElement, initial: typeof settledHistoricalFocus) {
        let request = 0
        function frame(target: typeof settledHistoricalFocus) {
            const current = ++request
            if (!target) return
            void tick().then(() => {
                if (current !== request) return
                if (target.locations.length) autoFocusLocations(target.locations, false)
                else fitMaps({}, autoZoomViewers())
            })
        }
        frame(initial)
        return {
            update: frame,
            destroy: () => {
                request++
            }
        }
    }

    const gameState = $derived(session.gameState)
    const wealthPlayers = $derived(
        seatOrderFrom(
            session.gameState.players.map((player) => player.playerId),
            session.myPrimaryPlayer?.id
        ).map((playerId) => ({
            playerId,
            name: session.getPlayerName(playerId),
            color: session.playerColorValue(playerId)
        }))
    )
    const headerPlayerId = $derived(
        gameState.activePlayerIds.length === 1 ? gameState.activePlayerIds[0] : undefined
    )
    const operating = $derived(session.operatingSetUnderway)
    const operatedCompanyIds = $derived(
        operating ? (gameState.operatingSet?.completedCompanyIds ?? []) : []
    )
    const operatingCompanyId = $derived(
        operating && !gameState.result ? actingOperatingCompany(gameState) : undefined
    )
    // The current operating company's terrain costs, while play is live.
    const terrainDiscounts = $derived(
        operatingCompanyId && !session.isViewingHistory
            ? session.presentation.terrainDiscounts?.(gameState, operatingCompanyId)
            : undefined
    )
    // A company closed during the round, such as one nationalized after it ran, leaves the order.
    const companyOrder = $derived(
        session.operatingOrder
            .map((id) => getCompany(gameState, id))
            .filter((company) => !company.closed)
    )
    /** The order under way, or between operating rounds the one to come. */
    const currentOrUpcomingOrder = $derived(
        operating ? companyOrder : companyOrder.filter((company) => company.floated)
    )
    // Company cards and the spreadsheet follow the operating order.
    const displayedCompanyOrder = $derived(companyOrder.map((company) => company.id))
    const startedCompanies = $derived(
        spreadsheetCompanies(
            gameState,
            session.charters,
            session.actions,
            session.gameState.actionCount,
            displayedCompanyOrder,
            includedCompanyIds
        )
    )
    const entities = $derived(entityColumns(gameState, startedCompanies, portfolioCompanyIds))
    const unstartedPresentation = $derived(session.presentation.unstartedCompanies)
    const bankCompaniesToStart = $derived(
        companiesOnOffer(gameState, session.charters, (companyId) =>
            session.companyStartOnOffer(companyId)
        )
    )
    const companiesToStart = $derived(unstartedPresentation ? bankCompaniesToStart : [])
    const cardFlipDuration = $derived(
        session.restoredSilently || prefersReducedMotion.current ? 0 : 200
    )
    /** Where a company card's start is shown: on the card, unless choosing a home hides the card. */
    type CardStartOpening = { number: number; companyId: string; boardInView: boolean } & (
        | { place: 'card' | 'action-area' }
        | { place: 'popover'; opener: HTMLElement; anchor: BoundingBox; pointerY: number }
    )
    let cardStartOpenings = 0
    // Held here rather than on the card, as choosing a home may bring the map forward over it.
    let cardStartOpening = $derived.by((): CardStartOpening | undefined => {
        session.updatingVisibleState
        session.cardStarts.stagedCompanyId
        return undefined
    })
    const shownCardStart = $derived(
        cardStartOpening && session.cardStarts.selected(cardStartOpening.companyId)
            ? cardStartOpening
            : undefined
    )
    function toggleCardStart(companyId: string, opener?: HTMLElement) {
        const reopening = shownCardStart?.companyId !== companyId
        closeCardStart()
        if (!reopening) return
        openCardTrades = undefined
        session.cardStarts.open(companyId)
        const boardInView =
            mapViewers().some(({ wrapper }) => wrapper.isVisible()) && !mapOffScreenInEndPane()
        cardStartOpenings += 1
        const opening = { number: cardStartOpenings, companyId, boardInView }
        if (session.cardStarts.awaitingHome && !boardInView)
            cardStartOpening = { ...opening, place: 'action-area' }
        else if (opener)
            cardStartOpening = {
                ...opening,
                place: 'popover',
                opener,
                anchor: opener.getBoundingClientRect(),
                pointerY: controlMiddleY(opener)
            }
        else cardStartOpening = { ...opening, place: 'card' }
    }
    function closeCardStart() {
        if (shownCardStart) session.cardStarts.close(shownCardStart.companyId)
        cardStartOpening = undefined
    }
    let openCardTrades = $derived.by((): string | undefined => {
        session.updatingVisibleState
        return undefined
    })
    function setOpenCardTrades(card: string | undefined) {
        if (card) closeCardStart()
        openCardTrades = card
    }
    setGameSession(untrack(() => session))
    // Preferences that could not be loaded are neither saved over nor drafted.
    const layoutStorageKey = () =>
        session.preferences.unavailable ? undefined : session.preferences.storageKey('family')
    const layoutPreference: DebouncedLayout = new DebouncedLayout(
        () => ({
            ready: session.preferences.ready,
            key: layoutStorageKey(),
            value: session.preferences.values.paneLayout
        }),
        (value) => layouts.persist(value)
    )
    const views = [
        'Map',
        'Market',
        'Spreadsheet',
        'Companies',
        'Tiles',
        'Player Aid',
        'Actions'
    ] as const
    const sidebarViews = ['Players', 'History', 'Chat']
    let sidebarPane: HTMLDivElement | undefined = $state()
    let sidebarDeleted = $state(false)
    const tabbedSidebarShown = $derived(!paneLayout.current && !sidebarDeleted)
    let endPane: HTMLDivElement | undefined = $state()

    // iOS gives a whole swipe to one scroller. A tab view that can scroll would take the swipe while
    // its bottom is still below the screen, so on a phone the views hold still until the stacked
    // body has scrolled to its end.
    let stackedBodyShortOfEnd = $state(false)
    function watchStackedBodyEnd(body: HTMLDivElement) {
        const update = () => {
            stackedBodyShortOfEnd = body.scrollHeight - body.clientHeight - body.scrollTop > 1
        }
        const resizes = new ResizeObserver(update)
        resizes.observe(body)
        for (const child of body.children) resizes.observe(child)
        body.addEventListener('scroll', update, { passive: true })
        update()
        return () => {
            resizes.disconnect()
            body.removeEventListener('scroll', update)
        }
    }
    let endPaneShown = $state(false)
    const tabbedEndShown = $derived(phoneLayout.current && endPaneShown)
    let mapView: HTMLDivElement | undefined = $state()
    function mapOffScreenInEndPane() {
        if (!endPane || !mapView || !endPane.contains(mapView)) return false
        const rect = endPane.getBoundingClientRect()
        return Math.round(rect.left) < 0 || Math.round(rect.right) > window.innerWidth
    }
    const shownChats = new Set<string>()
    function trackChatShown(tab: string, active: boolean) {
        if (!active) return
        shownChats.add(tab)
        return () => {
            shownChats.delete(tab)
        }
    }
    onMount(() => toastNewChatMessages(session, () => paneLayout.current || shownChats.size > 0))
    const initialView = 'Map'
    let selectedView = $state<string>(initialView)
    const view = $derived(selectedView)
    // A title's words never change, so the tab layout reads them once.
    const tabTerms = untrack(() => session.terms)
    const workspaceTabs = views.map((id) => ({
        id,
        label: id === 'Market' ? tabTerms.stockMarket : id,
        closable: id !== 'Actions',
        ...(id === 'Spreadsheet' ? { shortLabel: 'Sheet' } : {})
    }))
    const paneTabs = [
        ...workspaceTabs,
        { id: 'Depot', label: tabTerms.depot, optional: true },
        { id: 'Bank', label: 'Bank', optional: true },
        { id: 'Operating Order', label: 'Operating Order', optional: true, strip: true },
        ...(untrack(() => session.privates.companies.length)
            ? [{ id: 'Privates', label: 'Privates', optional: true }]
            : []),
        { id: 'Log', label: 'Log', optional: true },
        { id: 'Stats', label: 'Stats', optional: true },
        { id: 'Entities', label: 'Entities', optional: true },
        ...(boardAvailable ? [{ id: 'Board', label: 'Board', optional: true }] : []),
        { id: 'Game info', label: 'Game info', strip: true },
        ...sidebarViews.map((id) => ({
            id,
            label: id,
            ...(id === 'Players' ? { strip: true } : {})
        }))
    ]
    const tabbedLayout = untrack(() =>
        tabbedTableLayout({
            marketLabel: tabTerms.stockMarket,
            depotLabel: tabTerms.depot,
            board: boardAvailable,
            chat: session.chatAvailable,
            gameInformation: !!gameInformation,
            privates: session.privates.companies.length > 0
        })
    )
    const layouts = new TableLayouts(
        paneTabs,
        untrack(() => session.preferences),
        layoutPreference,
        layoutStorageKey
    )
    const savedTableLayout = $derived(restoreTableWorkspace(layouts.shown, paneTabs))
    const tabSettings = $derived(
        paneLayout.current
            ? layouts.settings
            : resolveTabSettings(
                  session.preferences.values.tabbedSettings,
                  sharedTabSettings(session.preferences.values, true)
              )
    )
    function setTabSetting(tab: keyof TabSettings, key: string, value: string) {
        if (paneLayout.current) layouts.setTabSetting(tab, key, value)
        else
            session.preferences.set(
                { tabbedSettings: withTabSetting(tabSettings, tab, key, value) },
                'family'
            )
    }
    const companyCardsWrap = $derived(tabSettings.Companies.rows === 'wrap')
    const companyCardsWide = $derived(tabSettings.Companies.cards === 'wide')
    const companyCardsUnstarted = $derived(tabSettings.Companies.unstarted === 'shown')
    /** The Companies cards, those not started after the rest. A company keeps its card as it starts. */
    const shownCompanyCards = $derived([
        ...startedCompanies.map((company) => ({ company, started: true })),
        ...(companyCardsUnstarted ? companiesToStart : [])
            .filter((company) => !startedCompanies.some(({ id }) => id === company.id))
            .map((company) => ({ company, started: false }))
    ])
    function toggleCompanyCardsUnstarted() {
        // A start staged on a card would stay staged with nowhere to finish or drop it.
        closeCardStart()
        setTabSetting('Companies', 'unstarted', companyCardsUnstarted ? 'hidden' : 'shown')
    }
    const openTabs = $derived(
        workspaceLayout(openedPanes(layouts.shown, paneTabs)).panes.flatMap(({ pane }) => pane.tabs)
    )
    const currentRoundKind = $derived(roundKind(session))
    const roundChoice = $derived(
        roundTabChoice(session.preferences.values.roundTabs, currentRoundKind, layouts.leavesTabs)
    )
    const roundTab = $derived(openRoundTab(roundChoice, openTabs))
    /** Brings a round's tab forward as it begins, or as the player picks another for it. */
    function followRound(_panes: HTMLElement, _round: string) {
        // The panes a change of layout draws are there only once the update lands.
        const bringForward = () =>
            void tick().then(() => {
                if (roundTab) selectedView = roundTab
            })
        // A decision on the map opened it before the panes were drawn.
        if (!mapBroughtForward) bringForward()
        return { update: bringForward }
    }
    const history = $derived(new TableHistory(session, () => historyDescription))
    let historyWidth = $state(0)
    let historyHeight = $state(0)
    const historyNewestFirst = $derived(tabSettings.History.order === 'newestFirst')
    const historyInLines = $derived(
        readsAsLines(tabSettings.History.view, { width: historyWidth, height: historyHeight })
    )
    const companyOrderProps = $derived({
        stationToken: terms.stationToken,
        money,
        showDetails: true,
        companyName: (companyId: string) => session.companyName(companyId),
        gameState,
        neutral: session.mapView.map,
        trainDepot: session.trainDepot,
        trainColors,
        trainTokens: (train: Train) => session.presentation.trainTokens?.(gameState, train),
        trainBadgeMark: (train: Train) => session.presentation.trainBadgeMark?.(gameState, train),
        requiresTrain: (companyId: string) => session.companyRequiresTrain(companyId),
        appearances: session.mapView.stations,
        completedCompanyIds: operatedCompanyIds,
        currentCompanyId: operatingCompanyId,
        restoredSilently: session.restoredSilently
    })
    function preferBoard() {
        untrack(() => {
            if (selectedView !== initialView) return
            selectedView = defaultTableView(savedTableLayout, paneTabs)
        })
    }

    let tabbedViewDefaulted = false
    function preferFirstTabbedView() {
        untrack(() => {
            if (tabbedViewDefaulted) return
            tabbedViewDefaulted = true
            if (mapBroughtForward || selectedView !== initialView) return
            selectedView = firstTabbedView(session.preferences.values.tabbedLayout, tabbedLayout)
        })
    }

    function navigateByShortcut(event: KeyboardEvent) {
        if (
            event.defaultPrevented ||
            event.repeat ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey
        )
            return
        const target = event.target
        if (
            target instanceof HTMLElement &&
            (target.isContentEditable ||
                target.closest('input, textarea, select, [role="textbox"], [role="dialog"]'))
        )
            return
        const key = event.key.toLowerCase()
        const viewIndex = ['m', 'k', 's', 't', 'a'].indexOf(key)
        if (viewIndex >= 0) {
            event.preventDefault()
            selectedView = ['Map', 'Market', 'Spreadsheet', 'Tiles', 'Actions'][viewIndex]
            return
        }
        const sidebarIndex = ['p', 'h', 'c'].indexOf(key)
        if (sidebarIndex >= 0) {
            event.preventDefault()
            selectedView = sidebarViews[sidebarIndex]
        }
    }
</script>

<svelte:window onkeydown={navigateByShortcut} />

{#snippet playerCards(format: PlayerCardFormat, holders?: EntityHolders)}<PlayersPanel
        {session}
        {format}
        playerIds={holders?.playerIds}
        {auctionLotDescription}
        {numberedShareNames}
        {numberedShareLocation}
        onFocusLocation={focusLocation}
        {mapFocusExcludedCompanyIds}
        onFocusCompany={focusCompany}
        onShowCompanyCard={paneLayout.current
            ? undefined
            : (companyId) => (shownCompanyCardId = companyId)}
        portfolioCompanyIds={holders?.portfolioCompanyIds ?? portfolioCompanyIds}
    />{#if playerCardsExtra && !holders?.playerIds}{@render playerCardsExtra()}{/if}{/snippet}

{#snippet companyCard(
    company: Company,
    {
        layout = 'vertical',
        onFocusConnection,
        readOnly = false
    }: {
        layout?: 'wide-fill' | 'vertical'
        onFocusConnection?: (connection: PlaceConnection) => void
        readOnly?: boolean
    } = {}
)}<CompanyDetails
        offersTrades={!readOnly}
        openTrades={openCardTrades}
        onOpenTrades={setOpenCardTrades}
        pricePresentation={companyPricePresentation}
        {layout}
        {company}
        {session}
        {trainColors}
        onPreviewMap={previewHistoryMap}
        {onFocusConnection}
    />{/snippet}

{#snippet bankCard()}<BankCard
        {session}
        {depotState}
        companiesToStart={bankCompaniesToStart}
    />{/snippet}
{#snippet sidebarTabIcon(id: string)}
    {#if sidebarViews.includes(id) || id === 'Log'}
        <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            {#if id === 'Players'}<path
                    d="M10 1a9 9 0 1 0 0 18 9 9 0 0 0 0-18m0 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6m-5 11a5 5 0 0 1 10 0Z"
                ></path>
            {:else if id === 'History'}<circle cx="10" cy="10" r="9"></circle><path
                    d="M10 4v6l4 2"
                    fill="none"
                    stroke="var(--rail-surface,#faf7f2)"
                    stroke-width="1.5"
                ></path>
            {:else}<path d="M2 2h16v12h-7l-5 4v-4H2Z"></path>{/if}
        </svg>
        {#if (id === 'Chat' || id === 'Log') && session.hasUnreadMessages}<span
                class="unread-chat"
                aria-hidden="true"
            ></span>{/if}
    {/if}
{/snippet}

{#snippet orderCompanyDetails(company: Company)}<CompanyDetails
        pricePresentation={companyPricePresentation}
        onFocusConnection={focusConnection}
        onPreviewMap={previewHistoryMap}
        {trainColors}
        {session}
        {company}
    />{/snippet}

{#snippet historyPanel()}<History
        onPreviewMap={previewHistoryMap}
        {session}
        {trainColors}
        {history}
        setup={historySetup}
        newestFirst={historyNewestFirst}
    />{/snippet}

{#snippet mapScene(interactive: boolean, extents: readonly BoundingBox[] = [])}
    <MapScene
        revenueStageColors={session.mapView.revenueStageColors}
        scene={displayedScene}
        artwork={boardArtwork}
        tokens={session.map.displayedTokens}
        stationAppearances={session.mapView.stations}
        reservations={session.map.displayedReservations}
        placementPreviews={powerReservations}
        reservationInitials={session.reservationInitials}
        routes={mapRoutes}
        selection={session.isViewingHistory
            ? historyMapSettled
                ? historicalFocus?.selection
                : undefined
            : session.map.selection}
        maskUnavailableLocations={!!mapMask}
        selectableLocationIds={session.tilePlan.available
            ? session.tilePlan.locationIds
            : undefined}
        legalLocationIds={mapMask?.legalLocationIds}
        highlightedLocationIds={mapMask?.highlightedLocationIds}
        previewLocationId={session.track.displayedPreview?.locationId ??
            session.stations.preview?.position.locationId ??
            session.tilePlan.previewedLocationId}
        tileGroups={session.track.showChoices || session.tilePlan.locationId
            ? session.mapView.tileGroups
            : undefined}
        translucentLocationId={consentPreview?.details.locationId}
        appearance={tileAppearance}
        hexDiameter={MapHexDiameter}
        outlinedLocationIds={outlinedLocationId ? [outlinedLocationId] : []}
        {extents}
        {terrainDiscounts}
        onselect={interactive && mapTakesTaps
            ? (selection) =>
                  locationChoice?.locationIds.includes(selection.locationId)
                      ? locationChoice.choose(
                            selection.locationId,
                            'nodeId' in selection ? selection.nodeId : undefined
                        )
                      : session.map.select(selection, false)
            : undefined}
    />
{/snippet}

{#snippet tilePlanPicker(viewport: HTMLDivElement)}
    <TilePlanPicker
        plan={session.tilePlan}
        {viewport}
        scene={session.map.scene}
        mapView={session.mapView}
        appearance={tileAppearance}
    />
{/snippet}

{#snippet followUpPicker(followUp: MapLocationFollowUp, viewport: HTMLDivElement)}
    {#if followUp.select && followUp.options.every((option) => option.tile)}<LocationTileChoice
            {followUp}
            {viewport}
            orientation={session.mapView.map.definition.orientation}
            appearance={tileAppearance}
        />{:else}<LocationFollowUpPicker {followUp} {viewport} />{/if}
{/snippet}

{#snippet boardInsets()}
    {#if boardAreas?.market}<BoardInset
            label="Stock market"
            area={viewportRect(boardViewport, boardAreas.market)}
        >
            {@const corner = boardInformation
                ? marketLowerRightSpace(
                      session.stockMarketChart,
                      marketGeometry(
                          session.stockMarketChart,
                          session.presentation.marketCell,
                          session.presentation.marketZones,
                          {
                              wraps: session.presentation.marketWraps,
                              sections: session.presentation.marketSections,
                              waitingSides: session.presentation.waitingCompanies?.sides
                          }
                      )
                  )
                : undefined}
            <div class="board-market">
                <StockMarketScene
                    cell={session.presentation.marketCell}
                    wraps={session.presentation.marketWraps}
                    sections={session.presentation.marketSections}
                    animation={session.marketAnimation}
                    appearances={session.mapView.stations}
                    chart={session.stockMarketChart}
                    market={session.gameState.stockMarket}
                    companyName={(companyId) => session.companyName(companyId)}
                    zones={session.presentation.marketZones}
                    ledge={session.presentation.marketLedge}
                    markers={session.marketMarkers}
                    waiting={session.waitingCompanies}
                />
                {#if session.loans.rateTable}<LoanRateTable
                        {money}
                        view={session.loans.rateTable}
                    />{/if}
                {#if boardInformation && corner}<div
                        class="market-corner"
                        style:left={`${corner.x}px`}
                        style:top={`${corner.y}px`}
                        style:width={`${corner.width}px`}
                        style:height={`${corner.height}px`}
                    >
                        {@render boardInformation()}
                    </div>{/if}
            </div>
        </BoardInset>{/if}
    {#if boardAreas?.depot}<BoardInset
            label={`Train ${terms.depot.toLowerCase()}`}
            area={viewportRect(boardViewport, boardAreas.depot)}
        >
            <div class="board-depot">
                <PhaseChartContent
                    {money}
                    {depotState}
                    depotOnly
                    onBoard
                    bank={{ cash: bankCash, broken: !!session.gameState.bank.broken }}
                    chart={phaseChart}
                    currentPhaseId={session.gameState.phaseId}
                    {trainColors}
                    {phaseColors}
                    tileColors={tileAppearance.colors}
                    tileColorNames={tileAppearance.colorNames}
                />
            </div>
        </BoardInset>{/if}
    {#if boardAreas?.panel && boardPanel}<BoardInset
            label={boardPanel.label}
            area={viewportRect(boardViewport, boardAreas.panel)}
        >
            <div class="board-panel">{@render boardPanel.content(revealLocation)}</div>
        </BoardInset>{/if}
{/snippet}

{#snippet historyControls(bordered = true)}
    <HistoryControls
        borderClass={bordered ? 'border-b border-[var(--rail-border,#b8a995)]' : ''}
        enabledColor="text-[var(--rail-text,#695540)]"
        disabledColor="text-[var(--rail-inactive,#b9ae9f)]"
        bgClass="bg-transparent"
    />
{/snippet}

{#snippet depotCertificate({ definitionIds, remaining }: DepotCertificate)}
    <span class="depot-type"
        >{#each definitionIds as definitionId, index (definitionId)}{#if index > 0}<span
                    class="depot-face-separator">/</span
                >{/if}<TrainBadge
                name={session.certificateName(definitionId)}
                color={trainColors[definitionId]}
            />{/each}
        <span class="depot-count">{remaining === 'unlimited' ? '∞' : `×${remaining}`}</span></span
    >
{/snippet}
{#snippet gameInformationStrip(stacking: LabelStacking)}
    <button
        class="game-information"
        onclick={() => (showPhaseChart = true)}
        aria-haspopup="dialog"
        aria-label="Open phase chart"
        {@attach (row) => {
            session.gameState
            return stacking.attach(row)
        }}
    >
        <span class="game-information-item">
            <span class="information-label">Phase</span>
            <TrainBadge
                name={session.phaseName(session.gameState.phaseId)}
                color={phaseColors[session.gameState.phaseId]}
            />
        </span>
        <span class="game-information-item">
            <span
                class="information-label train-limit-label"
                class:stacked={stacking.stacked}
                data-stacking-label><span>Train</span> <span>limit</span></span
            >
            <span class="train-limit-value"
                >{phaseChart.phases.find((phase) => phase.id === session.gameState.phaseId)
                    ?.trainLimit}</span
            >
        </span>
        <span class="game-information-item depot-information">
            <span class="information-label">{terms.depot}</span>
            {#each currentCertificates as certificate (certificate.definitionIds[0])}
                {@render depotCertificate(certificate)}
            {:else}<span>Empty</span>{/each}
        </span>
        {#if openMarketCertificates.length}
            <span class="game-information-item depot-information">
                <span class="information-label">Market</span>
                {#each openMarketCertificates as certificate (certificate.definitionIds[0])}
                    {@render depotCertificate(certificate)}
                {/each}
            </span>
        {/if}
        {#if session.loans.interestPerLoan}
            <span class="game-information-item">
                <span class="information-label">Interest</span>
                <span
                    >{money(session.loans.interestPerLoan.current)}
                    <span class="next-interest"
                        >next {money(session.loans.interestPerLoan.next)}</span
                    ></span
                >
            </span>
        {/if}
        {#each session.presentation.gameFacts?.(session.gameState) ?? [] as fact (fact.label)}
            <span class="game-information-item">
                <span class="information-label">{fact.label}</span>
                <span class="information-value"><PlaceText text={fact.value} /></span>
            </span>
        {/each}
    </button>
{/snippet}
{#snippet phaseNotice()}
    {@const notice = session.presentation.phaseNotice?.(session.gameState)}
    {#if notice}<PhaseNotice {notice} />{/if}
{/snippet}
{#snippet sidebarInformation()}
    {#if paneLayout.current}{@render gameInformationStrip(
            paneStripStacking
        )}{@render phaseNotice()}{/if}
    {#if gameInformation}{@render gameInformation()}{/if}
{/snippet}
{#snippet chatPanel()}
    <GameChat
        framed={!paneLayout.current}
        timeColor="text-[var(--rail-muted,#887969)]"
        messageTextColor="text-[var(--rail-text,#4b4239)]"
        composerTextColor="text-[var(--rail-text,#4b4239)]"
        messageHoverColor="hover:bg-[var(--rail-surface-raised,#e7ded3)]"
        inputBgColor="bg-[var(--rail-surface,#faf7f2)]"
        inputBorderColor="border-[var(--rail-border,#b8a995)]"
        borderColor="border-[var(--rail-border,#b8a995)]"
    />
{/snippet}

<GameToaster />
{#snippet layoutSettings()}
    <RoundTabSettings {session} hasBoard={boardAvailable} leavesTabs={layouts.leavesTabs} />
    <LayoutSettings {layouts} tabs={paneTabs} />
{/snippet}
<div
    class="railway-table"
    class:published-artwork={publishedArtwork}
    use:framePlacement={activePlacementFocusKey}
    use:frameRoutes={{
        runningCompanyId,
        preview: routePreview,
        titleRoutes: session.titleMapRoutes
    }}
    use:frameStartCompany={shownCardStart &&
    shownCardStart.place !== 'action-area' &&
    !shownCardStart.boardInView
        ? undefined
        : session.stock.selectedStartCompany}
    use:frameHistory={settledHistoricalFocus}
    use:projectRuns={session.projectedRun.request}
    use:resolveReplayRuns={session.replay.runRequest}
    use:framePresentation={publishedArtwork}
    style={tableVariables}
    style:color-scheme={tableColors.scheme}
    data-theme={tableColors.scheme}
    aria-label="Game table"
    aria-busy={!session.preferences.ready}
>
    {#if session.preferences.ready && layoutPreference.ready}
        <DefaultTableLayout
            topPadding={0}
            horizontalPadding={paneLayout.current || (phoneLayout.current && tabbedSidebarShown)
                ? 0
                : 8}
            showSidebar={tabbedSidebarShown}
            showEndSidebar={tabbedEndShown}
            phoneColumns={{ sidePeekVw: 5, paged: true, sideWidth: '90dvw' }}
        >
            {#snippet mobileControlsContent()}
                {@render historyControls()}
            {/snippet}
            {#snippet sideContent()}
                <div class="max-sm:hidden">{@render historyControls()}</div>
                <div class="sidebar-pane" bind:this={sidebarPane}></div>
            {/snippet}
            {#snippet endContent()}
                <div class="sidebar-pane" bind:this={endPane}></div>
            {/snippet}
            {#snippet gameContent()}
                <div
                    class="game-heading"
                    class:workspace-heading={paneLayout.current}
                    class:player-tinted-header={paneLayout.current && !!headerPlayerId}
                    style:--player-color={headerPlayerId
                        ? session.playerColorValue(headerPlayerId)
                        : undefined}
                >
                    {#if paneLayout.current}<div class="workspace-history-controls">
                            {@render historyControls(false)}
                        </div>{:else if !tabbedSidebarShown}<div class="max-sm:hidden">
                            {@render historyControls()}
                        </div>{/if}
                    <div class="table-heading">
                        <TableHeader
                            {session}
                            bordered={!paneLayout.current}
                            centered={paneLayout.current}
                            attention={stackedTurnAttention}
                            layoutSettings={paneLayout.current ? layoutSettings : undefined}
                            describeAction={historyDescription}
                        />
                    </div>
                </div>
                {#snippet operatingOrderContent(companies: readonly Company[])}
                    <div class="operating-order-footer">
                        <div class="order-display">
                            <button
                                class="order-overview-toggle"
                                aria-label="Operating order chips"
                                aria-expanded={orderChipsShown}
                                onclick={toggleOrderChips}
                            >
                                <CompanyOrderOverview
                                    {companies}
                                    appearances={session.mapView.stations}
                                    firstVisible={orderWindowShown ? orderFirstVisible : -1}
                                    lastVisible={orderWindowShown ? orderLastVisible : -1}
                                    completedCompanyIds={operatedCompanyIds}
                                    currentCompanyId={operatingCompanyId}
                                />
                            </button>
                        </div>
                        {#if orderChipsShown}<CompanyOrder
                                overview={false}
                                bind:overflowing={orderOverflowing}
                                bind:firstVisible={orderFirstVisible}
                                bind:lastVisible={orderLastVisible}
                                {companies}
                                {...companyOrderProps}
                            >
                                {#snippet companyDetails(company)}{@render orderCompanyDetails(
                                        company
                                    )}{/snippet}
                            </CompanyOrder>{/if}
                    </div>
                {/snippet}
                {#snippet actionContent()}
                    <div class="action-body" class:attention-frame={stackedTurnAttention}>
                        <div class="action-information">
                            {@render gameInformationStrip(actionStripStacking)}
                            {@render phaseNotice()}
                        </div>
                        <TableNotices notices={session.notices} />
                        <OperatingSteps
                            {session}
                            {privatePurchaseLabel}
                            readOnly={readOnlyPosition}
                        />
                        {#if !session.isViewingHistory}
                            <StockActionStrip
                                {session}
                                additionalActions={[
                                    ...session.familyStockPanels.menuOptions,
                                    ...additionalStockActions
                                ]}
                                readOnly={readOnlyPosition}
                            />
                            <PrivatePowerControls {session} />
                        {/if}
                        <section class="action-panel" aria-label="Current action">
                            {#if readOnlyPosition && !auctionShownToAll}
                                {@render offTurnPanel?.()}
                                <PositionPanel
                                    {session}
                                    {trainColors}
                                    describeAction={historyDescription}
                                />
                            {:else}
                                {#if auctionTurnPlayerId}<TurnHeading
                                        {session}
                                        playerIds={[auctionTurnPlayerId]}
                                    />{/if}
                                {#if !readOnlyPosition && session.myPlayer}<TurnRecap
                                        {session}
                                        playerId={session.myPlayer.id}
                                        describeAction={historyDescription}
                                    />{/if}
                                {#if shownCardStart?.place === 'action-area'}<section
                                        class="card-start"
                                        aria-label={`Start ${session.companyName(shownCardStart.companyId)}`}
                                    >
                                        <CompanyStartContent
                                            {session}
                                            companyId={shownCardStart.companyId}
                                        />
                                    </section>
                                {:else}{@render actions(focusLocation, focusRoute)}{/if}
                            {/if}
                            {#if !session.isViewingHistory}<InstructionBar
                                    {session}
                                    {titleInstructions}
                                />{/if}
                        </section>
                    </div>
                    {#if !paneLayout.current && operating && !gameState.result && companyOrder.length}{@render operatingOrderContent(
                            companyOrder
                        )}{/if}
                {/snippet}
                {#snippet children(id: string, active: boolean, strip: boolean)}
                    {#if id === 'Game info' && strip}<div class="game-info-strip">
                            {@render gameInformationStrip(paneStripStacking)}
                            {@render phaseNotice()}
                        </div>
                    {:else if id === 'Game info'}<div class="workspace-view game-info-pane">
                            {@render sidebarInformation()}
                        </div>
                    {:else if id === 'Player Aid'}<div class="workspace-view">
                            <PhaseChartContent
                                {money}
                                {depotState}
                                chart={phaseChart}
                                currentPhaseId={gameState.phaseId}
                                {trainColors}
                                {phaseColors}
                                tileColors={tileAppearance.colors}
                                tileColorNames={tileAppearance.colorNames}
                            />
                        </div>
                    {:else if id === 'Depot'}<div class="workspace-view">
                            <PhaseChartContent
                                {money}
                                {depotState}
                                depotOnly
                                chart={phaseChart}
                                currentPhaseId={session.gameState.phaseId}
                                {trainColors}
                                {phaseColors}
                                tileColors={tileAppearance.colors}
                                tileColorNames={tileAppearance.colorNames}
                            />
                        </div>
                    {:else if id === 'Bank'}<div class="workspace-view bank-view">
                            {@render bankCard()}
                        </div>
                    {:else if id === 'Stats'}<div class="workspace-view">
                            {#if active}<WealthChart
                                    {money}
                                    points={session.playerWealthHistory()}
                                    players={wealthPlayers}
                                />{/if}
                        </div>
                    {:else if id === 'Entities'}<div class="workspace-view">
                            <EntityColumns
                                columns={entities}
                                settings={tabSettings.Entities}
                                activePlayerIds={gameState.activePlayerIds}
                                playerColor={(playerId) => session.playerColorValue(playerId)}
                                flipDuration={cardFlipDuration}
                            >
                                {#snippet holders(column)}{@render playerCards(
                                        tabSettings.Players.cards,
                                        column
                                    )}{/snippet}
                                {#snippet company(controlled)}{@render companyCard(controlled, {
                                        layout: 'wide-fill',
                                        onFocusConnection: focusConnection
                                    })}{/snippet}
                                {#snippet bank()}{@render bankCard()}{/snippet}
                            </EntityColumns>
                        </div>
                    {:else if id === 'Players' && strip}<div
                            class="players-strip"
                            {@attach chainSidewaysScroll}
                        >
                            {@render playerCards(tabSettings.Players.cards)}
                        </div>
                    {:else if id === 'Players'}<div class="workspace-view players-pane">
                            {@render playerCards(tabSettings.Players.cards)}
                        </div>
                    {:else if id === 'History'}<div
                            class="workspace-view self-scrolling"
                            bind:clientWidth={historyWidth}
                            bind:clientHeight={historyHeight}
                        >
                            {#if historyInLines}<HistoryLines
                                    setup={historySetup}
                                    newestFirst={historyNewestFirst}
                                    onPreviewMap={previewHistoryMap}
                                    {session}
                                    {history}
                                />{:else}{@render historyPanel()}{/if}
                        </div>
                    {:else if id === 'Log'}<div
                            class="workspace-view self-scrolling"
                            {@attach () => trackChatShown(id, active)}
                        >
                            {#if active}<GameLog
                                    setup={historySetup}
                                    {session}
                                    {history}
                                    onPreviewMap={previewHistoryMap}
                                />{/if}
                        </div>
                    {:else if id === 'Chat'}<div
                            class="workspace-view"
                            {@attach () => trackChatShown(id, active)}
                        >
                            {#if active}{@render chatPanel()}{/if}
                        </div>
                    {:else if id === 'Operating Order' && strip}<div class="order-strip">
                            <CompanyOrder
                                overlay
                                companies={currentOrUpcomingOrder}
                                {...companyOrderProps}
                            >
                                {#snippet companyDetails(company)}{@render orderCompanyDetails(
                                        company
                                    )}{/snippet}
                            </CompanyOrder>
                        </div>
                    {:else if id === 'Operating Order'}<div class="workspace-view">
                            {#if currentOrUpcomingOrder.length}{@render operatingOrderContent(
                                    currentOrUpcomingOrder
                                )}{:else}<p class="widget-empty">No operating companies</p>{/if}
                        </div>
                    {:else if id === 'Privates'}<div class="workspace-view">
                            <PrivateCards
                                {session}
                                wrap={tabSettings.Privates.rows === 'wrap'}
                                wide={tabSettings.Privates.cards === 'wide'}
                            />
                        </div>
                    {:else if id === 'Actions'}<div class="workspace-view actions-area">
                            {@render actionContent()}
                        </div>{:else if id === 'Map'}<div
                            bind:this={mapView}
                            class="workspace-view map-area"
                            class:board-area={boardMode}
                        >
                            {#if boardMode}<div class="board-focus-strip">
                                    <BoardFocus options={boardFocusOptions} />
                                    <BoardAutoZoom
                                        small
                                        enabled={boardAutoZoom}
                                        onToggle={toggleBoardAutoZoom}
                                    />
                                </div>{/if}
                            <ScalingWrapper
                                bind:this={mapWrapper}
                                renderAtViewScale
                                maxScale={2}
                                overpan={mapOverpan}
                                gestureOverpanReach={MapGestureOverpanReach}
                                onManualViewChange={() => {
                                    restoreRouteView = undefined
                                    boardFocus = undefined
                                }}
                                justify="center"
                                controls="bottom-left"
                                expandable={true}
                            >
                                {#if boardMode}<div class="board-view">
                                        {@render mapScene(true, boardExtents)}
                                        {@render boardInsets()}
                                    </div>
                                {:else}{@render mapScene(true)}{/if}
                                {#snippet overlay(viewport)}
                                    {#if active && session.track.canBuild && session.track.selection.locationId}
                                        <TrackTilePicker
                                            {session}
                                            {viewport}
                                            appearance={tileAppearance}
                                        />
                                    {/if}
                                    {#if active && session.tilePlan.locationId}
                                        {@render tilePlanPicker(viewport)}
                                    {/if}
                                    {#if active && locationChoice?.followUp}
                                        {@render followUpPicker(locationChoice.followUp, viewport)}
                                    {/if}
                                {/snippet}
                            </ScalingWrapper>
                        </div>{:else if id === 'Board'}<div class="workspace-view map-area">
                            <ScalingWrapper
                                bind:this={boardWrapper}
                                renderAtViewScale
                                insetTop={44}
                                overpan={mapOverpan}
                                gestureOverpanReach={MapGestureOverpanReach}
                                justify="center"
                                controls="bottom-left"
                                expandable={true}
                                allowFullscreenShortcut={() => !mapWrapper?.isVisible()}
                                onManualViewChange={() => {
                                    restoreRouteView = undefined
                                    boardFocus = undefined
                                }}
                            >
                                <div class="board-view">
                                    {@render mapScene(true, boardExtents)}
                                    {@render boardInsets()}
                                </div>
                                {#snippet overlay(viewport)}
                                    <div class="board-focus-overlay">
                                        <BoardFocus options={boardFocusOptions} />
                                    </div>
                                    <div class="board-auto-zoom-overlay">
                                        <BoardAutoZoom
                                            enabled={boardAutoZoom}
                                            onToggle={toggleBoardAutoZoom}
                                        />
                                    </div>
                                    {#if active && session.track.canBuild && session.track.selection.locationId}
                                        <TrackTilePicker
                                            {session}
                                            {viewport}
                                            appearance={tileAppearance}
                                        />
                                    {/if}
                                    {#if active && session.tilePlan.locationId}
                                        {@render tilePlanPicker(viewport)}
                                    {/if}
                                    {#if active && locationChoice?.followUp}
                                        {@render followUpPicker(locationChoice.followUp, viewport)}
                                    {/if}
                                {/snippet}
                            </ScalingWrapper>
                        </div>{:else if id === 'Market'}<div class="workspace-view market-area">
                            <div class="market-scene">
                                <ScalingWrapper
                                    justify="center"
                                    controls="bottom-left"
                                    expandable={true}
                                    allowFullscreenShortcut={() => !mapWrapper?.isVisible()}
                                >
                                    <div class="market-with-loans">
                                        <StockMarketScene
                                            cell={session.presentation.marketCell}
                                            wraps={session.presentation.marketWraps}
                                            sections={session.presentation.marketSections}
                                            animation={session.marketAnimation}
                                            appearances={session.mapView.stations}
                                            renderScale={2}
                                            chart={session.stockMarketChart}
                                            market={session.gameState.stockMarket}
                                            companyName={(companyId) =>
                                                session.companyName(companyId)}
                                            zones={session.presentation.marketZones}
                                            ledge={session.presentation.marketLedge}
                                            markers={session.marketMarkers}
                                            waiting={session.waitingCompanies}
                                        />
                                        {#if session.loans.rateTable}<LoanRateTable
                                                {money}
                                                view={session.loans.rateTable}
                                                renderScale={2}
                                            />{/if}
                                    </div>
                                </ScalingWrapper>
                            </div>
                            {#if !session.presentation.hideMarketLegend && (session.presentation.marketZones?.length || session.presentation.marketLedge)}<MarketLegend
                                    zones={session.presentation.marketZones ?? []}
                                    ledge={session.presentation.marketLedge}
                                />{/if}
                        </div>{:else if id === 'Spreadsheet'}<div class="workspace-view data-area">
                            <OwnershipSpreadsheet
                                pricePresentation={companyPricePresentation}
                                fillWidth={paneLayout.current}
                                {includedPortfolioCompanyIds}
                                companyOrder={displayedCompanyOrder}
                                onPreviewMap={previewHistoryMap}
                                {trainColors}
                                {session}
                                {numberedShareNames}
                                {includedCompanyIds}
                                {marketPoolId}
                                {ipoPoolId}
                                {exchangePoolId}
                                {portfolioCompanyIds}
                                companyRowsView={tabSettings.Spreadsheet.rows === 'company'}
                                unstarted={{
                                    companies: companiesToStart,
                                    shown: tabSettings.Spreadsheet.unstarted === 'shown',
                                    toggle: () =>
                                        setTabSetting(
                                            'Spreadsheet',
                                            'unstarted',
                                            tabSettings.Spreadsheet.unstarted === 'shown'
                                                ? 'hidden'
                                                : 'shown'
                                        )
                                }}
                                startingCompanyId={shownCardStart?.place === 'popover'
                                    ? shownCardStart.companyId
                                    : undefined}
                                onToggleStart={toggleCardStart}
                            />
                        </div>{:else if id === 'Companies'}<div class="workspace-view">
                            <CompanyCardLayout
                                wrap={companyCardsWrap}
                                wide={companyCardsWide}
                                unstartedSwitch={companiesToStart.length
                                    ? {
                                          enabled: companyCardsUnstarted,
                                          toggle: toggleCompanyCardsUnstarted
                                      }
                                    : undefined}
                            >
                                {#each shownCompanyCards as { company, started } (company.id)}
                                    <div
                                        class="card-slot"
                                        animate:flip={{ duration: cardFlipDuration }}
                                    >
                                        {#if started}{@render companyCard(company, {
                                                layout: companyCardsWide ? 'wide-fill' : 'vertical',
                                                onFocusConnection: focusConnection
                                            })}{:else if unstartedPresentation}<UnstartedCompanyCard
                                                {session}
                                                {company}
                                                home={unstartedPresentation.home(
                                                    gameState,
                                                    company.id
                                                )}
                                                wide={companyCardsWide}
                                                starting={shownCardStart?.place === 'card' &&
                                                    shownCardStart.companyId === company.id}
                                                onToggleStart={() => toggleCardStart(company.id)}
                                                {withinMap}
                                                onCloseStart={closeCardStart}
                                            />{/if}
                                    </div>
                                {:else}<p class="widget-empty">No companies have started.</p>{/each}
                            </CompanyCardLayout>
                        </div>{:else if id === 'Tiles'}<div class="workspace-view">
                            <TileManifest
                                tiles={session.map.manifestTiles}
                                inventory={session.map.tileCounts}
                                upgrades={session.tileUpgrades}
                                layouts={session.mapView.layouts}
                                orientation={session.mapView.map.definition.orientation}
                                appearance={tileAppearance}
                                onpoint={(definitionId) => session.tileSites.point(definitionId)}
                            />
                        </div>{/if}
                {/snippet}
                {#if paneLayout.current}
                    <div
                        class="pane-workspace"
                        {@attach preferBoard}
                        use:followRound={`${currentRoundKind} ${roundChoice} ${layouts.drawing}`}
                    >
                        {#key `${layoutStorageKey()} ${layouts.drawing}`}<TabWorkspace
                                tabs={paneTabs}
                                savedLayout={savedTableLayout}
                                onLayoutChange={(value) => layouts.move(saveTableWorkspace(value))}
                                tabTitle={sidebarTabIcon}
                                tabOptions={(id) =>
                                    tabOptions(id, tabSettings, setTabSetting, !paneLayout.current)}
                                attention={turnAttention
                                    ? { tab: 'Actions', label: 'Your turn' }
                                    : undefined}
                                bind:selected={selectedView}
                                label="Table views"
                                historyTabs={['History', 'Log']}
                                initialLayout={initialTableLayout(paneTabs)}
                                {children}
                            />{/key}
                    </div>
                {:else}
                    <div class="stacked-body" {@attach watchStackedBodyEnd}>
                        <div class="original-actions">{@render actionContent()}</div>
                        <div
                            class="stacked-workspace"
                            class:views-held={phoneLayout.current && stackedBodyShortOfEnd}
                            {@attach preferFirstTabbedView}
                        >
                            <TabWorkspace
                                tabs={tabbedLayout.tabs}
                                fixedPane={{
                                    target: sidebarPane,
                                    tabs: tabbedLayout.sidebarAccepts,
                                    label: 'Sidebar',
                                    deletable: true
                                }}
                                bind:fixedPaneDeleted={sidebarDeleted}
                                endPane={{
                                    target: endPane,
                                    tabs: tabbedLayout.endAccepts,
                                    label: 'Right',
                                    deletable: true
                                }}
                                bind:endPaneShown
                                foldEndPane={!phoneLayout.current}
                                initialLayout={tabbedLayout.initial}
                                tabTitle={sidebarTabIcon}
                                tabOptions={(id) =>
                                    tabOptions(id, tabSettings, setTabSetting, !paneLayout.current)}
                                savedLayout={session.preferences.values.tabbedLayout}
                                onLayoutChange={(value) =>
                                    session.preferences.set({ tabbedLayout: value }, 'family')}
                                bind:selected={selectedView}
                                label="Table views"
                                historyTabs={['History', 'Log']}
                                splittable={false}
                                {children}
                            />
                        </div>
                    </div>
                {/if}
            {/snippet}
        </DefaultTableLayout>

        {#if showPhaseChart}<PhaseChart
                depotName={terms.depot}
                {money}
                {depotState}
                chart={phaseChart}
                currentPhaseId={session.gameState.phaseId}
                {trainColors}
                {phaseColors}
                tileColors={tileAppearance.colors}
                tileColorNames={tileAppearance.colorNames}
                onclose={() => (showPhaseChart = false)}
            />{/if}

        {#if shownCompanyCardId}
            <Lightbox
                label={session.companyName(shownCompanyCardId)}
                onclose={() => (shownCompanyCardId = undefined)}
            >
                {@render companyCard(getCompany(gameState, shownCompanyCardId), {
                    readOnly: true
                })}
            </Lightbox>
        {/if}

        {#if shownCardStart?.place === 'popover'}
            {#key shownCardStart.number}
                <CompanyStartPopover
                    {session}
                    companyId={shownCardStart.companyId}
                    opener={shownCardStart.opener}
                    anchor={shownCardStart.anchor}
                    pointerY={shownCardStart.pointerY}
                    {withinMap}
                    onclose={closeCardStart}
                />
            {/key}
        {/if}

        {#if session.historicalMap}
            <HistoricalMapViewer
                {money}
                artwork={boardArtwork}
                preview={session.historicalMap}
                reservationInitials={session.reservationInitials}
                revenueStageColors={session.mapView.revenueStageColors}
                appearance={tileAppearance}
                tileGroups={session.mapView.tileGroups}
                {trainColors}
                trainName={(definitionId) => session.trainDepot.trainDefinition(definitionId).name}
                onclose={() => session.closeHistoricalMap()}
            />
        {/if}
    {/if}
</div>

<style>
    .game-info-strip .game-information {
        justify-content: flex-start;
        column-gap: 24px;
        margin: 0;
        padding: 5px 8px;
        border: 0;
    }
    .order-strip :global(.company-order) {
        position: relative;
        min-height: 0;
        padding: 0;
    }
    .order-strip :global(.company-order ol) {
        justify-content: flex-start;
        min-height: 59px;
        padding: 3px 4px;
    }
    /* The chips scroll within their row, so the dots show the rest of the order above it. */
    .order-strip :global(.order-heading) {
        padding-top: 6px;
    }
    .order-strip :global(.company-order:has(> .order-heading)) {
        gap: 0;
    }
    .order-strip :global(.company-order ol:empty) {
        display: none;
    }
    .order-strip :global(.expanded-panel) {
        position: absolute;
        top: 100%;
        left: var(--expanded-left);
        z-index: 8;
        width: max-content;
        max-width: 100vw;
    }
    .order-strip :global(.expanded-panel.above) {
        top: auto;
        bottom: 100%;
    }
    .order-strip :global(.company-order > .empty) {
        padding: 0 4px;
        line-height: 59px;
    }
    .card-start {
        display: flex;
        flex-direction: column;
        align-items: center;
        padding: 10px 12px;
    }
    .unread-chat {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #f43f5e;
    }
    .pane-workspace {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
    }
    .sidebar-pane {
        position: relative;
        flex: 1;
        min-height: 0;
    }
    .stacked-workspace {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 60dvh;
    }
    .game-heading {
        flex: none;
    }
    .stacked-body {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        overflow: auto;
        overscroll-behavior-y: none;
    }
    .workspace-heading {
        padding-inline: 8px;
        display: flex;
        flex: none;
        align-items: center;
        gap: 8px;
        border-bottom: 1px solid var(--rail-pane-border, var(--rail-border, #b8a995));
    }
    .workspace-history-controls {
        width: 320px;
        flex: none;
    }
    .table-heading {
        flex: 1;
        min-width: 0;
    }
    .game-info-pane {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding-top: 8px;
        box-sizing: border-box;
    }
    .game-info-pane .game-information {
        padding-inline: 8px;
    }
    .original-actions {
        --stock-buy-wrap: nowrap;
        --stock-buy-overflow: auto;
        flex: none;
    }
    .attention-frame {
        position: relative;
    }
    .attention-frame::after {
        content: '';
        position: absolute;
        inset: 0;
        border: 2px solid var(--rail-focus, #b8cddd);
        border-top: 0;
        pointer-events: none;
        z-index: 10;
    }
    .workspace-view {
        height: 100%;
        min-height: 0;
        min-width: 0;
        overflow: auto;
    }
    /* Until the stacked body has scrolled the whole pane into view, swipes on a view scroll the body. */
    .stacked-workspace.views-held .workspace-view {
        overflow-y: hidden;
    }
    /* iOS Safari rubber-bands an overflow: auto box sideways even when nothing overflows. */
    .self-scrolling {
        overflow: hidden;
    }
    .bank-view {
        padding: 10px;
        box-sizing: border-box;
    }
    .players-pane {
        container: player-pane / size;
        padding: 6px 6px 0;
        box-sizing: border-box;
    }
    /* The cards in one row, as tall as the tallest. */
    .players-strip {
        display: flex;
        align-items: flex-start;
        gap: 6px;
        padding: 6px 0;
        overflow-x: auto;
        scrollbar-width: thin;
    }
    .players-strip > :global(.players) {
        flex: none;
        grid-auto-flow: column;
        grid-auto-columns: 310px;
        align-items: start;
        padding: 0;
    }
    .players-strip > :global(.players.two-column-cards) {
        grid-auto-columns: 260px;
    }
    .actions-area {
        container: action-pane / size;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }
    .actions-area .action-body {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        overflow: auto;
    }
    .action-information .game-information {
        justify-content: center;
        column-gap: 24px;
        margin-top: 0;
        padding: 4px 12px;
    }
    .original-actions .action-information .game-information {
        padding-top: 8px;
    }
    /* In the Actions pane the panel grows with its content and the body scrolls it, under the
       instruction bar pinned to the pane's foot; stacked on a phone, the panel grows to fit. */
    .actions-area .action-panel {
        display: flex;
        flex-direction: column;
        flex: 1 0 auto;
        overflow: visible;
    }
    .actions-area :global(.instruction-slot) {
        position: sticky;
        bottom: 0;
        z-index: 1;
        background: var(--rail-surface, #faf7f1);
    }
    .card-slot {
        min-width: 0;
        max-width: 100%;
    }
    .widget-empty {
        padding: 16px;
        color: var(--rail-muted, #887969);
    }
    .order-display {
        display: flex;
        justify-content: center;
        padding-top: 6px;
    }
    .order-overview-toggle {
        padding: 0;
        border: 0;
        border-radius: 6px;
        background: transparent;
        cursor: pointer;
    }
    .order-overview-toggle:focus-visible {
        outline: 2px solid var(--rail-focus, #796047);
        outline-offset: 1px;
    }
    .railway-table {
        --workspace-text: var(--rail-text, #443c34);
        --workspace-muted: var(--rail-muted, #887969);
        --workspace-inactive: var(--rail-tab-inactive, var(--rail-inactive, #938371));
        --workspace-border: var(--rail-pane-border, var(--rail-border, #d2c5b7));
        --workspace-focus: var(--rail-focus, #7c634b);
        --workspace-hover: var(--rail-hover, #69554016);
        --workspace-surface: var(--rail-surface, #faf7f2);
        --workspace-danger: var(--rail-negative, #b33a32);
        --workspace-attention: var(--rail-focus, #b8cddd);
        --workspace-attention-ink: var(--rail-surface-inset, #1b232d);
    }
    .railway-table {
        --rail-phase-tint: 100%;
        --rail-phase-filter: none;
        --rail-phase-opacity: 1;
    }
    /* The history round index floats over the page, so it takes the page's dark background. */
    .railway-table.published-artwork :global(.round-index) {
        background: var(--rail-table-background);
    }
    .game-information {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex: none;
        gap: 3px;
        flex-wrap: wrap;
        width: 100%;
        box-sizing: border-box;
        margin-top: -8px;
        padding: 6px;
        border: 0;
        border-bottom: 1px solid var(--rail-border, #b8a995);
        background: transparent;
        color: var(--rail-text, #514536);
        font: inherit;
        font-size: 12px;
        line-height: 20px;
        text-align: inherit;
        cursor: pointer;
    }
    .game-information:hover {
        background: var(--rail-hover, #ffffff66);
    }
    .game-information:focus-visible {
        outline: 2px solid var(--rail-focus, #9e7752);
        outline-offset: -2px;
    }
    @media (width < 40rem) {
        .game-information {
            margin-top: 0;
        }
    }
    .game-information-item {
        display: flex;
        align-items: center;
        gap: 5px;
        white-space: nowrap;
    }
    .next-interest {
        color: var(--rail-muted, #887969);
    }
    .depot-type {
        display: inline-flex;
        align-items: center;
        gap: 3px;
    }
    .depot-face-separator {
        color: var(--rail-muted, #887969);
    }
    .depot-information {
        flex-wrap: wrap;
        justify-content: flex-end;
    }
    .depot-count {
        font-size: 12px;
        font-weight: 700;
        line-height: 16px;
        font-variant-numeric: tabular-nums;
    }
    .train-limit-label {
        display: inline-flex;
        column-gap: 0.3em;
        line-height: 10px;
    }
    .train-limit-label.stacked {
        flex-direction: column;
        align-items: center;
    }
    .train-limit-value,
    .information-value {
        font-size: 16px;
        font-weight: 700;
        line-height: 20px;
    }
    .information-label {
        color: var(--rail-muted, #887969);
        font-size: 10px;
        font-weight: 600;
        letter-spacing: 0.07em;
        text-transform: uppercase;
        line-height: 1;
        /* A faint dotted rule, like the Companies headers' underline, hints the strip opens the phase
           chart. A border rather than a text underline runs unbroken across Train limit's flex gap. */
        padding-bottom: 1px;
        border-bottom: 1px dotted color-mix(in srgb, currentColor 40%, transparent);
    }
    @media (hover: hover) {
        .game-information:hover .information-label {
            border-bottom-color: currentColor;
        }
    }

    .railway-table {
        background: var(--rail-table-background, #ede2dc);
        color: var(--rail-text, #443c34);
        font-family: ui-sans-serif, system-ui, sans-serif;
    }
    .railway-table :global(.railway-tab-label) {
        font-size: 11px;
        font-weight: 600;
        line-height: 1.5;
        letter-spacing: 0.07em;
        text-transform: uppercase;
    }
    .action-panel {
        flex-shrink: 0;
        min-height: 0;
        overflow: auto;
        padding: 10px 16px;
        background: var(--rail-surface, #faf7f1);
        border-bottom: 1px solid var(--rail-border, #b8a995);
        font-size: 13px;
    }
    .action-panel:has(:global(.centered-panel)) {
        display: flex;
        flex-direction: column;
        overflow: visible;
    }
    .action-panel :global(section) {
        padding: 0;
        margin: 0;
        border: 0;
        border-radius: 0;
        background: transparent;
    }
    .action-panel :global(.centered-panel) {
        margin-block: auto;
    }
    @container action-pane (min-width: 500px) {
        .action-panel:has(:global(.sales-sidebar)) {
            display: flex;
            flex-direction: column;
            padding: 0;
        }
        .action-panel :global(section.stock-trading:has(.sales-sidebar)) {
            flex: 1;
            margin-block: 0;
            padding-bottom: 0;
        }
    }
    .action-panel :global(h2) {
        font-size: 14px;
    }
    .action-panel :global(button) {
        font-size: 12px;
        font-weight: 400;
    }
    .action-panel :global(button.action-button) {
        background: var(--rail-solid, #443e35);
        border-color: var(--rail-focus, #443e35);
        color: var(--rail-solid-text, #fff);
    }
    .action-panel :global(button.action-button:hover:not(:disabled)) {
        background: var(--rail-solid, #302c26);
        border-color: var(--rail-focus, #302c26);
    }
    .action-panel :global(header button.inline-action) {
        font: inherit;
        border: 0;
        padding: 3px 8px;
        border-radius: 4px;
    }
    .action-panel :global(button strong) {
        font-weight: 400;
    }
    .map-area {
        position: relative;
    }
    .map-area.board-area {
        display: flex;
        flex-direction: column;
    }
    .board-area > :global(:last-child) {
        flex: 1;
        min-height: 0;
    }
    .board-focus-strip {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto minmax(max-content, 1fr);
        flex: none;
        align-items: center;
        border-bottom: 1px solid var(--rail-border, #b8a995);
    }
    .board-focus-strip > :global(:first-child) {
        grid-column: 2;
    }
    .board-focus-strip > :global(:first-child button) {
        padding: 2px 12px;
        font-size: 11px;
    }
    .board-focus-strip > :global(.view-switch) {
        justify-self: end;
    }
    .board-focus-overlay,
    .board-auto-zoom-overlay {
        position: absolute;
        top: 8px;
        z-index: 2;
        border-radius: 999px;
        box-shadow: 0 1px 4px rgb(0 0 0 / 0.35);
    }
    .board-focus-overlay {
        left: 8px;
    }
    .board-auto-zoom-overlay {
        right: 8px;
    }
    .board-view {
        position: relative;
        width: max-content;
    }
    .board-view > :global(svg) {
        display: block;
    }
    .board-market {
        position: relative;
    }
    .market-with-loans {
        width: max-content;
    }
    .market-corner,
    .board-depot,
    .board-panel {
        pointer-events: auto;
    }
    .market-corner {
        position: absolute;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .map-area {
        overflow: hidden;
    }
    .market-area {
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }
    .market-scene {
        position: relative;
        flex: 1;
        min-height: 0;
    }
    .data-area {
        padding-bottom: 8px;
    }
</style>
