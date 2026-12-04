import type { AuctionParticipant } from '@tabletop/common'
import {
    GameSession,
    undoableStagedSelection,
    type TitlePreferences
} from '@tabletop/frontend-components'
import {
    AuctionKind,
    BuildTrack,
    BuildWesternBuild,
    ChooseGrowth,
    DelegateBuild,
    DrawCard,
    HydratedChooseGrowth,
    HydratedDelegateBuild,
    HydratedDrawCard,
    HydratedPlayCard,
    HydratedPrairieGameState,
    MachineState,
    OfferShare,
    PassBid,
    PlaceBid,
    PlayCard,
    PrairiePreferenceDefinition,
    type BoardLookPreference,
    type CardKind,
    type PrairiePreferences,
    type PrairieProjectedState,
    type RailroadId,
    type ShareOffer
} from '@tabletop/prairie-railroads'
import {
    BuildStageOrder,
    clearFirstLink,
    selectBuildRailroad,
    selectFirstLink,
    type BuildSelection
} from './selection.js'
import { growthResult, type GrowthResult } from '$lib/utils/growth.js'

export type AuctionView = {
    railroadId: RailroadId
    kind: AuctionKind
    sellerId: string | undefined
    openerId: string | undefined
    minimum: number
    seats: AuctionParticipant[]
    currentBidderId: string | undefined
    smallestBid: number
}

type SessionOptions = ConstructorParameters<
    typeof GameSession<PrairieProjectedState, HydratedPrairieGameState>
>[0]

export class PrairieGameSession extends GameSession<
    PrairieProjectedState,
    HydratedPrairieGameState
> {
    private buildSelection: BuildSelection = $state({})

    constructor(options: SessionOptions) {
        super(options)
        this.localSelections.register(
            undoableStagedSelection(
                BuildStageOrder,
                () => this.buildSelection,
                (selection) => (this.buildSelection = selection)
            )
        )
    }

    myPlayerId = $derived(this.myPlayer?.id)

    // The player's own choices, saved to their account rather than the game: on a host without
    // the preference API they last the session.
    readonly preferences: TitlePreferences<typeof PrairiePreferences> = this.createPreferences(
        PrairiePreferenceDefinition
    )

    // The board's ground: classic (the surround and flat land) until the player picks the drawn atlas.
    boardLook: BoardLookPreference = $derived(this.preferences.values.boardLook)

    // Switches the board look and saves it. It changes nothing in the game, so a save in flight
    // does not hold it.
    toggleBoardLook() {
        this.preferences.set({ boardLook: this.boardLook === 'atlas' ? 'classic' : 'atlas' })
    }

    // Whose step it is decides which view the panels show, and it holds while a save is in
    // flight.
    myStep = $derived(this.isMyTurn && !this.isViewingHistory && !this.gameState.result)

    // The platform drops an action applied while a save is in flight, so no control or target is
    // live and nothing is staged until the save lands.
    canAct = $derived(this.myStep && !this.busy)

    private actingIn(...states: MachineState[]): boolean {
        return this.myStep && states.includes(this.gameState.machineState)
    }

    // Choosing a card: one of the player's own, or the top of the Draw deck.
    private choosingCard = $derived(this.actingIn(MachineState.ChoosingCard))

    cardChoices: CardKind[] = $derived.by(() => {
        const playerId = this.myPlayerId
        return playerId && this.choosingCard && HydratedPlayCard.canPlay(this.gameState, playerId)
            ? this.gameState.heldCardKinds(playerId)
            : []
    })

    mayDraw = $derived(
        this.choosingCard &&
            this.myPlayerId !== undefined &&
            HydratedDrawCard.canDraw(this.gameState, this.myPlayerId)
    )

    async playCard(kind: CardKind) {
        if (this.canAct && this.cardChoices.includes(kind)) {
            await this.applyAction(this.createPlayerAction(PlayCard, { kind }))
        }
    }

    async drawCard() {
        if (this.canAct && this.mayDraw) {
            await this.applyAction(this.createPlayerAction(DrawCard, {}))
        }
    }

    // The growth the Construct Track in play discovered, from its actions' record.
    growth: GrowthResult | undefined = $derived(growthResult(this.gameState, this.actions))

    // The cities the card's player may grow when the roll found both of its cities grown.
    growthTargets: string[] = $derived.by(() => {
        const playerId = this.myPlayerId
        return playerId &&
            this.actingIn(MachineState.ChoosingGrowth) &&
            HydratedChooseGrowth.canChoose(this.gameState, playerId)
            ? this.gameState.growthChoices()
            : []
    })

    async chooseGrowth(cityId: string) {
        if (this.canAct && this.growthTargets.includes(cityId)) {
            await this.applyAction(this.createPlayerAction(ChooseGrowth, { cityId }))
        }
    }

    private building = $derived(
        this.actingIn(MachineState.ConstructingTrack, MachineState.DelegatedBuild) &&
            this.gameState.isReadyToBuild()
    )

    // A drawn Construct Track builds a single segment only.
    private singleOnly = $derived(this.building && this.gameState.buildsSingleOnly())

    // The player controls no railroad able to build, so picks one to build for them.
    delegating = $derived(
        this.building &&
            this.myPlayerId !== undefined &&
            HydratedDelegateBuild.canDelegate(this.gameState, this.myPlayerId)
    )

    buildRailroadOptions: RailroadId[] = $derived.by(() => {
        const playerId = this.myPlayerId
        if (!this.building || !playerId) {
            return []
        }
        return this.delegating
            ? this.gameState.buildableRailroads(this.singleOnly)
            : this.gameState.builderRailroads(playerId, this.singleOnly)
    })

    // A lone option counts as an automatic choice, so Undo steps straight past it.
    selectedRailroad: RailroadId | undefined = $derived.by(() => {
        const options = this.buildRailroadOptions
        const chosen = this.buildSelection.railroad?.value
        if (chosen && options.includes(chosen)) {
            return chosen
        }
        return options.length === 1 ? options[0] : undefined
    })

    // The railroads still to choose from: none once one is picked, until Undo drops it.
    railroadChoices: RailroadId[] = $derived(
        this.buildRailroadOptions.length > 1 && this.selectedRailroad === undefined
            ? this.buildRailroadOptions
            : []
    )

    // The tied controllers of the railroad picked to build for the player: which of them builds.
    delegateBuilders: string[] = $derived(
        this.delegating && this.selectedRailroad
            ? this.gameState.controllers(this.selectedRailroad)
            : []
    )

    private builds = $derived(this.selectedRailroad !== undefined && !this.delegating)

    firstLink: string | undefined = $derived(
        this.builds ? this.buildSelection.firstLink?.value : undefined
    )

    // The game as it stands once the staged first segment of a double build is laid, so incomes
    // and dividends show what the build would do.
    shownState: HydratedPrairieGameState = $derived.by(() => {
        const railroadId = this.selectedRailroad
        const linkId = this.firstLink
        if (!railroadId || !linkId) {
            return this.gameState
        }
        const preview = new HydratedPrairieGameState(structuredClone(this.gameState.dehydrate()))
        preview.track.push({ linkId, railroadId })
        return preview
    })

    private doubleStarts: Map<string, string[]> = $derived.by(() => {
        const railroadId = this.selectedRailroad
        const starts = new Map<string, string[]>()
        if (!railroadId || !this.builds || this.singleOnly) {
            return starts
        }
        for (const [first, second] of this.gameState.doubleBuilds(railroadId)) {
            starts.set(first, [...(starts.get(first) ?? []), second])
        }
        return starts
    })

    private freeBuildDue = $derived.by(() => {
        const due = this.gameState.freeBuild
        return due && this.actingIn(MachineState.FreeBuild) && due.playerId === this.myPlayerId
            ? due
            : undefined
    })

    // The staged first segment stays pressable, so pressing it again deselects it.
    linkTargets: string[] = $derived.by(() => {
        const due = this.freeBuildDue
        if (due) {
            return this.gameState.freeFirstLinks(due.railroadId)
        }
        const railroadId = this.selectedRailroad
        if (!railroadId || !this.builds) {
            return []
        }
        const first = this.firstLink
        return first
            ? [first, ...(this.doubleStarts.get(first) ?? [])]
            : this.gameState.singleBuilds(railroadId)
    })

    // The boxes the picked railroad may make a Western Build in, while no segment is staged.
    westernTargets: string[] = $derived.by(() => {
        const railroadId = this.selectedRailroad
        if (!railroadId || !this.builds || this.firstLink || this.singleOnly) {
            return []
        }
        return this.gameState.westernBuildOptions(railroadId)
    })

    buildingRailroad: RailroadId | undefined = $derived(
        this.freeBuildDue?.railroadId ?? (this.builds ? this.selectedRailroad : undefined)
    )

    // Picking a railroad to build for the player hands it over at once unless its controllers
    // are tied.
    selectRailroad(railroadId: RailroadId) {
        if (!this.canAct || !this.buildRailroadOptions.includes(railroadId)) {
            return
        }
        if (this.delegating) {
            const builders = this.gameState.controllers(railroadId)
            if (builders.length === 1) {
                void this.delegateTo(railroadId, builders[0])
                return
            }
        }
        this.buildSelection = selectBuildRailroad(this.buildSelection, railroadId)
    }

    async delegateBuild(builderId: string) {
        const railroadId = this.selectedRailroad
        if (this.canAct && railroadId && this.delegateBuilders.includes(builderId)) {
            await this.delegateTo(railroadId, builderId)
        }
    }

    private async delegateTo(railroadId: RailroadId, builderId: string) {
        await this.applyAction(this.createPlayerAction(DelegateBuild, { railroadId, builderId }))
    }

    async clickLink(linkId: string) {
        if (!this.canAct || !this.linkTargets.includes(linkId)) {
            return
        }
        const due = this.freeBuildDue
        if (due) {
            await this.buildTrack(due.railroadId, [linkId])
            return
        }
        const railroadId = this.selectedRailroad
        if (!railroadId) {
            return
        }
        const first = this.firstLink
        if (first === linkId) {
            this.buildSelection = clearFirstLink(this.buildSelection)
            return
        }
        if (first) {
            await this.buildTrack(railroadId, [first, linkId])
            return
        }
        if (this.doubleStarts.has(linkId)) {
            this.buildSelection = selectFirstLink(this.buildSelection, linkId)
            return
        }
        await this.buildTrack(railroadId, [linkId])
    }

    async buildFirstLinkAlone() {
        const railroadId = this.selectedRailroad
        const first = this.firstLink
        if (this.canAct && railroadId && first) {
            await this.buildTrack(railroadId, [first])
        }
    }

    private async buildTrack(railroadId: RailroadId, linkIds: string[]) {
        await this.applyAction(this.createPlayerAction(BuildTrack, { railroadId, linkIds }))
    }

    async buildWesternBuild(boxId: string) {
        const railroadId = this.selectedRailroad
        if (this.canAct && railroadId && this.westernTargets.includes(boxId)) {
            await this.applyAction(
                this.createPlayerAction(BuildWesternBuild, { railroadId, boxId })
            )
        }
    }

    // The shares a personal Offer Stock may put up, or the most-unsold ones a drawn card allows.
    shareOffers: ShareOffer[] = $derived.by(() => {
        const playerId = this.myPlayerId
        return playerId && this.actingIn(MachineState.OfferingStock)
            ? this.gameState.shareOffers(playerId)
            : []
    })

    async offerShare(railroadId: RailroadId, ownShare: boolean) {
        if (
            this.canAct &&
            this.shareOffers.some(
                (offer) => offer.railroadId === railroadId && offer.ownShare === ownShare
            )
        ) {
            await this.applyAction(this.createPlayerAction(OfferShare, { railroadId, ownShare }))
        }
    }

    bidding = $derived(this.actingIn(MachineState.Bidding))

    auctionView: AuctionView | undefined = $derived.by(() => {
        const auction = this.gameState.auction
        if (!auction) {
            return undefined
        }
        return {
            railroadId: auction.railroadId,
            kind: auction.kind,
            sellerId: auction.sellerId,
            openerId: auction.bidding.auctioneerId,
            minimum: this.gameState.auctionMinimum(),
            seats: auction.bidding.participants,
            currentBidderId: this.gameState.bidding().currentBidderId,
            smallestBid: this.gameState.smallestBid()
        }
    })

    displayName(playerId: string): string {
        return playerId === this.myPlayerId ? 'You' : this.getPlayerName(playerId)
    }

    async placeBid(amount: number) {
        if (this.canAct && this.bidding) {
            await this.applyAction(this.createPlayerAction(PlaceBid, { amount }))
        }
    }

    async passBid() {
        if (this.canAct && this.bidding) {
            await this.applyAction(this.createPlayerAction(PassBid, {}))
        }
    }
}
