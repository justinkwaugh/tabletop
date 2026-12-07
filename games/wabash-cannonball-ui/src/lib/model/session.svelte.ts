import type { AuctionParticipant, GameAction } from '@tabletop/common'
import {
    GameSession,
    undoableStagedSelection,
    type PresentedTransition
} from '@tabletop/frontend-components'
import {
    BuildTrack,
    Capitalize,
    DECISIONS,
    DECISION_STEPS_TO_END,
    Decision,
    Develop,
    EndExpansion,
    Expand,
    HydratedWabashGameState,
    MAX_TRACK_PER_EXPANSION,
    MachineState,
    OPENING_AUCTION_ORDER,
    PassBid,
    PlaceBid,
    ShareAuctionKind,
    availableDecisions,
    buildChoices,
    canExpand,
    buildCost,
    cubesLeft,
    holdsShare,
    developableHexes,
    developmentEffects,
    minimumBid,
    offerableRailroads,
    railroadIncome,
    smallestBid,
    type DevelopmentEffect,
    type HexId,
    type RailroadId,
    type WabashGameState
} from '@tabletop/wabash-cannonball'
import type { BidRange } from '$lib/utils/bidding.js'
import { PickStep } from '$lib/utils/pickFocus.js'
import { isDividends } from '$lib/utils/dividendsView.js'
import { turnDecision } from '$lib/utils/history.js'
import { TurnStageOrder, stageDecision, type TurnSelection } from './selection.js'

type SessionOptions = ConstructorParameters<
    typeof GameSession<WabashGameState, HydratedWabashGameState>
>[0]

export type DecisionView = {
    decision: Decision
    marker: number
    end: number
    available: boolean
}

export type ShareOfferView = {
    railroadId: RailroadId
    minimum: number
}

export type ExpandChoiceView = {
    railroadId: RailroadId
    treasury: number
    cubesLeft: number
}

export type BuildTarget = {
    hexId: HexId
    cost: number
}

export type DevelopTarget = {
    hexId: HexId
    effects: DevelopmentEffect[]
}

export type ExpansionView = {
    railroadId: RailroadId
    tracksLeft: number
    treasury: number
    income: number
}

export type HighBid = { playerId: string; amount: number }

export type AuctionView = {
    kind: ShareAuctionKind
    railroadId: RailroadId
    openerId: string | undefined
    high: HighBid | undefined
    seats: AuctionParticipant[]
    currentBidderId: string | undefined
    smallestBid: number
    upNext: RailroadId[]
}

// The highest bid made so far and who made it, if anyone has bid.
function highBid(seats: readonly AuctionParticipant[]): HighBid | undefined {
    let high: HighBid | undefined
    for (const seat of seats) {
        if (seat.bid !== undefined && (!high || seat.bid > high.amount)) {
            high = { playerId: seat.playerId, amount: seat.bid }
        }
    }
    return high
}

export enum LedgerMark {
    Auctioned = 'Auctioned',
    Selectable = 'Selectable',
    Building = 'Building'
}

export class WabashGameSession extends GameSession<WabashGameState, HydratedWabashGameState> {
    private turnSelection: TurnSelection = $state({})

    constructor(options: SessionOptions) {
        super(options)
        this.localSelections.register(
            undoableStagedSelection(
                TurnStageOrder,
                () => this.turnSelection,
                (selection) => (this.turnSelection = selection)
            )
        )
    }

    myPlayerId = $derived(this.myPlayer?.id)

    // Whose step it is decides which panel shows, and it stays up while a save is in flight. A
    // finished or called game has no step left, even in a hotseat game where every turn is yours.
    private myStep = $derived(
        this.isMyTurn &&
            !this.isViewingHistory &&
            !this.gameState.result &&
            this.gameCall === undefined
    )

    // The platform drops an action applied while a save is in flight, so no control is offered
    // and no choice is staged until it lands.
    canAct = $derived(this.myStep && !this.busy)

    private actingIn(state: MachineState): boolean {
        return this.myStep && this.gameState.machineState === state
    }

    playerInitial(playerId: string): string {
        return this.getPlayerName(playerId).charAt(0).toUpperCase()
    }

    choosingDecision = $derived(this.actingIn(MachineState.ChoosingDecision))
    bidding = $derived(this.actingIn(MachineState.ShareBidding))
    expanding = $derived(this.actingIn(MachineState.Expanding))

    // Every Decision with its marker, whoever is acting; only the acting player may choose one.
    decisions: DecisionView[] = $derived.by(() => {
        const markers = this.gameState.decisions
        const available = availableDecisions(markers)
        return DECISIONS.map((decision) => ({
            decision,
            marker: markers[decision],
            end: DECISION_STEPS_TO_END[decision],
            available: available.includes(decision)
        }))
    })

    stagedDecision: Decision | undefined = $derived(
        this.choosingDecision ? this.turnSelection.decision?.value : undefined
    )
    // The payout last continued from, by its action's id and place. An Undo back past it forgets
    // it, so a payout undone and paid again shows again (a system action's id is drawn from the
    // game's seed, so the payout paid again can carry the same id).
    private dividendsSeen: { id: string; index: number } | undefined = $state()

    // The latest payout, General Dividends or a Chicago Dividend, to show until the viewer
    // continues: one paid since the viewer last acted, not yet continued from, outside History
    // View. A table opened later shows it once too, so a payout is never missed.
    pendingDividends: GameAction | undefined = $derived.by(() => {
        if (this.isViewingHistory) return undefined
        let latest: GameAction | undefined
        for (const action of this.actions) {
            if (!isDividends(action) || action.index === undefined) continue
            if (latest?.index === undefined || action.index > latest.index) latest = action
        }
        const index = latest?.index
        if (!latest || index === undefined || latest.id === this.dividendsSeen?.id) {
            return undefined
        }
        const me = this.myPlayerId
        const actedSince =
            me !== undefined &&
            this.actions.some((action) => action.playerId === me && (action.index ?? -1) > index)
        return actedSince ? undefined : latest
    })

    continueFromDividends() {
        const pending = this.pendingDividends
        if (pending?.index !== undefined) {
            this.dividendsSeen = { id: pending.id, index: pending.index }
        }
    }

    // Choosing a Decision with none staged yet: the table asks for one.
    pickingDecision = $derived(this.choosingDecision && this.stagedDecision === undefined)

    // The Decision Action your own Undo takes back, and where it stood in the history, until a
    // state other than an Undo's is presented: a hosted Undo presents twice (at once, then as the
    // server returns it), and a local one after the Undo call returns. Every Undo replaces it.
    private undoing: { decision: Decision; index: number } | undefined

    override willUndo(action: GameAction): void {
        const decision = turnDecision(action)
        this.undoing =
            decision !== undefined && action.index !== undefined
                ? { decision, index: action.index }
                : undefined
    }

    // Undoing a Decision's Action returns to that Decision's choices, staged again by hand: a
    // second Undo pops it back to Pick an Action. Not when the view passes to another seat.
    override beforeNewState({ kind }: PresentedTransition): void {
        if (kind !== 'undo') {
            this.undoing = undefined
            return
        }
        const incoming = this.incomingGameState
        const seen = this.dividendsSeen
        if (incoming && seen && incoming.actionCount <= seen.index) this.dividendsSeen = undefined
        const undoing = this.undoing
        if (
            incoming &&
            undoing &&
            undoing.index === incoming.actionCount &&
            !this.isViewingAsNonActivePlayer
        ) {
            this.turnSelection = stageDecision({}, undoing.decision)
        }
    }

    // The Decision in play for the whole table: the one staged, or the one whose Action is still
    // running, an Expansion building track or a Capitalization's auction.
    activeDecision: Decision | undefined = $derived(
        this.stagedDecision ??
            (this.gameState.expansion
                ? Decision.Expansion
                : this.gameState.shareAuction?.kind === ShareAuctionKind.Capitalization
                  ? Decision.Capitalization
                  : undefined)
    )

    chooseDecision(decision: Decision) {
        const view = this.decisions.find((candidate) => candidate.decision === decision)
        if (this.canAct && this.choosingDecision && view?.available) {
            // Choosing goes on from a payout still showing, so it never sits over the prompt.
            this.continueFromDividends()
            this.turnSelection = stageDecision(this.turnSelection, decision)
        }
    }

    shareOffers: ShareOfferView[] = $derived.by(() => {
        if (this.stagedDecision !== Decision.Capitalization) {
            return []
        }
        return offerableRailroads(this.gameState).map((railroadId) => ({
            railroadId,
            minimum: minimumBid(this.gameState, railroadId)
        }))
    })

    async capitalize(railroadId?: RailroadId) {
        if (!this.canAct || this.stagedDecision !== Decision.Capitalization) {
            return
        }
        if (railroadId === undefined) {
            await this.applyAction(this.createPlayerAction(Capitalize, {}))
            return
        }
        if (this.shareOffers.some((offer) => offer.railroadId === railroadId)) {
            await this.applyAction(this.createPlayerAction(Capitalize, { railroadId }))
        }
    }

    developTargets: DevelopTarget[] = $derived.by(() => {
        if (!this.canAct || this.stagedDecision !== Decision.Development) {
            return []
        }
        return developableHexes(this.gameState).map((hexId) => ({
            hexId,
            effects: developmentEffects(this.gameState, hexId)
        }))
    })

    async develop(hexId?: HexId) {
        if (!this.canAct || this.stagedDecision !== Decision.Development) {
            return
        }
        if (hexId === undefined) {
            await this.applyAction(this.createPlayerAction(Develop, {}))
            return
        }
        if (this.developTargets.some((target) => target.hexId === hexId)) {
            await this.applyAction(this.createPlayerAction(Develop, { hexId }))
        }
    }

    expandChoices: ExpandChoiceView[] = $derived.by(() => {
        const playerId = this.myPlayerId
        if (this.stagedDecision !== Decision.Expansion || !playerId) {
            return []
        }
        // A railroad the player holds that could lay a track now: one with no track left, or no
        // hex it can reach and pay for, is not offered (Build nothing always is).
        return this.gameState.railroads
            .filter((railroad) => holdsShare(railroad, playerId))
            .filter((railroad) => canExpand(this.gameState, railroad.id))
            .map((railroad) => ({
                railroadId: railroad.id,
                treasury: railroad.treasury,
                cubesLeft: cubesLeft(railroad)
            }))
    })

    async expand(railroadId?: RailroadId) {
        if (!this.canAct || this.stagedDecision !== Decision.Expansion) {
            return
        }
        if (railroadId === undefined) {
            await this.applyAction(this.createPlayerAction(Expand, {}))
            return
        }
        if (this.expandChoices.some((choice) => choice.railroadId === railroadId)) {
            await this.applyAction(this.createPlayerAction(Expand, { railroadId }))
        }
    }

    expansion: ExpansionView | undefined = $derived.by(() => {
        const expansion = this.gameState.expansion
        if (!this.expanding || !expansion) {
            return undefined
        }
        const railroad = this.gameState.railroad(expansion.railroadId)
        return {
            railroadId: expansion.railroadId,
            tracksLeft: MAX_TRACK_PER_EXPANSION - expansion.built.length,
            treasury: railroad.treasury,
            income: railroadIncome(this.gameState, expansion.railroadId)
        }
    })

    buildTargets: BuildTarget[] = $derived.by(() => {
        const expansion = this.gameState.expansion
        if (!this.canAct || !this.expanding || !expansion) {
            return []
        }
        const railroadId = expansion.railroadId
        return buildChoices(this.gameState, railroadId, expansion.built.length).map((hexId) => ({
            hexId,
            cost: buildCost(this.gameState, railroadId, hexId)
        }))
    })

    // The map step the acting player is in, building track or developing a hex, kept through a
    // save in flight; and the hexes they may pick in it now, none while a save is in flight.
    pickStep: PickStep | undefined = $derived(
        this.expanding
            ? PickStep.Build
            : this.stagedDecision === Decision.Development
              ? PickStep.Develop
              : undefined
    )

    picks: HexId[] = $derived(
        [...this.buildTargets, ...this.developTargets].map((target) => target.hexId)
    )

    async buildTrack(hexId: HexId) {
        if (this.buildTargets.some((target) => target.hexId === hexId)) {
            await this.applyAction(this.createPlayerAction(BuildTrack, { hexId }))
        }
    }

    async endExpansion() {
        if (this.canAct && this.expanding) {
            await this.applyAction(this.createPlayerAction(EndExpansion, {}))
        }
    }

    auction: AuctionView | undefined = $derived.by(() => {
        const auction = this.gameState.shareAuction
        if (!auction) {
            return undefined
        }
        return {
            kind: auction.kind,
            railroadId: auction.railroadId,
            openerId: auction.bidding.auctioneerId,
            high: highBid(auction.bidding.participants),
            seats: auction.bidding.participants,
            currentBidderId: this.gameState.bidding().currentBidderId,
            smallestBid: smallestBid(this.gameState),
            upNext: this.openingsAfter(auction.kind, auction.railroadId)
        }
    })

    private openingsAfter(kind: ShareAuctionKind, railroadId: RailroadId): RailroadId[] {
        if (kind !== ShareAuctionKind.Initial) {
            return []
        }
        return OPENING_AUCTION_ORDER.slice(OPENING_AUCTION_ORDER.indexOf(railroadId) + 1)
    }

    // The bidder's stepper runs from the smallest bid to their cash.
    bidRange: BidRange | undefined = $derived.by(() => {
        const auction = this.auction
        const playerId = this.myPlayerId
        if (!this.bidding || !auction || !playerId) {
            return undefined
        }
        return {
            lowest: auction.smallestBid,
            highest: this.gameState.getPlayerState(playerId).cash
        }
    })

    async placeBid(amount: number) {
        const range = this.bidRange
        if (this.canAct && range && amount >= range.lowest && amount <= range.highest) {
            await this.applyAction(this.createPlayerAction(PlaceBid, { amount }))
        }
    }

    async passBid() {
        if (this.canAct && this.bidding) {
            await this.applyAction(this.createPlayerAction(PassBid, {}))
        }
    }

    ledgerMarks: ReadonlyMap<RailroadId, LedgerMark> = $derived.by(() => {
        const marks = new Map<RailroadId, LedgerMark>()
        for (const offer of this.shareOffers) marks.set(offer.railroadId, LedgerMark.Selectable)
        for (const choice of this.expandChoices) {
            marks.set(choice.railroadId, LedgerMark.Selectable)
        }
        const building = this.expansion?.railroadId
        if (building) marks.set(building, LedgerMark.Building)
        const auctioned = this.gameState.shareAuction?.railroadId
        if (auctioned) marks.set(auctioned, LedgerMark.Auctioned)
        return marks
    })
}
