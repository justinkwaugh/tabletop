import {
    assertExists,
    sameCoordinates,
    type AuctionParticipant,
    type AxialCoordinates
} from '@tabletop/common'
import { GameSession, undoableStagedSelection } from '@tabletop/frontend-components'
import {
    AuctionKind,
    BuildNetwork,
    ChooseAction,
    CompanyId,
    Develop,
    MachineState,
    OpenAuction,
    PassBid,
    PlaceBid,
    SkipBonusCube,
    TakeDevelopmentCash,
    city,
    seatOrderFrom,
    type ActionSpace,
    type HcgGameState,
    type HydratedHcgGameState
} from '@tabletop/hill-country-grocers'
import {
    AuctionStageOrder,
    BuildStageOrder,
    DevelopStageOrder,
    addBuildHex,
    addPayee,
    selectAuctionCompany,
    selectBuildCompany,
    selectDevelopCity,
    selectedHexes,
    selectedPayees,
    type AuctionSelection,
    type BuildSelection,
    type DevelopSelection
} from './selection.js'

export type AuctionView = {
    companyId: CompanyId
    kind: AuctionKind
    seats: AuctionParticipant[]
    currentBidderId: string | undefined
    hasBid: boolean
    minimumBid: number
    opening: boolean
    upcomingInitialAuctions: CompanyId[]
}

type SessionOptions = ConstructorParameters<
    typeof GameSession<HcgGameState, HydratedHcgGameState>
>[0]

export class HcgGameSession extends GameSession<HcgGameState, HydratedHcgGameState> {
    private buildSelection: BuildSelection = $state({})
    private developSelection: DevelopSelection = $state({})
    private auctionSelection: AuctionSelection = $state({})

    constructor(options: SessionOptions) {
        super(options)
        this.localSelections.register(
            undoableStagedSelection(
                BuildStageOrder,
                () => this.buildSelection,
                (selection) => (this.buildSelection = selection)
            )
        )
        this.localSelections.register(
            undoableStagedSelection(
                DevelopStageOrder,
                () => this.developSelection,
                (selection) => (this.developSelection = selection)
            )
        )
        this.localSelections.register(
            undoableStagedSelection(
                AuctionStageOrder,
                () => this.auctionSelection,
                (selection) => (this.auctionSelection = selection)
            )
        )
    }

    myPlayerId = $derived(this.myPlayer?.id)

    canAct = $derived(this.isMyTurn && !this.isViewingHistory && !this.gameState.result)

    private actingIn(...states: MachineState[]): boolean {
        return this.canAct && states.includes(this.gameState.machineState)
    }

    selectableSpaces: ActionSpace[] = $derived.by(() => {
        const playerId = this.myPlayerId
        return playerId && this.actingIn(MachineState.ChoosingAction)
            ? this.gameState.availableSpaces(playerId)
            : []
    })

    async chooseSpace(space: ActionSpace) {
        if (this.selectableSpaces.includes(space)) {
            await this.applyAction(this.createPlayerAction(ChooseAction, { space }))
        }
    }

    placingBonusCube = $derived(this.actingIn(MachineState.PlacingBonusCube))

    buildCompanyOptions: CompanyId[] = $derived.by(() => {
        const playerId = this.myPlayerId
        if (this.placingBonusCube) {
            return [CompanyId.Streamside]
        }
        return playerId && this.actingIn(MachineState.BuildingNetwork)
            ? this.gameState.buildableCompanies(playerId)
            : []
    })

    // A lone option counts as an automatic choice, so Undo steps straight past it.
    buildCompany: CompanyId | undefined = $derived.by(() => {
        const options = this.buildCompanyOptions
        const chosen = this.buildSelection.company?.value
        if (chosen && options.includes(chosen)) {
            return chosen
        }
        return options.length === 1 ? options[0] : undefined
    })

    chosenHexes: AxialCoordinates[] = $derived(
        this.buildCompany ? selectedHexes(this.buildSelection) : []
    )

    maxCubes: number = $derived.by(() => {
        if (!this.buildCompany) {
            return 0
        }
        return this.placingBonusCube ? 1 : this.gameState.maxCubes(this.buildCompany)
    })

    hexTargets: AxialCoordinates[] = $derived.by(() => {
        const companyId = this.buildCompany
        if (!companyId || this.chosenHexes.length >= this.maxCubes) {
            return []
        }
        return this.gameState.nextCubeHexes(companyId, this.chosenHexes)
    })

    chosenCost = $derived(
        this.buildCompany && this.chosenHexes.length > 0
            ? this.gameState.buildCost(this.buildCompany, this.chosenHexes)
            : undefined
    )

    placementCost(coords: AxialCoordinates): number {
        const companyId = this.buildCompany
        assertExists(companyId, 'Store prices need a building company')
        const withHex = this.gameState.buildCost(companyId, [...this.chosenHexes, coords])
        return withHex.total - (this.chosenCost?.total ?? 0)
    }

    selectBuildCompany(companyId: CompanyId) {
        if (this.buildCompanyOptions.includes(companyId)) {
            this.buildSelection = selectBuildCompany(this.buildSelection, companyId)
        }
    }

    async clickHex(coords: AxialCoordinates) {
        const companyId = this.buildCompany
        if (!companyId || !this.hexTargets.some((target) => sameCoordinates(target, coords))) {
            return
        }
        const hexes = [...this.chosenHexes, coords]
        if (
            hexes.length >= this.maxCubes ||
            this.gameState.nextCubeHexes(companyId, hexes).length === 0
        ) {
            await this.buildNetwork(companyId, hexes)
            return
        }
        this.buildSelection = addBuildHex(this.buildSelection, coords)
    }

    async confirmBuild() {
        if (this.buildCompany && this.chosenHexes.length > 0) {
            await this.buildNetwork(this.buildCompany, this.chosenHexes)
        }
    }

    private async buildNetwork(companyId: CompanyId, hexes: AxialCoordinates[]) {
        await this.applyAction(this.createPlayerAction(BuildNetwork, { companyId, hexes }))
    }

    async skipBonusCube() {
        await this.applyAction(this.createPlayerAction(SkipBonusCube, {}))
    }

    private developing = $derived(this.actingIn(MachineState.DevelopingTowns))

    developCity: string | undefined = $derived(
        this.developing ? this.developSelection.city?.value : undefined
    )

    chosenPayees: CompanyId[] = $derived(
        this.developCity ? selectedPayees(this.developSelection) : []
    )

    cityTargets: string[] = $derived(
        this.developing && !this.developCity && this.gameState.turnDevelopments.length < 2
            ? this.gameState.developableCities()
            : []
    )

    payeeOptions: CompanyId[] = $derived(
        this.developCity
            ? this.gameState
                  .grocersInCity(this.developCity)
                  .filter((companyId) => !this.chosenPayees.includes(companyId))
            : []
    )

    payeesDue: number = $derived(
        this.developCity ? this.gameState.builderPaymentsDue(this.developCity) : 0
    )

    mayTakeDevelopmentCash = $derived(
        this.developing && !this.developCity && this.gameState.turnDevelopments.length === 1
    )

    async clickCity(cityId: string) {
        if (!this.cityTargets.includes(cityId)) {
            return
        }
        if (this.gameState.mustChooseBuilderPayees(cityId)) {
            this.developSelection = selectDevelopCity(this.developSelection, cityId)
            return
        }
        await this.applyAction(this.createPlayerAction(Develop, { cityId }))
    }

    async choosePayee(companyId: CompanyId) {
        const cityId = this.developCity
        if (!cityId || !this.payeeOptions.includes(companyId)) {
            return
        }
        const payeeIds = [...this.chosenPayees, companyId]
        if (payeeIds.length >= this.payeesDue) {
            await this.applyAction(this.createPlayerAction(Develop, { cityId, payeeIds }))
            return
        }
        this.developSelection = addPayee(this.developSelection, companyId)
    }

    async takeDevelopmentCash() {
        await this.applyAction(this.createPlayerAction(TakeDevelopmentCash, {}))
    }

    cityName(cityId: string): string {
        return city(cityId).name
    }

    private startingAuction = $derived(this.actingIn(MachineState.StartingAuction))

    auctionCompanyOptions: CompanyId[] = $derived(
        this.startingAuction ? this.gameState.auctionableCompanies() : []
    )

    auctionCompany: CompanyId | undefined = $derived(
        this.startingAuction ? this.auctionSelection.company?.value : undefined
    )

    selectAuctionCompany(companyId: CompanyId) {
        if (this.auctionCompanyOptions.includes(companyId)) {
            this.auctionSelection = selectAuctionCompany(this.auctionSelection, companyId)
        }
    }

    auctionView: AuctionView | undefined = $derived.by(() => {
        const auction = this.gameState.auction
        if (auction) {
            const bidding = this.gameState.bidding()
            return {
                companyId: auction.companyId,
                kind: auction.kind,
                seats: auction.bidding.participants,
                currentBidderId: bidding.currentBidderId,
                hasBid: bidding.hasBid,
                minimumBid: this.gameState.smallestBid(),
                opening: false,
                upcomingInitialAuctions:
                    auction.kind === AuctionKind.Initial
                        ? this.gameState.initialAuctionOrder.filter(
                              (companyId) =>
                                  companyId !== auction.companyId &&
                                  this.gameState.company(companyId).owners.length === 0
                          )
                        : []
            }
        }
        const companyId = this.auctionCompany
        if (!companyId) {
            return undefined
        }
        const openerId = this.myPlayerId
        assertExists(openerId, 'Only a seated player opens an auction')
        return {
            companyId,
            kind: AuctionKind.Share,
            seats: seatOrderFrom(this.gameState.turnManager.turnOrder, openerId).map(
                (playerId) => ({ playerId, passed: false })
            ),
            currentBidderId: openerId,
            hasBid: false,
            minimumBid: 0,
            opening: true,
            upcomingInitialAuctions: []
        }
    })

    displayName(playerId: string): string {
        return playerId === this.myPlayerId ? 'You' : this.getPlayerName(playerId)
    }

    async openAuction(amount: number) {
        const companyId = this.auctionCompany
        if (companyId) {
            await this.applyAction(this.createPlayerAction(OpenAuction, { companyId, amount }))
        }
    }

    bidding = $derived(this.actingIn(MachineState.Bidding))

    async placeBid(amount: number) {
        await this.applyAction(this.createPlayerAction(PlaceBid, { amount }))
    }

    async passBid() {
        await this.applyAction(this.createPlayerAction(PassBid, {}))
    }
}
