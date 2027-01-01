import type { EighteenXXRuntimeSchema, TitleStateSchema } from '@tabletop/18xx'
import { constructionOperatingSteps, operatingStepIndex } from '../table/operatingStep.js'
import {
    privateIncome,
    cashOwnedBy,
    EighteenXXPreferenceDefinition,
    NoCertificateLimit,
    getCompany,
    isPrivateExchangeAction,
    isPrivateTileLay,
    liftedPrivateBlocks,
    priorityOrder,
    shareSaleValue,
    sharesOwned,
    stockCertificateCount,
    presidentCertificate,
    titleComponents,
    TileUpgrades,
    trainsOwnedBy,
    type AuctionLot,
    type EighteenXXPreferences,
    type EighteenXXDisplayPreferences,
    type EighteenXXState,
    type HexReservation,
    type EighteenXXTitleRules,
    type HydratedEighteenXXState,
    type Owner,
    type PendingPurchaseOffer,
    type Portfolio,
    type TileFace,
    type Train,
    type TileRotation,
    oneTrainPerCertificate,
    trainCertificateName
} from '@tabletop/18xx'
import type { Color, GameAction } from '@tabletop/common'
import { assert, assertExists, GameStorage } from '@tabletop/common'
import type { QueuedRouteWorker } from '../routes/routeSolveQueue.js'
import { InstructedRunSolver } from './instructedRunSolver.js'
import { turnRestart, type TurnRestart } from './turnRestart.js'
import { RunInstructionModule } from './runInstructionModule.svelte.js'
import type { PresentedTransition, TitlePreferences } from '@tabletop/frontend-components'
import {
    GameSession,
    type GameSessionView,
    type ReplayStepResolution,
    type UndoneAction
} from '@tabletop/frontend-components'
import { ReplayModule, type ReplayRuns } from './replayModule.svelte.js'
import {
    HistoricalMaps,
    type HistoricalMapState,
    type HistoricalMap
} from '../maps/historicalMap.js'
import {
    withPlayedMarkerArt,
    type MapViewDefinition,
    type StationAppearance,
    type TokenTiles
} from '../maps/stationPresentation.js'
import { createTileDrawing, type TileLayout } from '../tiles/tileDrawing.js'
import type { BankPurchase, BankRight } from '../bank/bankPurchases.js'
import { bankShares, type BankShareLot } from '../bank/bankShares.js'
import { ownerPortfolio } from '../finance/ownerPortfolio.js'
import { inDepotOrder } from '../trains/trainOrder.js'
import {
    draftedCertificates,
    draftedCost,
    withDraftedCompanies,
    type DraftedCompany
} from '../finance/draftedCompanies.js'
import { placedTileLayout } from '../tiles/standardTileLayouts.js'
import { terrainIconAppearance } from '../maps/terrainIcons.js'
import { createMarketAnimationSource } from '../stock/marketAnimationSource.js'
import { companySharePrice } from '../table/companyPresentation.js'
import {
    awaitedDecision,
    purchaseOfferText,
    type AwaitedDecision,
    type AwaitedDecisionNames
} from '../table/awaitedDecision.js'
import {
    shouldContinueHistoryStep,
    shownMoveIsOver,
    stopsHistoryBefore
} from '../table/historyNavigation.js'
import { operatingRoundInProgress, operatingSetUnderway } from '../table/roundHeading.js'
import type { HistoryWording } from '../table/historyDescription.js'
import { roundIncomeHistory } from '../table/roundIncomeHistory.js'
import { wealthHistory } from '../table/wealthHistory.js'
import type { RoundProgressTitle } from '../table/roundProgress.js'
import { shareCard, tradedCertificateIds, type ShareCard } from '../table/shareCards.js'
import { tableTerms, type ResolvedTableTerms } from '../presentation/tableTerms.js'
import { phaseLabel, phaseName } from '../phases/phaseChart.js'
import { tileDrawingStyle, type TileAppearance } from '../tiles/tileAppearance.js'
import { tilePresetColors } from '../table/displayChoices.js'
import { stableJson } from './stableJson.svelte.js'
import { tablePresentation, type TablePresentation } from '../colors/tablePalette.js'
import { withInitialTokens } from '../maps/initialTokens.js'
import { contrastingTextColor } from '../colors/contrastingTextColor.js'
import type { PhaseChangePalette } from '../table/historyPhaseChange.js'
import { tileSymbolAppearance } from '../tiles/tileSymbols.js'
import { BidBoxModule } from './bidBoxModule.svelte.js'
import { CashCrisisModule } from './cashCrisisModule.svelte.js'
import { CompanyAuctionModule } from './companyAuctionModule.svelte.js'
import { CompanyDecisionsModule } from './companyDecisionsModule.svelte.js'
import { DescendingSaleModule } from './descendingSaleModule.svelte.js'
import { DiscardModule } from './discardModule.svelte.js'
import { EarningsModule } from './earningsModule.svelte.js'
import { LoanModule } from './loanModule.svelte.js'
import { AccessRightsModule } from './accessRightsModule.svelte.js'
import { StationReturnModule } from './stationReturnModule.svelte.js'
import { TitleStockPanels, type TitleStockPanel } from './titleStockPanels.svelte.js'
import { MapModule, MapStyleAppearances } from './mapModule.svelte.js'
import { descriptionIntro } from '../privates/descriptionText.js'
import type { ModuleSession } from './moduleSession.js'
import { OfferAuctionModule } from './offerAuctionModule.svelte.js'
import { OperatingTurnModule, type OperatingStepCompletion } from './operatingTurnModule.svelte.js'
import {
    PrivateActionsModule,
    type PrivateTrackPower,
    type TitlePrivatePower
} from './privateActionsModule.svelte.js'
import { PrivatesModule } from './privatesModule.svelte.js'
import { RoutesModule } from './routesModule.svelte.js'
import { ProjectedRunModule } from './projectedRunModule.svelte.js'
import { SelectionAuctionModule } from './selectionAuctionModule.svelte.js'
import { StationsModule } from './stationsModule.svelte.js'
import { StockInstructionModule } from './stockInstructionModule.svelte.js'
import { StockModule } from './stockModule.svelte.js'
import { CompanyCardStarts } from './companyCardStarts.js'
import { locationMarkerName, type MapRoute } from '../maps/mapDrawing.js'
import { privateLocationPowers } from './privateLocationPowers.js'
import { TableNotices } from './tableNotices.svelte.js'
import type { MarketWaiting } from '../stock/marketTokenLayout.js'
import type {
    MarketMarker,
    TitlePrivateAction,
    PrivateTokenPresentation,
    TitleFact,
    TitleOperatingStep,
    TitlePresentation
} from './titlePresentation.js'
import { TrackModule, type TitleTrackLay } from './trackModule.svelte.js'
import { TilePlanModule } from './tilePlanModule.svelte.js'
import { TileSitesModule } from './tileSitesModule.svelte.js'
import { TrainBuyingModule } from './trainBuyingModule.svelte.js'
import { TrainFundingModule } from './trainFundingModule.svelte.js'
import { CorporateFinanceModule } from './corporateFinanceModule.svelte.js'
import { OperatingModeModule, type TitleOperatingMode } from './operatingModeModule.svelte.js'
import { PresidencyClaimModule } from './presidencyClaimModule.svelte.js'
import { WaterfallAuctionModule } from './waterfallAuctionModule.svelte.js'
import { privateSwatchParts, type PrivateSwatchParts } from '../privates/privateSwatchText.js'

export type EighteenXXSessionRules<
    Schema extends TitleStateSchema = EighteenXXRuntimeSchema,
    State extends HydratedEighteenXXState<Schema> & HydratedEighteenXXState =
        HydratedEighteenXXState<Schema> & HydratedEighteenXXState
> = Omit<
    EighteenXXTitleRules<Schema, State>,
    | 'actionObservers'
    | 'createOpening'
    | 'decisionHandlers'
    | 'titleStateHandlers'
    | 'titleActions'
    | 'trainFundingRules'
    | 'canonicalState'
> &
    Partial<Pick<EighteenXXTitleRules<Schema, State>, 'trainFundingRules'>>

export type SessionOptions<
    Schema extends TitleStateSchema,
    State extends HydratedEighteenXXState<Schema> & HydratedEighteenXXState
> = ConstructorParameters<typeof GameSession<EighteenXXState<Schema>, State>>[0]
/** A placement of a title's own in the station step, such as 1832's Key West token. */
export type TitleStationAction = { id: string; label: string; run(): Promise<void> }

const NoMapRoutes: readonly MapRoute[] = []

export class EighteenXXSession<
    Schema extends TitleStateSchema = EighteenXXRuntimeSchema,
    State extends HydratedEighteenXXState<Schema> & HydratedEighteenXXState =
        HydratedEighteenXXState<Schema> & HydratedEighteenXXState
> extends GameSession<EighteenXXState<Schema>, State> {
    privateCompanyTokens: Readonly<Record<string, StationAppearance>> = $derived.by(() =>
        Object.fromEntries(
            Object.entries(this.presentationDefinition.privateTokens ?? {}).map(
                ([privateCompanyId, token]) => [
                    privateCompanyId,
                    this.privateTokenAppearance(privateCompanyId, token)
                ]
            )
        )
    )
    privateCardTokens: Readonly<Record<string, readonly StationAppearance[]>> = $derived.by(() => ({
        ...Object.fromEntries(
            Object.entries(this.privateCompanyTokens).map(([privateCompanyId, token]) => [
                privateCompanyId,
                [token]
            ])
        ),
        ...this.titlePrivateCardTokens
    }))
    /** Cards whose header shows other tokens than the private's own, such as several companies. */
    protected titlePrivateCardTokens: Readonly<Record<string, readonly StationAppearance[]>> =
        $derived({})
    private privateTokenAppearance(
        privateCompanyId: string,
        token: PrivateTokenPresentation
    ): StationAppearance {
        if ('companyId' in token) return this.mapView.stations[token.companyId]
        if ('tileSymbol' in token)
            return tileSymbolAppearance(token.tileSymbol, this.tileAppearance)
        if ('terrain' in token) return terrainIconAppearance(token.terrain)
        if ('imageUrl' in token)
            return { label: privateCompanyId, color: 'transparent', imageUrl: token.imageUrl }
        return {
            label: privateCompanyId,
            color: 'transparent',
            tiles: this.tokenTiles(token.tiles)
        }
    }
    private tokenTiles(
        tiles: readonly { definitionId: string; rotation: TileRotation }[]
    ): TokenTiles {
        const orientation = this.mapView.map.definition.orientation
        return {
            orientation,
            appearance: this.tileAppearance,
            tiles: tiles.map(({ definitionId, rotation }) => {
                const definition = this.mapView.tileSet.definitions.find(
                    (tile) => tile.id === definitionId
                )
                assertExists(definition, `Unknown private token tile ${definitionId}`)
                return {
                    face: definition.face,
                    drawing: createTileDrawing(
                        definition.face,
                        orientation,
                        rotation,
                        placedTileLayout(this.mapView.layouts, definitionId),
                        tileDrawingStyle(this.tileAppearance)
                    )
                }
            })
        }
    }
    private get roundProgressTitle(): RoundProgressTitle {
        return {
            openingRound: this.presentation.openingRound,
            titleRounds: this.presentation.titleRounds
        }
    }
    roundIncomeHistory() {
        return roundIncomeHistory(this.actions, this.roundProgressTitle)
    }
    playerWealthHistory() {
        return wealthHistory(this.actions, this.gameState, {
            ...this.roundProgressTitle,
            startingCash: this.rules.startingCash({
                playerCount: this.gameState.players.length,
                config: this.game.config
            })
        })
    }
    readonly marketAnimation = createMarketAnimationSource(this, (state) => ({
        stockMarket: state.stockMarket,
        waiting: this.presentation.waitingCompanies?.companyIds(state) ?? []
    }))
    readonly preferences: TitlePreferences<typeof EighteenXXPreferences> = this.createPreferences(
        EighteenXXPreferenceDefinition
    )
    private get localHotseat() {
        return !!this.game.hotseat && this.game.storage === GameStorage.Local
    }
    // The developer harness is excluded because it switches seats itself.
    protected get ordinaryHotseatPlay() {
        return this.localHotseat && !this.isDeveloperHarness
    }
    protected readonly moduleSession: ModuleSession<
        HydratedEighteenXXState,
        Omit<EighteenXXSessionRules, 'state'>
    > = ((session: EighteenXXSession<Schema, State>) => ({
        get state() {
            return session.gameState
        },
        get rules() {
            return session.rules
        },
        get validActionTypes() {
            return session.validActionTypes
        },
        get publishing() {
            return session.updatingVisibleState
        },
        get viewingHistory() {
            return session.isViewingHistory
        },
        get selectionsVisible() {
            return (
                session.gameState.result === undefined &&
                !session.updatingVisibleState &&
                !session.isViewingHistory &&
                !session.sharedActionsBlocked
            )
        },
        get interactive() {
            return (
                session.gameState.result === undefined &&
                !session.busy &&
                !session.updatingVisibleState &&
                !session.isViewingHistory &&
                !session.sharedActionsBlocked
            )
        },
        get ordinaryHotseatPlay() {
            return session.ordinaryHotseatPlay
        },
        get viewingAsNonActivePlayer() {
            return session.isViewingAsNonActivePlayer
        },
        get playerId() {
            return session.myPlayer?.id
        },
        get actingPlayerIds() {
            return session.localHotseat
                ? session.gameState.activePlayerIds
                : session.myPlayer
                  ? [session.myPlayer.id]
                  : []
        },
        canActFor: (playerId) => session.localHotseat || session.myPlayer?.id === playerId,
        get recordedActions() {
            return session.actions.slice(0, session.gameState.actionCount)
        },
        settled: () => session.waitForVisibleTransitionSettled(),
        withSupersededAction: (action) => session.withSupersededAction(action),
        createPlayerAction: (schema, data) => session.createPlayerAction(schema, data),
        applyAction: (action) => session.applyAction(action),
        applyPreparedAction: (prepare) => session.applyPreparedAction(prepare)
    }))(this)
    readonly offers = new OfferAuctionModule(this.moduleSession)
    readonly waterfall = new WaterfallAuctionModule(this.moduleSession)
    readonly selectionAuction = new SelectionAuctionModule(this.moduleSession)
    /** The opening sale at falling prices, for titles that sell their privates so. */
    readonly descendingSale = new DescendingSaleModule(this.moduleSession)
    readonly companyAuction = new CompanyAuctionModule(this.moduleSession)
    /** Bids in the boxes of a stock round, for titles with bid boxes. */
    readonly bidBoxes = new BidBoxModule(this.moduleSession)
    get privateAuctionActive(): boolean {
        return (
            this.offers.active ||
            this.waterfall.active ||
            this.selectionAuction.active ||
            this.descendingSale.active
        )
    }
    turnPlayerId(state: State = this.gameState): string | undefined {
        if (state.pendingPar) return state.pendingPar.playerId
        if (!state.activePlayerIds.length) return undefined
        return state.turnManager.currentTurn()?.playerId
    }
    /** Whether a title's own action controls are disabled: sending, publishing or in history. */
    readonly actionsLocked = $derived(
        this.busy || this.updatingVisibleState || this.isViewingHistory
    )
    readonly privates = new PrivatesModule(this.moduleSession)
    readonly notices = new TableNotices(
        () => this.isViewingHistory || this.localHotseat,
        () => this.myPlayer?.id,
        (action) => this.noticeText(action)
    )
    readonly trainFunding: TrainFundingModule = new TrainFundingModule(
        this.moduleSession,
        () => this.trainBuying.buysOutright
    )
    readonly decisions = new CompanyDecisionsModule(this.moduleSession)
    readonly privateActions: PrivateActionsModule = new PrivateActionsModule(
        this.moduleSession,
        this.decisions,
        {
            undo: (): boolean => this.track.stages.undo(),
            clear: () => this.track.stages.clear()
        },
        this.privates,
        () => [...this.titlePrivatePowers, ...this.privateLocationPowers],
        () => this.offeredPrivatePower
    )
    private privateLocationPowers = $derived.by(() =>
        privateLocationPowers(
            this.decisions.privateMarkerOptions,
            this.decisions.privateTokenOptions,
            {
                company: (privateCompanyId) => this.actionCompanyName(privateCompanyId),
                marker: (kind) => locationMarkerName(this.mapView, kind)
            },
            {
                marker: (option) => this.decisions.placePrivateMarker(option),
                token: (option) => this.decisions.placePrivateToken(option)
            }
        )
    )
    readonly track: TrackModule = new TrackModule(
        this.moduleSession,
        () => this.mapView,
        this.privateActions,
        this.decisions,
        () => {
            this.map.clearInspection()
        },
        () => this.trackBuildingActive,
        () => this.titleTrackLay
    )
    readonly trainBuying = new TrainBuyingModule(
        this.moduleSession,
        () => this.decisions.purchaseOptions
    )
    get requiresStationTokenChoice(): boolean {
        return false
    }
    readonly stations = new StationsModule(
        this.moduleSession,
        () => {
            this.map.clearInspection()
        },
        () => this.requiresStationTokenChoice,
        () => this.stationPlacementActive
    )
    readonly corporateFinance = new CorporateFinanceModule(
        this.moduleSession,
        () => this.presentation.corporateFinance
    )
    readonly operatingMode: OperatingModeModule = new OperatingModeModule(
        this.moduleSession,
        this.corporateFinance,
        this.privateActions,
        this.decisions,
        {
            clearSelections: () => {
                this.track.stages.clear()
                this.stations.stages.clear()
            },
            finishTrack: () => this.track.finish()
        },
        () => this.titleOperatingModes,
        () =>
            !!this.stationReturn.pending ||
            !!this.moduleSession.state.privateStation ||
            !!this.stations.homeChoice
    )
    readonly tilePlan = new TilePlanModule(
        this.moduleSession,
        () => this.mapView,
        () =>
            !this.track.showChoices &&
            !this.routes.editable &&
            !this.stations.canPlace &&
            !this.map.offeredCityLocationIds.length &&
            !this.mapLocationChoice
    )
    readonly tileSites = new TileSitesModule(
        this.moduleSession,
        () => this.mapView,
        () => !this.tilePlan.locationId
    )
    readonly routes = new RoutesModule(
        this.moduleSession,
        () => this.map.networkRoutes,
        (companyId) => this.presentation.manualRoutes?.(this.gameState, companyId) ?? false,
        () => this.presentation.drawnRunsEarnMost
    )
    readonly stock = new StockModule(this.moduleSession, () => {
        this.companyAuction.clearOpening()
        this.onStockSelectionCancelled()
    })
    readonly cardStarts = new CompanyCardStarts(this.stock, this.companyAuction)
    /**
     * Home hexes a title shows as reserved beyond the state's: those its own choice has picked,
     * until the state that records them is published, as 1839's local taken for a closed private,
     * and those its rules leave a company no other place for, as 1839's NRS in Arnhem or Venlo.
     */
    protected titlePickedHomeHexes: readonly HexReservation[] = $derived([])
    readonly map: MapModule = new MapModule(
        this.moduleSession,
        () => this.mapView,
        this.track,
        this.stations,
        this.routes,
        [this.companyAuction, this.stock],
        this.tilePlan,
        () => this.mapDisplayState,
        () => [...this.stock.pickedHomeHexes, ...this.titlePickedHomeHexes]
    )
    readonly projectedRun = new ProjectedRunModule(
        this.moduleSession,
        this.map,
        () => {
            const state: HydratedEighteenXXState = this.gameState
            return state.dehydrate()
        },
        (companyId) => this.presentation.projectsRun?.(companyId) ?? true
    )
    readonly operating = new OperatingTurnModule(
        this.moduleSession,
        {
            finishTrack: () => this.track.finish(),
            finishStations: () => this.stations.finish(),
            trainSelected: () => !!this.trainBuying.depotSelection,
            hasLocalSelection: () => this.hasLocalSelection
        },
        () => this.operatingStepCompletion,
        (state) => {
            const steps = this.operatingSteps
            if (!steps) return operatingStepIndex(state)
            const index = steps.findIndex((step) => step.states.includes(state))
            return index < 0 ? undefined : index
        }
    )
    readonly presidencyClaims = new PresidencyClaimModule(this.moduleSession)
    /** The family's panels beside Buy and Sell, such as taking over a company in receivership. */
    readonly familyStockPanels: TitleStockPanels<FamilyStockPanel> = new TitleStockPanels(
        this.stock,
        [
            {
                id: 'receivership',
                label: 'Receivership',
                available: () =>
                    this.gameState.machineState === 'StockRound' &&
                    this.presidencyClaims.offers.length > 0
            }
        ]
    )
    #titleStockPanels?: TitleStockPanels<string>
    /** The title's panels beside Buy and Sell, registered for Undo and the stock menu. */
    protected titleStockPanels<Panel extends string>(
        panels: readonly TitleStockPanel<Panel>[]
    ): TitleStockPanels<Panel> {
        assert(!this.#titleStockPanels, 'A title declares its stock panels once')
        const model = new TitleStockPanels(this.stock, panels)
        this.localSelections.register(model, 'first')
        this.#titleStockPanels = model
        return model
    }
    /** The stock action the player has open: a Buy or Sell style menu, or a title's panel. */
    get chosenStockAction(): string | undefined {
        return this.stock.openMenu ?? this.#titleStockPanels?.open
    }
    readonly instructions = new StockInstructionModule(this.moduleSession)
    #instructedRuns: InstructedRunSolver<EighteenXXState<Schema>, State> | undefined
    private get instructedRuns(): InstructedRunSolver<EighteenXXState<Schema>, State> | undefined {
        if (!this.createRouteWorker) return undefined
        const components = titleComponents(this.rules)
        this.#instructedRuns ??= new InstructedRunSolver(
            this.createRouteWorker,
            this.runtime,
            this.rules.routeRules,
            (state) => this.rules.state.hydrate(state, components)
        )
        return this.#instructedRuns
    }
    private get someRunCompelled(): boolean {
        return this.operatingOrder.some((companyId) =>
            this.rules.routeRules.runCompelled?.(this.gameState, companyId)
        )
    }
    // Starts off the main thread, so the first move after an Autorun is set doesn't wait for it.
    private warmRouteSolver() {
        if (this.myPlayer && (this.gameState.runInstructions?.length || this.someRunCompelled))
            this.instructedRuns?.warm()
    }
    readonly runInstructions = new RunInstructionModule(
        this.moduleSession,
        () => {
            const solver = this.instructedRuns
            return solver ? (companyId) => solver.solveNow(this.gameState, companyId) : undefined
        },
        () => this.operatingOrder
    )
    protected override prepareAction(action: GameAction): GameAction | Promise<GameAction> {
        return this.instructedRuns?.withRuns(action, this.actionTarget) ?? action
    }
    readonly replay = new ReplayModule(
        () => this.rules,
        () => !!this.createRouteWorker,
        (state, companyId) => this.presentation.manualRoutes?.(state, companyId) ?? false,
        () => this.replayPlan?.resolving
    )
    protected override resolveReplayBridge(context: {
        state: EighteenXXState<Schema>
        entry: UndoneAction
        playerId: string
    }): GameAction | undefined {
        return this.replay.resolveBridge(context)
    }
    protected override resolveReplayStep(context: {
        state: EighteenXXState<Schema>
        entry: UndoneAction
    }): ReplayStepResolution | undefined {
        return this.replay.resolveStep(context)
    }
    readonly earnings = new EarningsModule(this.moduleSession)
    readonly discard = new DiscardModule(this.moduleSession)
    readonly loans = new LoanModule(
        this.moduleSession,
        () => operatingRoundInProgress<State>(this.gameState, this.presentation.titleRounds),
        () => !!this.presentation.loanTerms?.fixedTerms
    )
    readonly accessRights = new AccessRightsModule(this.moduleSession)
    readonly stationReturn = new StationReturnModule(this.moduleSession)
    readonly cashCrisis = new CashCrisisModule(this.moduleSession)
    /**
     * Whether this player is viewing the title's published artwork (board image and token art)
     * instead of the generic presentation. A display choice only: it never changes Game State.
     * Saved per title, since each title's artwork is its own.
     */
    get publishedArtwork(): boolean {
        return this.publishedArtworkAvailable && this.preferences.values.publishedArtwork
    }
    get publishedArtworkAvailable(): boolean {
        return (
            !!this.mapViewDefinition.boardArtwork ||
            !!this.mapViewDefinition.publishedStations ||
            !!this.presentationDefinition.publishedCardImages ||
            !!this.presentationDefinition.publishedTrainColors
        )
    }
    toggleArtwork() {
        this.preferences.set({ publishedArtwork: !this.publishedArtwork }, 'title')
    }
    /** Published certificate art for the shares a purchase, sale or issue moved; empty unless that presentation is on. */
    shareCards(action: GameAction): readonly ShareCard[] {
        if (!this.publishedArtwork) return []
        const shares = (id: string) => {
            const certificate = this.gameState.certificates.find((item) => item.id === id)
            return certificate?.kind === 'share' ? certificate.shares : 1
        }
        return tradedCertificateIds(action, shares).flatMap((id) => {
            const certificate = this.gameState.certificates.find((item) => item.id === id)
            const card =
                certificate &&
                shareCard(certificate, this.presentation, (companyId) =>
                    this.companyName(companyId)
                )
            return card ? [card] : []
        })
    }
    /** Published train card art for a train definition, when that presentation is on. */
    publishedTrainImage(definitionId: string): string | undefined {
        if (!this.publishedArtwork) return undefined
        return this.presentation.publishedTrainImages?.[definitionId]
    }
    /** The colour a private's card prints in, where the title gives one. */
    privateCardColor(id: string | undefined): string | undefined {
        return id === undefined ? undefined : this.presentation.privateColors?.[id]
    }
    /** Published card image for a private company or certificate id, when that presentation is on. */
    publishedCardImage(
        id: string | undefined,
        size: 'full' | 'thumbnail' = 'full'
    ): string | undefined {
        if (!this.publishedArtwork || id === undefined) return undefined
        const full = this.presentation.publishedCardImages?.[id]
        return (size === 'thumbnail' && this.presentation.publishedCardThumbnails?.[id]) || full
    }
    /** The plate below a published card the presentation lists, when that presentation is on. */
    publishedCardPlate(id: string | undefined): PublishedCardPlate | undefined {
        if (
            !id ||
            !this.publishedCardImage(id) ||
            !this.presentation.publishedCardPlates?.includes(id)
        )
            return undefined
        const description = this.privates.companies.find(
            (company) => company.id === id
        )?.description
        const text = description ? descriptionIntro(description) : undefined
        return text ? { tokens: this.privateCardTokens[id] ?? [], text } : undefined
    }
    private displayPreview: Partial<EighteenXXDisplayPreferences> = $state.raw({})
    private shown<Key extends keyof EighteenXXDisplayPreferences>(
        key: Key
    ): EighteenXXDisplayPreferences[Key] {
        return this.displayPreview[key] ?? this.preferences.values[key]
    }
    private readonly shownTokenStyle = $derived(this.shown('tokenStyle'))
    private readonly shownReservationStyle = $derived(this.shown('reservationStyle'))
    private readonly shownTileStyle = $derived(this.shown('tileStyle'))
    private readonly shownTableStyle = $derived(this.shown('tableStyle'))
    readonly playerTint: number = $derived(this.shown('playerTint'))
    private readonly shownTileColors = stableJson(() => this.shown('tileColors'))
    private readonly shownRouteColors = stableJson(() => this.shown('routeColors'))
    private readonly shownPlayerColors = stableJson(() => this.shown('playerColors'))
    private readonly shownTableColors = stableJson(() => this.shown('tableColors'))
    get routeColors(): EighteenXXDisplayPreferences['routeColors'] {
        return this.shownRouteColors()
    }
    get seatColors(): readonly Color[] {
        return this.runtime.playerColors
    }
    /** A seat color as drawn: the viewer's pick, or the site's. */
    seatColorValue(color: Color): string {
        return this.shownPlayerColors()[color] ?? this.colors.getBgColorValue(color)
    }
    playerColorValue(playerId?: string): string {
        return this.seatColorValue(this.colors.getPlayerColor(playerId))
    }
    playerTextColorValue(playerId?: string): string {
        const pick = this.shownPlayerColors()[this.colors.getPlayerColor(playerId)]
        return pick ? contrastingTextColor(pick) : this.colors.getPlayerTextColorValue(playerId)
    }
    /** Saved display choices, with a color still being dragged in a picker laid over them. */
    get display(): EighteenXXDisplayPreferences {
        return {
            tokenStyle: this.shownTokenStyle,
            reservationStyle: this.shownReservationStyle,
            tileStyle: this.shownTileStyle,
            tileColors: this.shownTileColors(),
            routeColors: this.shownRouteColors(),
            playerColors: this.shownPlayerColors(),
            playerTint: this.playerTint,
            tableStyle: this.shownTableStyle,
            tableColors: this.shownTableColors()
        }
    }
    previewDisplay(values: Partial<EighteenXXDisplayPreferences>) {
        this.displayPreview = { ...this.displayPreview, ...values }
    }
    endDisplayPreview() {
        this.displayPreview = {}
    }
    setDisplay(values: Partial<EighteenXXDisplayPreferences>) {
        this.displayPreview = {}
        this.preferences.set(values, 'family')
    }
    private readonly titleTileAppearance: TileAppearance = $derived.by(() => {
        const published = this.publishedArtwork
            ? this.mapViewDefinition.publishedTileAppearance
            : undefined
        return published ?? MapStyleAppearances[this.map.style]
    })
    get titleTileColors(): Readonly<Record<string, string>> {
        return this.titleTileAppearance.colors
    }
    /** The chosen color preset over the title's tiles, before the player's own colors. */
    readonly tileStyleColors: Readonly<Record<string, string>> = $derived(
        tilePresetColors(this.shownTileStyle, this.titleTileAppearance.colors)
    )
    /** Tile rendering style for the current presentation, used by every tile drawn in the table. */
    readonly tileAppearance: TileAppearance = $derived.by(() => {
        const base = this.titleTileAppearance
        const picks = this.shownTileColors()
        if (this.tileStyleColors === base.colors && !Object.keys(picks).length) return base
        return { ...base, colors: { ...this.tileStyleColors, ...picks } }
    })
    // Held as text, so a color change redraws tiles without rebuilding the map view.
    private readonly tileDrawingStyleText = $derived(
        JSON.stringify(tileDrawingStyle(this.tileAppearance))
    )
    readonly tokenInitials: boolean = $derived(this.shownTokenStyle === 'initials')
    readonly reservationInitials: boolean = $derived(this.shownReservationStyle === 'initials')
    readonly tablePresentation: TablePresentation = $derived.by(() =>
        tablePresentation(
            this.shownTableStyle,
            this.shownTableColors(),
            this.publishedArtwork
                ? { background: this.mapViewDefinition.boardArtwork?.backgroundColor }
                : undefined
        )
    )
    readonly phaseChangePalette: PhaseChangePalette = $derived.by(() => ({
        phaseColors: this.presentation.phaseColors,
        phaseTileColors: Object.fromEntries(
            this.phases.phases.map((phase) => [phase.id, phase.tileColors])
        ),
        tileColors: this.tileAppearance.colors,
        tileColorNames: this.tileAppearance.colorNames ?? {},
        everyPhase: !!this.presentation.historyMarksEveryPhase
    }))
    // Held as text, so the map redraws when the art changes rather than on every action.
    private playedMarkerArt = $derived.by(() =>
        JSON.stringify(this.presentationDefinition.markerArtFor?.(this.gameState) ?? {})
    )
    private gameRevenueCaptions = $derived.by(() =>
        JSON.stringify(
            this.presentationDefinition.revenueStageCaptionsFor?.(this.gameState) ?? null
        )
    )
    /** The map view before art that changes with play, which each historical map lays its own over. */
    private presentedMapView: MapViewDefinition = $derived.by(() => {
        const captions = JSON.parse(this.gameRevenueCaptions)
        const base = captions
            ? { ...this.mapViewDefinition, revenueStageCaptions: captions }
            : this.mapViewDefinition
        const overrides = this.stationAppearanceOverrides
        const definition = overrides
            ? { ...base, stations: { ...base.stations, ...overrides } }
            : base
        const styled = { ...definition, drawingStyle: JSON.parse(this.tileDrawingStyleText) }
        const keepsTokenArt = this.tokenInitials && !!definition.simpleTokenArt
        const presented =
            !this.publishedArtwork ||
            (!definition.publishedStations &&
                !definition.publishedLayouts &&
                !definition.publishedPlacements)
                ? styled
                : {
                      ...styled,
                      stations: {
                          ...definition.stations,
                          ...(keepsTokenArt ? {} : definition.publishedStations),
                          ...overrides
                      },
                      layouts: { ...definition.layouts, ...definition.publishedLayouts },
                      placements: { ...definition.placements, ...definition.publishedPlacements }
                  }
        return this.tokenInitials && !keepsTokenArt ? withInitialTokens(presented) : presented
    })
    /** The map view for the current presentation: published token art replaces the generic set when selected. */
    readonly mapView: MapViewDefinition = $derived.by(() =>
        withPlayedMarkerArt(this.presentedMapView, JSON.parse(this.playedMarkerArt))
    )
    /** The title presentation for the current mode: published badge colours and market zones replace the generic ones when selected. */
    readonly presentation: TitlePresentation<EighteenXXState<Schema>> = $derived.by(() => {
        const definition = this.presentationDefinition
        if (!this.publishedArtwork) return definition
        const trains = definition.publishedTrainColors
        return {
            ...definition,
            marketZones: definition.publishedMarketZones ?? definition.marketZones,
            ...(trains && {
                trainColors: { ...definition.trainColors, ...trains },
                phaseColors: {
                    ...definition.phaseColors,
                    ...(definition.publishedPhaseColors ?? trains)
                }
            })
        }
    })
    readonly privateSwatchParts: PrivateSwatchParts = $derived(
        privateSwatchParts(
            Object.entries(this.presentation.privateColors ?? {}).flatMap(([id, color]) => {
                const names = this.presentation.companyNames[id]
                return names
                    ? [...new Set([names.short, names.full])].map((name) => ({ name, color }))
                    : []
            })
        )
    )
    /** The rulebook's words for what the table names. */
    readonly terms: ResolvedTableTerms = $derived(tableTerms(this.presentation.terms))
    /** The title's own markers, hung under the market's spaces. */
    readonly marketMarkers: readonly MarketMarker[] = $derived(
        this.presentation.marketMarkers?.(this.gameState) ?? []
    )
    /** The companies waiting beside their space, when the title draws them so. */
    readonly waitingCompanies: MarketWaiting | undefined = $derived.by(() => {
        const waiting = this.presentation.waitingCompanies
        return waiting
            ? {
                  companyIds: waiting.companyIds(this.gameState),
                  sides: waiting.sides,
                  label: waiting.label
              }
            : undefined
    })
    constructor(
        options: SessionOptions<Schema, State>,
        private readonly rules: EighteenXXSessionRules<Schema, State>,
        private readonly mapViewDefinition: MapViewDefinition,
        private readonly presentationDefinition: TitlePresentation<EighteenXXState<Schema>>,
        private readonly createRouteWorker?: () => QueuedRouteWorker
    ) {
        super(options)
        const { map, tileSet } = titleComponents(rules)
        assert(
            mapViewDefinition.map === map && mapViewDefinition.tileSet === tileSet,
            'The map view must present the title’s map and tile set'
        )
        this.historicalMaps = new HistoricalMaps(
            () => this.presentedMapView,
            (companyId) => this.companyName(companyId),
            (state) =>
                this.projectMapState(this.rules.state.hydrate(state, titleComponents(this.rules))),
            (state) => this.stations.openReservations(state),
            (action) => this.presentationDefinition.historyMapPlacement?.(action),
            (state) => liftedPrivateBlocks(map.markedPrivateIds, this.rules.privateRules, state),
            (state) =>
                this.presentationDefinition.markerArtFor?.(
                    this.rules.state.hydrate(state, titleComponents(this.rules))
                ) ?? {}
        )
        this.registerLocalSelections()
        this.addGameStateChangeListener(async ({ action }) => {
            this.notices.observe(action)
            this.warmRouteSolver()
        })
        this.warmRouteSolver()
    }
    private noticeText(action: GameAction): string | undefined {
        if (isPrivateTileLay(action))
            return `${this.getPlayerName(action.playerId)} used ${this.companyName(action.privateCompanyId)} at ${this.placeName(action.locationId)}`
        if (!isPrivateExchangeAction(action)) return undefined
        const company = this.privates.exchangeCompany(action.certificateId)
        const article = /^[AEIOU]/i.test(this.companyName(company.id)) ? 'an' : 'a'
        return `${this.getPlayerName(action.playerId)} exchanged ${this.companyName(action.privateCompanyId)} for ${article} ${this.companyName(company.id)} share`
    }
    auctionLotsFor(state: EighteenXXState) {
        return (
            this.rules.offerAuctionRules?.lots(state) ??
            this.rules.auctionRules?.lots(state) ??
            this.rules.selectionAuctionRules?.lots(state) ??
            this.rules.descendingSaleRules?.lots(state) ??
            []
        )
    }
    protected override getActivePlayers() {
        return this.gameState.activePlayerIds.flatMap((id) =>
            this.game.players.filter((player) => player.id === id)
        )
    }
    /** The operating turn's steps when a title or the family lays them out other than one per family step. */
    get operatingSteps(): readonly TitleOperatingStep<EighteenXXState<Schema>>[] | undefined {
        return this.presentation.operatingSteps ?? this.familyOperatingSteps
    }
    private readonly familyOperatingSteps = $derived.by(() =>
        this.rules.stationsWithTrack
            ? constructionOperatingSteps<EighteenXXState<Schema>>(this.rules)
            : undefined
    )
    protected get operatingStepCompletion(): OperatingStepCompletion | undefined {
        if (this.rules.stationsWithTrack) return this.operatingMode.completion
        if (this.operatingSteps) return undefined
        return OperatingTurnModule.defaultCompletion(this.moduleSession, {
            finishTrack: () => this.track.finish(),
            finishStations: () => this.stations.finish()
        })
    }
    protected onStockSelectionCancelled() {
        this.familyStockPanels.clear()
        this.#titleStockPanels?.clear()
    }
    protected get trackBuildingActive(): boolean {
        return this.operatingMode.trackActive
    }
    protected get stationPlacementActive(): boolean {
        return this.operatingMode.stationsActive
    }
    protected get sharedActionsBlocked(): boolean {
        return false
    }
    /**
     * A lay the title asks the player for outside a company's track step, such as 1860's home
     * tile; offered only while the player may make it.
     */
    protected get titleTrackLay(): TitleTrackLay | undefined {
        return undefined
    }
    /** Private powers whose rules the title applies itself, offered under Use privates. */
    protected get titlePrivatePowers(): readonly TitlePrivatePower[] {
        return []
    }
    awaitedDecision(state: State): AwaitedDecision | undefined {
        return (
            this.titleAwaitedDecision(state) ??
            awaitedDecision(state, this.decisionNames(state), this.rules.trainRules)
        )
    }
    purchaseOfferText(offer: PendingPurchaseOffer): string {
        return purchaseOfferText(offer, this.decisionNames(this.gameState))
    }
    protected titleAwaitedDecision(_state: State): AwaitedDecision | undefined {
        return undefined
    }
    private decisionNames(state: State): AwaitedDecisionNames {
        return {
            companyName: (companyId) => this.historyCompanyName(companyId),
            ownerName: (owner) =>
                owner.kind === 'company'
                    ? this.historyCompanyName(owner.companyId)
                    : this.ownerName(owner),
            trainName: (trainId) => this.trainName(state, trainId),
            stationPlace: (stationId) => {
                const station = state.stations.find((entry) => entry.id === stationId)
                assert(station?.status === 'placed', `Station ${stationId} is placed`)
                return this.placeName(station.position.locationId)
            },
            money: this.presentation.money
        }
    }
    ownedTrains(owner: Owner): Train[] {
        return inDepotOrder(this.trainDepot, trainsOwnedBy(this.gameState, owner))
    }
    /** The owner's trains as their certificates: one train for each, as 1839's 2×L2+. */
    heldTrains(owner: Owner): Train[] {
        return oneTrainPerCertificate(
            this.ownedTrains(owner),
            (definitionId) =>
                this.trainDepot.trainDefinition(definitionId).trainsPerCertificate ?? 1
        )
    }
    /** A train certificate's printed name, with its count where it holds several trains. */
    certificateName(definitionId: string): string {
        return trainCertificateName(this.trainDepot.trainDefinition(definitionId))
    }
    private trainName(state: State, trainId: string) {
        const train = state.trainInventory.trains.find((train) => train.id === trainId)
        assertExists(train, `Train ${trainId} requires its inventory record`)
        return this.trainDepot.trainDefinition(train.definitionId).name
    }
    /**
     * A title's own optional actions in the operating turn, each an entry in the operating mode
     * switch whose panel the table's `titleMode` snippet draws. List only those open now.
     */
    get titleOperatingModes(): readonly TitleOperatingMode[] {
        return []
    }
    /** A title's own use of a private, offered on and off its owner's turn. */
    get titlePrivateAction(): TitlePrivateAction | undefined {
        return undefined
    }
    /** A title's own placements in the station step, offered as buttons beside its stations. */
    get titleStationActions(): readonly TitleStationAction[] {
        return []
    }
    /**
     * Station looks that depend on the game, such as removed companies' blocked homes. Keep the
     * result's identity stable between states, since the whole map view follows it.
     */
    protected get stationAppearanceOverrides():
        Readonly<Record<string, StationAppearance>> | undefined {
        return undefined
    }
    /** A power to open without being asked, such as one the operating company just bought. */
    protected get offeredPrivatePower(): PrivateTrackPower | undefined {
        return undefined
    }
    /** Routes a title shows on the map for a choice of its own, as 1828's C&P run. */
    get titleMapRoutes(): readonly MapRoute[] {
        return NoMapRoutes
    }
    /** Hexes a title currently offers on the map and what choosing one does, such as a private's port. */
    get mapLocationChoice(): MapLocationChoice | undefined {
        const picking = this.stock.startLocationPick
        if (picking)
            return {
                locationIds: picking.offered,
                choose: (locationId) => void this.stock.pickStartLocation(locationId)
            }
        const returning = this.stationReturn.pending
        if (returning)
            return {
                locationIds: [returning.locationId],
                choose: (_locationId, nodeId) => {
                    const city =
                        nodeId ??
                        (this.stationReturn.positions.length === 1
                            ? this.stationReturn.positions[0].nodeId
                            : undefined)
                    if (city) void this.stationReturn.choose(city)
                }
            }
        const power = this.privateActions.titlePower
        if (!power || !this.decisions.canResolve) return undefined
        if (power.kind === 'location')
            return {
                locationIds: power.locationIds,
                choose: (locationId, nodeId) => void power.choose(locationId, nodeId)
            }
        // A confirm power's previewed stations can be chosen on the map as well.
        if (power.kind === 'confirm' && power.reservations?.length)
            return {
                locationIds: [
                    ...new Set(power.reservations.map((reservation) => reservation.locationId))
                ],
                choose: () => void power.run()
            }
        return undefined
    }
    protected get mapDisplayState(): ConstructorParameters<typeof MapModule>[0]['state'] {
        return this.projectMapState(this.gameState)
    }
    protected projectMapState(state: State): HistoricalMapState {
        return state
    }

    availableTrainDefinitionIds = $derived.by(() =>
        this.rules.trainRules.availableDefinitions(this.gameState)
    )
    trainRosters = $derived.by(() =>
        this.gameState.companies
            .map((company) => ({
                company,
                trains: this.ownedTrains({ kind: 'company', companyId: company.id })
            }))
            .filter((entry) => entry.trains.length)
    )
    playerPriorityOrder = $derived.by(() =>
        this.gameState.machineState === 'StockRound'
            ? priorityOrder(this.gameState, this.rules.stockRules.round)
            : this.gameState.turnManager.turnOrder
    )
    companyShareStatus(companyId: string): CompanyShareStatus | undefined {
        const company = getCompany(this.gameState, companyId)
        if (!company.started || company.closed) return undefined
        // A company without a president, as 1848's Bank of England, never floats.
        if (!company.floated && !this.rules.stockRules.presidentless?.(this.gameState, companyId))
            return 'unfloated'
        const soldOut =
            companySharePrice(this.stockMarketChart, this.gameState.stockMarket, companyId) !==
                undefined && this.rules.stockRules.round.soldOut(this.gameState, companyId)
        return soldOut ? 'soldOut' : undefined
    }
    playerLiquidity(playerId: string): number {
        const owner = { kind: 'player', playerId } as const
        const cash = cashOwnedBy(this.gameState, owner)
        assert(typeof cash === 'number', 'Player liquidity requires finite cash')
        const auction = this.waterfall.model
        const uncommittedCash =
            (auction && !auction.auction.completed ? auction.availableCash(playerId) : cash) -
            draftedCost(this.#draftedBy(playerId))
        return (
            uncommittedCash +
            shareSaleValue(this.gameState, owner, this.rules.stockRules) +
            this.titleSaleProceeds(playerId)
        )
    }
    protected titleSaleProceeds(_playerId: string): number {
        return 0
    }
    /** The companies this viewer has drafted but not yet paid for; a hidden draft's title supplies them. */
    protected get draftedCompanies(): readonly DraftedCompany[] {
        return []
    }
    #draftedBy(playerId: string): readonly DraftedCompany[] {
        return playerId === this.myPlayer?.id ? this.draftedCompanies : []
    }
    drafterOf(companyId: string): string | undefined {
        const playerId = this.myPlayer?.id
        return playerId && this.draftedCompanies.some((company) => company.companyId === companyId)
            ? playerId
            : undefined
    }
    /**
     * The cash a player's bids hold back: their reserved bids in an opening auction, or their
     * highest bids in the bid boxes.
     */
    reservedCash(playerId: string): number {
        return this.bidBoxes.available
            ? this.bidBoxes.reserved(playerId)
            : this.waterfall.reserved(playerId)
    }
    portfolio(owner: Owner, minorsAsPrivates = false) {
        const portfolio = ownerPortfolio(
            this.gameState,
            owner,
            this.valuationRules,
            this.charters,
            minorsAsPrivates,
            (privateId) => this.shownPrivateIncome(privateId)
        )
        return withDraftedCompanies(
            portfolio,
            this.gameState,
            owner.kind === 'player' ? this.#draftedBy(owner.playerId) : [],
            this.valuationRules,
            this.charters,
            minorsAsPrivates
        )
    }
    playerShares(companyId: string, playerId: string): number {
        const owned = sharesOwned(this.gameState, companyId, { kind: 'player', playerId })
        return this.drafterOf(companyId) === playerId
            ? owned + sharesOwned(this.gameState, companyId, { kind: 'bank' })
            : owned
    }
    companyRequiresTrain(companyId: string): boolean {
        return (
            !getCompany(this.gameState, companyId).closed &&
            this.rules.trainRules.requiresTrain(this.gameState, companyId)
        )
    }
    get trainDepot() {
        return this.rules.trainRules.depot
    }
    get phases() {
        return this.rules.phases
    }
    private cachedTileUpgrades: TileUpgrades | undefined
    get tileUpgrades(): TileUpgrades {
        return (this.cachedTileUpgrades ??= new TileUpgrades(this.rules.trackRules))
    }
    get operatingRules() {
        return this.rules.operatingRules
    }
    get operatingSetUnderway(): boolean {
        return operatingSetUnderway(this.gameState)
    }
    get operatingOrder(): readonly string[] {
        const state = this.gameState
        return this.operatingSetUnderway && state.operatingSet
            ? state.operatingSet.companyOrder
            : this.operatingRules.companyOrder(state)
    }
    readonly bankShares: readonly BankShareLot[] = $derived.by(() =>
        bankShares(this.gameState, this.rules.stockRules, this.presentation.marketPoolId)
    )
    /** Rights and tokens the bank sells that are the title's own, such as 1832's coal tokens. */
    protected titleBankRights: readonly BankRight[] = $derived([])
    readonly bankRights: readonly BankRight[] = $derived([
        ...this.accessRights.bank,
        ...this.titleBankRights
    ])
    /** Depot trains the title sells through an Action of its own, such as 18USA's Pullman. */
    protected titleTrainPurchases: Readonly<Record<string, BankPurchase>> = $derived({})
    readonly bankTrainPurchases: Readonly<Record<string, BankPurchase>> = $derived(
        this.titleTrainPurchases
    )
    get valuationRules() {
        return this.rules.endingRules
    }
    get endingRules() {
        return this.rules.endingRules
    }
    override shouldAutoStepAction(action: GameAction, next?: GameAction) {
        return shouldContinueHistoryStep(action, next)
    }
    protected override stopsHistoryBefore(
        actions: readonly GameAction[],
        position: number,
        playerId: string
    ) {
        return stopsHistoryBefore(actions, position, playerId)
    }
    /** Whether History View stands past the move it shows last, before the viewer's own. */
    shownMoveIsOver: boolean = $derived.by(
        () =>
            this.isViewingHistory &&
            this.undoVoteSeat !== undefined &&
            shownMoveIsOver(
                this.history.recordedActions,
                this.gameState.actionCount,
                this.undoVoteSeat.id
            )
    )
    get passing() {
        return this.rules.stockRules.round.passing
    }
    // The published state as stored, for replaying recorded history: a replay copies its state,
    // and the hydrated state carries functions a copy cannot take.
    private recordedState: EighteenXXState<Schema> = $derived(this.gameState.dehydrate())
    private readonly historicalMaps: HistoricalMaps<EighteenXXState<Schema>>
    // A new object whenever the visible state changes or starts/stops updating. A preview map is
    // only shown for the visible state it was opened on.
    private visibleStateKey = $derived({
        state: this.gameState,
        updating: this.updatingVisibleState
    })
    private historicalMapPreview = $state.raw<{ visibleState: object; map: HistoricalMap }>()
    historicalMap: HistoricalMap | undefined = $derived(
        this.historicalMapPreview?.visibleState === this.visibleStateKey
            ? this.historicalMapPreview.map
            : undefined
    )
    previewsHistoryMap(action: GameAction) {
        return this.historicalMaps.previews(action)
    }
    previewHistoryMap(action: GameAction) {
        if (this.busy || this.updatingVisibleState) return
        if (this.historicalMap?.actionId === action.id) {
            this.historicalMapPreview = undefined
            return
        }
        this.historicalMapPreview = {
            visibleState: this.visibleStateKey,
            map: this.historicalMaps.preview(this.recordedState, this.actions, action)
        }
    }
    closeHistoricalMap() {
        this.historicalMapPreview = undefined
    }
    sharesToFloat(companyId: string) {
        return this.rules.companyRules.sharesToFloat?.(this.gameState, companyId)
    }
    /**
     * Whether the bank offers the unstarted company to start now: the title's own list, else
     * the start prices its rules offer, narrowed where the title holds back more.
     */
    companyStartOnOffer(companyId: string): boolean {
        const { unstartedCompanies, startOnOffer } = this.presentation
        if (unstartedCompanies) return unstartedCompanies.onOffer(this.gameState, companyId)
        return (
            this.rules.companyRules.startMarketSpaces(this.gameState, companyId).length > 0 &&
            (startOnOffer?.(this.gameState, companyId) ?? true)
        )
    }
    get names() {
        return this.rules.names
    }
    get charters() {
        return this.rules.stockRules.charters
    }
    /** What a private shows as its income: what it pays, or what its title says it costs. */
    shownPrivateIncome(privateId: string): number {
        return (
            this.presentation.privateIncomeShown?.(this.gameState, privateId) ??
            this.privateIncome(privateId)
        )
    }
    /** What a private pays its owner each operating round now. */
    privateIncome(privateId: string): number {
        return privateIncome(
            this.gameState,
            {
                charters: this.charters,
                privateIncome: this.rules.operatingRules.privateIncome
            },
            privateId
        )
    }
    companyName(companyId: string) {
        return this.companyNameVariants(companyId).short
    }
    /**
     * A company as the action panel names it: by its initials where the title asks, as 1880's
     * JLR, or its name; private companies always go by name.
     */
    actionCompanyName(companyId: string): string {
        const initials =
            this.presentation.actionCompanyInitials &&
            this.gameState.companies.some(
                (company) => company.id === companyId && company.kind !== 'private'
            )
        return initials ? this.companyInitials(companyId) : this.companyName(companyId)
    }
    /** The mark beside a company's president: P, or P and the certificate's shares, as P3. */
    presidentMark(companyId: string): string {
        const mark = this.terms.presidentMark
        if (!this.presentation.presidentMarkShowsShares?.(this.gameState, companyId)) return mark
        const shares = presidentCertificate(this.gameState, companyId)?.shares
        return shares === undefined ? mark : `${mark}${shares}`
    }
    private get phaseChart() {
        return this.presentation.phaseChartFor?.(this.gameState) ?? this.presentation.phaseChart
    }
    phaseName(phaseId: string): string {
        return phaseName(this.phaseChart, phaseId)
    }
    phaseLabel(phaseIds: readonly string[]): string {
        return phaseLabel(this.phaseChart, phaseIds)
    }
    get historyWording(): HistoryWording {
        return { terms: this.terms, phaseLabel: (phaseIds) => this.phaseLabel(phaseIds) }
    }
    /** A company as history names it: a private in full, any other by its initials. */
    historyCompanyName(companyId: string): string {
        return this.gameState.companies.find((company) => company.id === companyId)?.kind ===
            'private'
            ? this.companyName(companyId)
            : this.companyInitials(companyId)
    }
    companyInitials(companyId: string) {
        return this.companyNameVariants(companyId).initials
    }
    /** The facts a company's card shows with its figures: the title's, and any of the round's. */
    companyCardFacts(companyId: string): readonly TitleFact[] {
        return this.presentation.companyFacts?.(this.gameState, companyId) ?? []
    }
    companyFullName(companyId: string) {
        return this.companyNameVariants(companyId).full
    }
    private companyNameVariants(companyId: string) {
        const names = this.presentation.companyNames[companyId]
        assertExists(names, `Company ${companyId} requires its names`)
        return names
    }
    readonly placeName = (locationId: string): string => this.mapView.map.placeName(locationId)
    lotName(lot: Pick<AuctionLot, 'id' | 'name'>) {
        return this.presentation.companyNames[lot.id]?.short ?? lot.name
    }
    lotInitials(lot: Pick<AuctionLot, 'id'>) {
        return this.presentation.companyNames[lot.id]?.initials ?? lot.id
    }
    poolName(poolId: string) {
        return this.presentation.poolName?.(poolId) ?? this.rules.names.pool(poolId)
    }
    stockCompanyName(companyId: string) {
        return this.companyName(companyId)
    }
    async finishStockTurn(): Promise<void> {
        this.cardStarts.dropOutsideMenus()
        await this.stock.finishTurn()
    }
    get stockMarketChart() {
        return this.rules.stockRules.market
    }
    get stockCompanies() {
        const order = this.stockMarketChart.order(this.gameState.stockMarket)
        const rank = new Map(order.map((id, index) => [id, index]))
        return this.gameState.companies
            .filter((company) => company.started)
            .sort(
                (left, right) =>
                    (rank.get(left.id) ?? order.length) - (rank.get(right.id) ?? order.length)
            )
    }
    certificateWeight = (certificate: Portfolio[number]) =>
        this.rules.stockRules.certificateWeight(this.gameState, certificate)
    /** Whether no player has a certificate limit, so tables leave certificate counts out. */
    readonly noCertificateLimit = $derived(
        this.gameState.players.every(
            ({ playerId }) =>
                this.rules.stockRules.certificateLimit(this.gameState, {
                    kind: 'player',
                    playerId
                }) === NoCertificateLimit
        )
    )
    playerCertificates(playerId: string) {
        const owner = { kind: 'player', playerId } as const
        const drafted = this.#draftedBy(playerId).flatMap(({ companyId }) =>
            draftedCertificates(this.gameState, companyId)
        )
        return {
            count: drafted.reduce(
                (sum, certificate) => sum + this.certificateWeight(certificate),
                stockCertificateCount(this.gameState, owner, this.rules.stockRules)
            ),
            limit: this.rules.stockRules.certificateLimit(this.gameState, owner)
        }
    }
    ownerName(owner: Owner): string {
        if (owner.kind === 'player') return this.getPlayerName(owner.playerId)
        return owner.kind === 'bank' ? 'Bank' : this.companyName(owner.companyId)
    }
    // A silent swap publishes without calling any state-change listener, so layout settling
    // stays still for it; the published transition says which it was.
    restoredSilently = $state(true)
    override dispose() {
        this.#instructedRuns?.destroy()
        this.notices.dispose()
        super.dispose()
    }
    override beforeNewState(transition: PresentedTransition) {
        this.restoredSilently = transition.intent === 'silent'
        this.map.clearInspection()
        this.stock.heldHomeHexes.release()
    }
    override async undoCommittedAction(target?: GameAction) {
        this.stock.menu.clear()
        await super.undoCommittedAction(target)
    }
    readonly turnRestart: TurnRestart | undefined = $derived.by(() =>
        this.undoableAction && !this.isViewingHistory
            ? turnRestart(this.undoableActions({ stopAtReveal: false }), this.undoableAction)
            : undefined
    )
    async restartTurn() {
        if (!this.turnRestart) return
        await this.undoCommittedAction(this.turnRestart.target)
    }
    private registerLocalSelections() {
        const { localSelections } = this
        localSelections.register(this.trainBuying.sourceStages)
        localSelections.register(this.offers.choice)
        localSelections.register(this.waterfall.choice)
        localSelections.register(this.selectionAuction.choice)
        localSelections.register(this.companyAuction)
        localSelections.register(this.bidBoxes.selection)
        localSelections.register(this.decisions.choice)
        localSelections.register(this.privateActions)
        localSelections.register(this.privates.exchangeChoice)
        localSelections.register(this.discard.choice)
        localSelections.register(this.earnings.choice)
        localSelections.register(this.earnings.separate)
        localSelections.register(this.routes)
        localSelections.register(this.trainBuying.depotChoice)
        localSelections.register(this.stations.stages)
        localSelections.register(this.track.stages)
        localSelections.register(this.stock)
        localSelections.register(this.familyStockPanels, 'first')
        localSelections.register(this.cashCrisis.bankruptcy)
    }
}
export function createEighteenXXSessionClass<
    Schema extends TitleStateSchema,
    State extends HydratedEighteenXXState<Schema> & HydratedEighteenXXState
>(
    rules: EighteenXXSessionRules<Schema, State>,
    mapView: MapViewDefinition,
    presentation: TitlePresentation<EighteenXXState<Schema>>,
    createRouteWorker?: () => QueuedRouteWorker
): new (options: SessionOptions<Schema, State>) => EighteenXXSession<Schema, State> {
    return class extends EighteenXXSession<Schema, State> {
        constructor(options: SessionOptions<Schema, State>) {
            super(options, rules, mapView, presentation, createRouteWorker)
        }
    }
}
export function requireEighteenXXSession(
    session: GameSessionView<EighteenXXState, HydratedEighteenXXState>
): EighteenXXSessionView {
    assert(session instanceof EighteenXXSession, 'Expected an 18xx session')
    return session
}

export type PublishedCardPlate = { tokens: readonly StationAppearance[]; text: string }

export type CompanyShareStatus = 'unfloated' | 'soldOut'

export type FamilyStockPanel = 'receivership'

export type MapLocationChoice = {
    locationIds: readonly string[]
    /** Chooses a hex, with the city or town clicked within it when there was one. */
    choose(locationId: string, nodeId?: string): void
    /** A further choice about the chosen hex, offered beside it. */
    followUp?: MapLocationFollowUp
}

/** How an option looks as the chosen hex's tile, drawn as the map would draw it. */
export type MapLocationFollowUpTile = {
    face: TileFace
    rotation: TileRotation
    layout?: TileLayout
}

/** Which of a few things to do at a chosen hex, such as which line takes a station. */
export type MapLocationFollowUp = {
    locationId: string
    /** Names the choice, as a question. */
    label: string
    options: readonly { id: string; label: string; tile?: MapLocationFollowUpTile }[]
    /**
     * Where every option is a tile: the option shown over the hex, which accepting takes. Options
     * arc around the hex as tiles do when laying track, and tapping the hex moves to the next.
     */
    selected?: string
    select?(id: string): void
    choose(id: string): void
    cancel(): void
}

export type EighteenXXSessionView = GameSessionView<EighteenXXState, HydratedEighteenXXState> &
    Omit<
        EighteenXXSession,
        keyof GameSession<EighteenXXState, HydratedEighteenXXState> | 'replay'
    > & {
        readonly replay: ReplayRuns
    }
