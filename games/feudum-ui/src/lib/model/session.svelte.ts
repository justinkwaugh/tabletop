import { prefersReducedMotion } from 'svelte/motion'
import { tick } from 'svelte'
import type { GuildId } from '@tabletop/feudum'
import { BoardAnimator } from '$lib/animators/boardAnimator.svelte.js'
import { isDawnStep, type BoardChange, type StandingSteps } from '$lib/animators/boardPlan.js'
import { StepRings } from '$lib/animators/stepRings.svelte.js'
import { StepSkip } from '$lib/animators/stepSkip.svelte.js'
import { FlightAnimator } from '$lib/animators/flightAnimator.svelte.js'
import { GuildSlider } from '$lib/animators/guildSlider.svelte.js'
import { LeavingAnimator } from '$lib/animators/leavingAnimator.js'
import { HandAnimator } from '$lib/animators/handAnimator.svelte.js'
import { CardEndAnimator, CardRestSeconds } from '$lib/animators/cardEndAnimator.svelte.js'
import { CardGlide } from '$lib/animators/cardGlide.js'
import { DrawnWrits } from '$lib/animators/drawnWrits.svelte.js'
import { HarvestTable, SplitStandsSeconds } from '$lib/animators/harvestTable.svelte.js'
import {
    reeveLandsAt,
    withTheWalk,
    type DieRoll,
    type FlightChange,
    type FlightPlan
} from '$lib/animators/flightPlan.js'
import { PanelTallyAnimator } from '$lib/animators/panelTallyAnimator.svelte.js'
import { tallyThePlate, type PlateTally } from '$lib/animators/plateTallies.js'
import { PlateTallyAnimator } from '$lib/animators/plateTallyAnimator.svelte.js'
import { PouchAnimator } from '$lib/animators/pouchAnimator.svelte.js'
import { StepRunAnimator } from '$lib/animators/stepRunAnimator.svelte.js'
import { stepBackRoad, stepsOnRoad } from '$lib/animators/stepRunPaths.js'
import { TaxScrollAnimator } from '$lib/animators/taxScrollAnimator.svelte.js'
import { taxScrollOf, type TaxScroll } from './taxScroll.js'
import { HistoryLog } from '$lib/model/historyLog.svelte.js'
import { Moments } from '$lib/model/moments.svelte.js'
import { sentUndoPreview, stagedUndoPreview, type UndoPreview } from './undoPreview.js'
import { NextAction } from './nextAction.js'
import { GuildLens } from '$lib/utils/boardGeometry.js'
import { isDecisionPress, turnSeatAt } from '$lib/utils/decisionPress.js'
import {
    gameCallDescription,
    gameCallOf,
    GameStorage,
    latestPlayerUndoTarget,
    type BoundingBox,
    type Color,
    type GameAction
} from '@tabletop/common'
import {
    type AnimationContext,
    ensureDuration,
    GameSession,
    type LocalSelection,
    type PresentedTransition,
    type TransitionStep
} from '@tabletop/frontend-components'
import {
    type ActionCardKind,
    ActionCards,
    ActionType,
    followUpSeat,
    AnswerAttack,
    answerAttackOffer,
    atWillOffers,
    cardTurnSeat,
    type Character,
    ChooseFavours,
    ChooseStartingGoods,
    discardWritOffers,
    dummyRowColour,
    type FeudumProjectedState,
    FinaliseHand,
    type Good,
    Goods,
    type GuildRank,
    handSelectionGroup,
    HandSize,
    type HydratedFeudumGameState,
    type KingdomCharter,
    isAdvanceTurn,
    isBeginDawn,
    isChooseStartingGoods,
    isCollectLandscapes,
    isGuildAction,
    isRollProgressDie,
    isScoreGame,
    type Epoch,
    LastEpoch,
    sunray,
    isChooseFavours,
    isMigrate,
    isMove,
    isNourish,
    isPlaceStartingPawn,
    MachineState,
    type PawnNumber,
    PlaceStartingPawn,
    type PouchGood,
    previewFinaliseHand,
    reasonPouchRefused,
    reasonStartingGoodRefused,
    reasonStartingGoodsRefused,
    reasonStartingPawnRefused,
    setupSeat,
    ReclaimImmunitySeal,
    reclaimImmunitySealOffers,
    type ScoreGame,
    type SpaceId,
    type StarveRole,
    startingGoodOffers,
    StartingGoodsChosen,
    startingPawnOffers,
    StartingSpaceIds,
    StoreSulfur,
    storeSulfurGroup,
    taxPreview,
    isPlayDefend,
    type TileId,
    type WritId
} from '@tabletop/feudum'
import { describeAction, type ActionLineView } from './actionDescription.js'
import type { PlaceName } from './roundEnd.js'
import { sulfurSplitsOf, type SulfurSplit } from './sulfurSplit.js'
import { attackAnswerOf, LetItGo, royalImmunityChip } from './answerAttack.js'
import { AnswerStarveDraft } from './answerStarveDraft.svelte.js'
import { AtWillDraft, type AtWillContext, type AtWillPanel } from './atWillDraft.svelte.js'
import type { MatView } from './writMat.js'
import { plateCellsOf, type OwnPlateView, type PlateGood } from './ownPlate.js'
import { shortGoods, tilePaysOf, type TilePayment, type TilePays } from './tileCover.js'
import { isPickable, sizedOffer, type BoardChrome } from './boardChrome.js'
import { askedGrown, askedNowhere, type ReeveBoard } from './reeveGrown.js'
import { DawnTally, type DawnTableView } from './dawnTally.svelte.js'
import {
    endCountedOf,
    pressedColumns,
    stageShown,
    type EndCounted,
    type StageShown,
    type TurnedCharter
} from './endShows.js'
import { EndRun, planEndRun, TurnSeconds, type EndStop } from './endRun.svelte.js'
import {
    dawnEndTable,
    runEndTable,
    wholeEndTable,
    type EndPurse,
    type EndTableView,
    type PressedColumn
} from './endTable.js'
import { endWords } from './endWords.js'
import type { StageTab } from './stageTabs.js'
import type { TableShown } from './stageView.js'
import { ViewSlideSeconds, type DawnView } from './dawnView.js'
import { chipLayout } from './chipLayout.js'
import type { ToBeat } from './clearView.js'
import { CostTabHeight } from './costTab.js'
import type { OwedTabRoom } from './payPlace.js'
import {
    ChipHeight,
    ChipPixels,
    chipSizesAt,
    PlainScale,
    PlainSizes,
    PressPixels,
    type ChipSizes
} from './chipSize.js'
import { HaulPlacer } from '$lib/animators/haulPlacer.svelte.js'
import { haulGrounds, haulOffer } from './haulTabs.js'
import { unionOfBoxes, type ViewRoom } from './packedChips.js'
import { asksPilfer } from './pilferChips.js'
import { standingOf } from './shownPieces.js'
import { PhonePixel } from './pilferPlaces.js'
import { spaceFaceOf, stackFaceOf } from './placeFaces.js'
import { ChipRise, chipsClear, packedOffer } from './spaceChips.js'
import { RefusedPress } from './refusedPress.svelte.js'
import type { PopupRoom } from './popupPlacement.js'
import { pickFrameOf, pickPlaceOf, type MeetingFrame, type PickFrame } from './pickFrame.js'
import { sidesIn, type GuildSides, type GuildSlide } from './guildSlide.js'
import { pawnsOnMap } from './heldMap.js'
import { seatsAhead } from './leaders.js'
import { litBoxes, litTargets, meetingBoxes, type LitBox } from './litBoxes.js'
import {
    drawnPick,
    sizedAsk,
    type AnswerPlace,
    type BoardAnswer,
    type BoardAsk,
    type BoardFight,
    type BoardStarveSend,
    type DrawnPick,
    type CommitRow,
    type FightPlace,
    type TallyCorner
} from './fightBoard.js'
import { StarveArt } from './fightTabs.js'
import { fightTallyOf, NoExtras } from './fightTally.js'
import { PhoneLayout } from './phoneLayout.svelte.js'
import type { CommitChoiceRow } from './commitAttackDraft.svelte.js'
import {
    chipOf,
    deriveBoardOffer,
    harvestPick,
    litAlone,
    NoBoardOffer,
    offerOfPick,
    markerTarget,
    pawnTarget,
    sealTarget,
    pieceTarget,
    reeveTarget,
    roleOf,
    spaceTarget,
    walkingOffer,
    type BoardOffer,
    type BoardTarget
} from './boardOffer.js'
import { actedOn, walkersOf, walksOf } from './actedOn.js'
import { CommitAttackDraft, type CommitPanel } from './commitAttackDraft.svelte.js'
import { primaryLabel, sendsOnPress } from './confirmingSend.js'
import type { GlowSource } from './edgeGlows.js'
import { draftChoice } from './deciderDraft.svelte.js'
import { DiscDraft, type DiscPanel } from './discDraft.svelte.js'
import { rankedDie } from './guildDie.js'
import { FavoursDraft } from './favoursDraft.svelte.js'
import { HandDraft, handDraftKey } from './handDraft.svelte.js'
import { charterLadderOf, kingdomCharterOf, type SeatLadder } from './charterLadder.js'
import { squareAround } from './boxes.js'
import { RoundRingReach, SpaceCentres } from '$lib/utils/boardGeometry.js'
import { GuildDraft, type GuildContext, type GuildPanel } from './guildDraft.svelte.js'
import {
    KeepWritsDraft,
    type FanWrit,
    type OverWrit,
    type WritFanView
} from './keepWritsDraft.svelte.js'
import { LandscapesDraft, type CollectStep } from './landscapesDraft.svelte.js'
import { MoveDraft, type MoveContext, type MovePanel } from './moveDraft.svelte.js'
import { NourishDraft, type Feed, type NourishPanel } from './nourishDraft.svelte.js'
import { AskSize, askStandsIn, type AskGround, type AskGroup } from './askTabs.js'
import { collectGround, type CollectGround } from './collectChips.js'
import { feedGround, type FeedGround } from './feedTabs.js'
import { CollectTable } from '$lib/animators/collectTable.svelte.js'
import { FeedTable } from '$lib/animators/feedTable.svelte.js'
import { onceCome, type TableView } from '$lib/utils/tableView.js'
import { pressHandCard, pressSulfur, saltpeterCard, type PouchHoldings } from './handPicks.js'
import type { BottomHandView, HandRefusal } from './bottomHand.js'
import { StartingGoodsDraft, type SulfurDestination } from './startingGoodsDraft.svelte.js'
import { StartingPawnDraft } from './startingPawnDraft.svelte.js'
import { StepMarking } from './stepMarking.svelte.js'
import { stepPicture, stepWords, type StepPicture, type StepShown } from './stepShown.js'
import {
    spaceLabel,
    type FlowPick,
    type FlowPlay,
    type FlowPopup,
    type PanelChoice
} from './cardFlows.js'
import type { TurnContext } from './cardModes.js'
import { TableLayers } from './tableLayers.svelte.js'
import { NoPlateChanges, type PlateChanges } from './tradeOnPlate.js'
import { TurnDraft, type TurnPanel } from './turnDraft.svelte.js'
import {
    playsACard,
    answersVoyage,
    slotCardsOf,
    turnCardsOf,
    watchedSlotAfter,
    watchedSlotOf,
    type PlayedControls,
    type SlotCard,
    type TableSlot,
    type WatchedSlot
} from './playedSlot.js'
import { withWatchedFight } from './watchedFight.js'
import { actionPanelOf, cardFace, type ActionPanelView } from './actionPanel.js'
import { dummyPaint, seatPaint, type SeatPaint } from './seatPaint.js'
import {
    countedSupply,
    seatPanelOf,
    seatPouchOf,
    withCardEnded,
    type SeatPanelView
} from './seatPanel.js'
import { gameEndOf, type GameEndView } from './gameEnd.js'
import { deckNoteOf, watchingPanelOf, type WatchingPanel } from './watching.js'
import { firstActiveSeat, passesWithTheTurn, seatThatLooks } from './whoLooks.js'
import { writName } from './writLabels.js'
import { writMost } from './writsOverPlace.js'
import { RaisedSizes } from './matLayout.js'
import { DeckWidth } from '$lib/animators/writDeck.js'
import {
    OffTurnDiscardDraft,
    type OffTurnDiscardContext,
    type WritsPress
} from './offTurnDiscardDraft.svelte.js'

export interface PrimaryButton {
    readonly label: string
    readonly enabled: boolean
    readonly note?: string
}

export interface StartingGoodsPanel {
    readonly deciderId: string
    readonly deciding: boolean
    readonly goods: readonly {
        readonly good: Good
        readonly picked: boolean
        readonly refusal?: string
        readonly spent?: true
    }[]
    readonly sulfurTo?: SulfurDestination
    readonly primary?: PrimaryButton
}

export interface StartingPawnPanel {
    readonly deciderId: string
    readonly deciding: boolean
    readonly characters: readonly {
        readonly character: Character
        /** R-4.5 */
        readonly rank?: GuildRank
        readonly picked: boolean
    }[]
    readonly pickedSpace?: SpaceId
    readonly asksCharacter: boolean
}

/** R-3.1-H1 No other seat sees the pouch good yet. */
export interface HandSet {
    readonly cards: readonly ActionCardKind[]
    readonly pouchGood?: PouchGood
}

export interface HandDrafting {
    readonly picked: readonly ActionCardKind[]
    /** R-3.3 */
    readonly pouchGood?: PouchGood
    readonly holds: PouchHoldings
    /** R-3.1, R-3.3 */
    readonly complete: boolean
}

export interface HandPanel {
    readonly drafting?: HandDrafting
    readonly set?: HandSet
    /** R-3.1-H1 */
    readonly waitingOn?: readonly string[]
}

export type FollowUpDraft = 'atWill' | 'keepWrits' | 'favours' | 'commitAttack' | 'disc'

const CardFollowUps: readonly FollowUpDraft[] = ['keepWrits', 'favours', 'commitAttack', 'disc']

type SessionOptions = ConstructorParameters<
    typeof GameSession<FeudumProjectedState, HydratedFeudumGameState>
>[0]

const writsAt = (fan: WritFanView | undefined, at: FanWrit['at']): readonly FanWrit[] =>
    fan?.writs.filter((writ) => writ.at === at) ?? []

const ChipScaleMatch = 0.005

/** R-6.2 */
interface Ending {
    readonly view: GameEndView
    readonly turns: readonly string[]
    readonly counted: EndCounted
}

type SeatStanding = Pick<SeatPanelView['ribbon'], 'score' | 'leading' | 'won'>

/** In ms: a slide, and as late as its frames may be. */
const LongestSlideMs = ViewSlideSeconds * 1000 + 1000

export class FeudumGameSession extends GameSession<FeudumProjectedState, HydratedFeudumGameState> {
    /** One seat's view, or every seat's in Host View (docs/hidden-information.md). */
    readonly protectedView: boolean
    /** Every reader of it asks here, not the platform's `myPlayer`. */
    myPlayerId: string | undefined = $derived(
        seatThatLooks(this, () => this.actionTarget.state.activePlayerIds)
    )

    readonly paintOf = (playerId: string): SeatPaint =>
        seatPaint(this.colors, playerId, this.getPlayerName(playerId))
    /** R-1.4-H1 One no seat is displayed in. */
    readonly colourPaintOf = (colour: Color): SeatPaint =>
        dummyPaint(this.colors, this.gameState, colour)
    /** A viewer's preferred colour may swap it. */
    readonly colourOf = (playerId: string): Color => this.colors.getPlayerColor(playerId)

    private readonly reading = (guild: GuildId) => this.layers.guildRead === guild
    readonly guildSlider = new GuildSlider()
    readonly haulTabs = new HaulPlacer()
    readonly stepSkip = new StepSkip()
    readonly stepRings = new StepRings()
    private dawnView: DawnView | undefined
    /** R-4.12 */
    private readonly dawnTally = new DawnTally()
    /** R-6.1 */
    private beforeLastDawn: Readonly<Record<string, number>> | undefined = $state.raw()
    /** R-6.2 */
    private readonly endRun = new EndRun()
    private endComing:
        | { readonly state: HydratedFeudumGameState; readonly actions: readonly GameAction[] }
        | undefined = $state.raw()
    private ending: Ending | undefined = $derived.by(() => {
        const shown = this.endRun.over
            ? { state: this.gameState, actions: this.actions }
            : undefined
        const from = this.endComing ?? shown
        const view = from && gameEndOf(from.actions)
        const counted = from && endCountedOf(from.actions, from.state, this.colourOf)
        const turns = counted?.record.sheet.map(({ playerId }) => playerId)
        return view && counted && turns && { view, turns, counted }
    })
    private stageOnMap: StageShown | undefined = $state.raw()
    /** R-6.2 */
    private columnPressed: PressedColumn | undefined = $state.raw()
    private columnSeen: TableShown | undefined = $state.raw()
    readonly boardAnimator: BoardAnimator = new BoardAnimator(
        undefined,
        (piece) => this.flightAnimator.carrier(piece),
        this.reading,
        this.guildSlider.standOf,
        {
            table: () => {
                const view = this.dawnView?.along()
                return {
                    scale: this.dawnView?.shownScale() ?? this.boardScale,
                    phone: this.layout.phone,
                    sideways: this.layout.sideways,
                    ...(view ? { view } : {}),
                    standOf: this.guildSlider.standOf,
                    startsAt: this.stepRings.secondsLeft,
                    beside: (corner) => {
                        const beside = this.dawnView?.alongTheTable(corner)
                        return {
                            scale: beside?.scale ?? this.boardScale,
                            phone: this.layout.phone,
                            sideways: this.layout.sideways,
                            ...(beside?.view ? { view: beside.view } : {}),
                            ...(beside?.covered ? { covered: beside.covered } : {})
                        }
                    }
                }
            },
            slideTo: (corner, scale) => {
                if (!this.stepSkip.ended) {
                    this.dawnView?.slideTo(corner, scale)
                }
            },
            rings: this.stepRings,
            tally: this.dawnTally
        },
        (walk) => this.dawnView?.goWith(walk)
    )
    readonly flightAnimator: FlightAnimator = new FlightAnimator(
        undefined,
        (piece) => this.boardAnimator.takeResting(piece),
        this.reading,
        this.guildSlider.standOf,
        () =>
            Math.max(
                writMost(this.layout.hold),
                RaisedSizes[this.layout.phone ? 'phone' : 'desk'].raised
            ),
        () => (this.layout.phone ? DeckWidth.phone : DeckWidth.desk)
    )
    readonly drawnWrits = new DrawnWrits(
        () => writsAt(this.writFan, 'kept').map(({ writId }) => writId),
        () => this.layout.reducedMotion
    )
    /** R-3.11 */
    readonly harvestTable = new HarvestTable()
    readonly plateTallies = new PlateTallyAnimator()
    private readonly panelTallies = new PanelTallyAnimator()
    readonly pouchAnimator = new PouchAnimator()
    readonly stepRun = new StepRunAnimator()
    readonly taxScrollAnimator = new TaxScrollAnimator()
    readonly leavingAnimator = new LeavingAnimator()
    readonly handAnimator = new HandAnimator()
    readonly cardGlide = new CardGlide({
        slot: () => this.playedSlot,
        reducedMotion: () => this.layout.reducedMotion
    })
    readonly cardEnds = new CardEndAnimator()
    private readonly nextAction: NextAction
    popupRoom: PopupRoom | undefined = $state(undefined)
    private replayed: GameAction[] = []
    private shownNow: readonly GameAction[] = $state.raw([])
    /** A card played and done in one change never stands in a shown state. */
    private watchedNow: { readonly slot: WatchedSlot | undefined } | undefined =
        $state.raw(undefined)
    /** R-4.8 */
    private fightOver = $state.raw(false)
    readonly historyLog = new HistoryLog(this)
    readonly moments = new Moments(this)
    readonly stepMarking = new StepMarking(this)

    readonly startingGoods = new StartingGoodsDraft(
        () => startingGoodOffers(this.gameState),
        () => this.decision
    )
    readonly startingPawn = new StartingPawnDraft(() => this.decision)
    readonly hand = new HandDraft(() => this.handKey)
    /** docs/hidden-information.md: whose eyes the table is drawn for, a seat's or Host View's. */
    viewer: string | undefined = $derived(this.isViewingHost ? 'host' : this.myPlayerId)
    readonly layers = new TableLayers(
        () => this.pickFrame,
        () => this.viewer
    )
    readonly turn = new TurnDraft(
        () => this.turnContext,
        () => {
            this.move.clear()
            this.guild.clear()
            this.atWill.clear()
        },
        (action, context, input) => {
            if (action === ActionType.Move) {
                return this.move.lightsOpening({ ...context, input })
            }
            return action === ActionType.GuildAction || action === ActionType.Feast
                ? this.guild.lightsOpening({ ...context, input, cardManual: false })
                : []
        },
        () => this.decision
    )
    readonly move = new MoveDraft(
        () => this.moveContext,
        () => this.decision
    )
    readonly guild = new GuildDraft(
        () => this.guildContext,
        () => this.decision
    )
    readonly keepWrits = new KeepWritsDraft(
        () => this.deciding(ActionType.KeepWrits),
        () => this.decision
    )
    readonly favours = new FavoursDraft(
        () => this.deciding(ActionType.ChooseFavours),
        () => this.decision
    )
    readonly commitAttack = new CommitAttackDraft(
        () => this.deciding(ActionType.CommitAttack),
        () => this.decision
    )
    readonly answerStarve = new AnswerStarveDraft(
        () => this.deciding(ActionType.AnswerStarve),
        () => this.decision
    )
    readonly nourish = new NourishDraft(
        () => this.deciding(ActionType.Nourish),
        () => this.decision
    )
    readonly feedTable = new FeedTable({
        draft: this.nourish,
        flights: this.flightAnimator,
        tallies: this.plateTallies,
        playerId: () => this.myPlayerId,
        state: () => this.gameState,
        decision: () => this.decision
    })
    readonly landscapes = new LandscapesDraft(
        () => (this.dawnTally.holds ? undefined : this.deciding(ActionType.CollectLandscapes)),
        () => this.decision
    )
    readonly collectTable = new CollectTable({
        draft: this.landscapes,
        flights: this.flightAnimator,
        tallies: this.plateTallies,
        playerId: () => this.myPlayerId,
        state: () => this.gameState,
        decision: () => this.decision
    })
    readonly disc = new DiscDraft(
        () => this.deciding(ActionType.PlaceDisc),
        () => this.decision
    )
    readonly atWill = new AtWillDraft(
        () => this.atWillContext,
        () => this.decision
    )
    readonly offTurnDiscard = new OffTurnDiscardDraft(
        () => this.offTurnDiscardContext,
        () => this.screenTurn
    )

    /** The drafts in the order Undo asks them: it takes back the first pick it finds here. */
    private readonly undoOrder: readonly { readonly localSelection: LocalSelection }[] = [
        this.offTurnDiscard,
        this.atWill,
        this.disc,
        this.landscapes,
        this.nourish,
        this.answerStarve,
        this.commitAttack,
        this.favours,
        this.keepWrits,
        this.guild,
        this.move,
        this.startingGoods,
        this.startingPawn,
        this.turn,
        this.hand
    ]

    private handKey: string | undefined = $derived(
        this.isViewingHistory ? undefined : handDraftKey(this.gameState, this.myPlayerId)
    )

    private decision: string | undefined = $derived.by(() => {
        const me = this.myPlayerId
        if (this.isViewingHistory || !me) {
            return undefined
        }
        const { machineState, activePlayerIds } = this.gameState
        const sent = this.actions.findLast(({ playerId }) => playerId === me)?.id
        return `${me}:${machineState}:${activePlayerIds.includes(me)}:${sent}`
    })

    private screenTurn: string | undefined = $derived(
        this.isViewingHistory
            ? undefined
            : `${this.myPlayerId}:${this.gameState.turnManager.currentTurn()?.start}`
    )

    private sentIn: string | undefined = $state.raw(undefined)
    /** R-4.7 */
    private reeveLanded = $state(false)
    cardSent: boolean = $derived(this.sentIn !== undefined && this.sentIn === this.decision)
    private playSentIn: string | undefined = $state.raw(undefined)

    private stepsWithoutAction = $state.raw(false)
    /**
     * R-3.11 While a Harvest's goods stand in their popup or are dealt into it, the view turns to
     * them.
     */
    piecesFly: boolean = $derived(
        !this.harvestTable.stands &&
            (this.cardSent || (this.updatingVisibleState && !this.stepsWithoutAction))
    )

    constructor(options: SessionOptions) {
        super(options)
        this.protectedView = options.hostPerspective !== undefined
        this.nextAction = new NextAction(options.notificationService, this.game.id, () => {
            if (this.nextWaits) {
                this.endRest()
            }
            if (this.nextWaits && this.endRun.plays) {
                this.endSteps()
            }
        })
        for (const draft of this.undoOrder) {
            this.localSelections.register(
                draft === this.move
                    ? { ...this.move.localSelection, undo: () => this.undoMovePress() }
                    : draft === this.nourish
                      ? this.undoneBy(this.feedTable)
                      : draft === this.landscapes
                        ? this.undoneBy(this.collectTable)
                        : draft.localSelection
            )
        }
    }

    private undoMovePress(): boolean {
        const onItsWay = this.stepRun.walks
        this.stepRun.settle()
        const { move } = this
        const taken = move.lastSteps
        const offer = this.boardOffer
        const undone = move.localSelection.undo()
        const road =
            undone &&
            taken &&
            !onItsWay &&
            stepBackRoad(this.gameState, offer, this.boardOffer, taken)
        if (road) {
            this.stepRun.play({
                way: 'back',
                piece: pieceTarget(taken.piece),
                ...road,
                offer,
                stands: this.draftStands()
            })
        }
        return undone
    }

    private draftStands(): () => boolean {
        const { move } = this
        const { selection } = move
        return () => move.selection === selection && !this.isViewingHistory
    }

    endWalk(): boolean {
        const { walks } = this.stepRun
        this.stepRun.settle()
        return walks
    }

    private pressStep(press: () => void) {
        if (this.endWalk()) {
            return
        }
        const { move } = this
        const before = this.boardOffer
        const stood = this.walkedNow
        press()
        const trail = move.pick?.trail ?? []
        const steps = trail.slice(stood.steps)
        this.lastPress = undefined
        const [first] = steps
        if (!first) {
            return
        }
        if (move.sendsNow) {
            this.lastPress = stood
            return
        }
        const offer = walkingOffer(
            this.boardOffer,
            steps.length,
            asksPilfer(this.boardOffer) ? 'pilfer' : 'steps'
        )
        const road = stepsOnRoad(this.gameState, before, offer, trail, steps.length)
        if (road) {
            const piece = pieceTarget(first.piece)
            this.dawnView?.leaveWalk()
            this.stepRun.play({
                way: 'on',
                piece,
                ...road,
                offer,
                stands: this.draftStands(),
                goesBy: (walk) => this.dawnView?.goWith({ piece, ...walk })
            })
        }
    }

    private lastPress: StandingSteps | undefined

    /** R-3.7.1 */
    private moveSent:
        | {
              readonly id: string
              readonly from: number
              readonly stood: StandingSteps
              readonly draft: StandingSteps
          }
        | undefined = $state.raw(undefined)
    private moveRefused = $state.raw(false)
    /** R-3.7.1 A Move this screen didn't send, such as a Redo's, plays whole from the State. */
    private playsWhole = $state.raw(false)

    private get walkedNow(): StandingSteps {
        const { trail = [] } = this.move.pick ?? {}
        return standingOf(this.boardOffer, trail.length)
    }

    private standing: StandingSteps | undefined = $derived.by(() => {
        if (this.isViewingHistory || this.stepsWithoutAction || this.playsWhole) {
            return undefined
        }
        if (this.cardSent) {
            return this.moveRefused ? this.moveSent?.draft : this.moveSent?.stood
        }
        const pick = this.updatingVisibleState ? this.move.pick : undefined
        return pick?.staged && pick.staged.length > 0
            ? {
                  steps: pick.trail?.length ?? 0,
                  staged: pick.staged,
                  ...(pick.vesselsMoved ? { vesselsMoved: pick.vesselsMoved } : {}),
                  first: new Set(pick.targets.flatMap((one) => (one.unlit ? [] : [one.target])))
              }
            : undefined
    })

    override listenToGame() {
        // First: the session's own listener answers only once its table is still.
        this.nextAction.start()
        super.listenToGame()
    }

    override stopListeningToGame() {
        super.stopListeningToGame()
        this.nextAction.stop()
    }

    override dispose() {
        this.dawnTally.clear()
        this.endRun.clear()
        super.dispose()
    }

    private get nextWaits(): boolean {
        return this.nextAction.waitsPast(this.actionTarget.state.actionCount)
    }

    endRest() {
        if (this.cardEnds.resting) {
            this.taxScrollAnimator.close({ still: true })
            this.cardEnds.endRest()
        }
    }

    /**
     * docs/agent-coding-policy.md: a draft outlives every Action and reconciliation, reading only
     * under its decision.
     */
    override keepsLocalSelections(transition: PresentedTransition): boolean {
        return (
            transition.kind === 'other-action' ||
            transition.kind === 'reconciliation' ||
            transition.kind === 'own-action'
        )
    }

    /** A connection coming back shows the state with no motion at all. */
    override async onGameStateChange(
        change: TransitionStep<HydratedFeudumGameState, AnimationContext>
    ) {
        const { from, to, action, kind, animationContext } = change
        if (from && this.plateSeatIn(from) !== this.plateSeatIn(to)) {
            this.offTurnDiscard.close()
        }
        if (kind === 'reconciliation') {
            this.moveRefused = to.actionChecksum === this.moveSent?.from
            return
        }
        this.endSpoken = []
        this.stepRun.settle()
        this.dawnView?.leaveWalk()
        const deals = this.drawnWrits.deal({
            to,
            ...(action ? { action } : {}),
            kind,
            ...(this.myPlayerId ? { viewerId: this.myPlayerId } : {})
        })
        const dealt = this.harvestTable.show({
            to,
            ...(action ? { action } : {}),
            kind,
            ...(this.myPlayerId ? { viewerId: this.myPlayerId } : {})
        })
        if (deals || dealt) {
            await tick()
        }
        // The session's own list still holds the Action an Undo took back.
        const undone =
            kind === 'undo' ? this.actions.find(({ index }) => index === to.actionCount) : undefined
        this.stepsWithoutAction = action === undefined
        const sentHere = this.cardSent && action?.id === this.moveSent?.id
        this.playsWhole = isMove(action) && !sentHere
        if (from?.flow.combat && !to.flow.combat) {
            this.fightOver = true
        }
        const plays = this.playsTheEnd(action)
        if (action && (isDawnStep(action) || plays || this.stepSkip.playing)) {
            this.stepSkip.play(animationContext.actionTimeline)
        }
        this.tellTheDawn(action, from)
        if (!this.stepSkip.ended) {
            await this.pouchAnimator.onGameStateChange({
                from,
                to,
                action,
                animationContext,
                pouchOf: (state, playerId) =>
                    seatPouchOf(state, playerId, this.myPlayerId, this.hand.hand.pouchGood)
            })
        }
        if (action) {
            this.replayed.push(action)
            if (kind === 'own-action' || kind === 'other-action') {
                const step = { ...(from ? { from } : {}), to, action }
                const slot = watchedSlotAfter(step, this.watchedSlot, this.myPlayerId, [
                    ...this.actions,
                    ...this.shownNow
                ])
                if (slot && playsACard(step)) {
                    this.cardGlide.arrive(this.flightAnimator.cardsOf(slot.playerId))
                }
                this.shownNow = [...this.shownNow, action]
                this.watchedNow = { slot }
                if (slot) {
                    await tick()
                }
            }
        }
        if (plays) {
            this.endComing = { state: to, actions: [...this.actions, ...this.replayed] }
        }
        if (this.stepSkip.ended) {
            this.tellTheScores(action)
            return
        }
        this.leavingAnimator.onGameStateChange({
            from,
            to,
            action,
            animationContext,
            endsUndo: action !== undefined && this.undoEndsWith(this.replayed)
        })
        this.handAnimator.onGameStateChange({
            action,
            animationContext,
            passes:
                to.machineState === MachineState.SelectingHands &&
                this.plateSeatIn(to) !== this.myPlayerId,
            ...(this.myPlayerId ? { viewerId: this.myPlayerId } : {})
        })
        const roll = this.rollOf(action)
        // R-4.10.1, R-4.3.4 All but the last press's has flown, and the plate shows it.
        const own = kind === 'own-action'
        const fed = own && isNourish(action) ? this.nourish.beforeLast : undefined
        const collected =
            own && isCollectLandscapes(action) ? this.landscapes.beforeLast : undefined
        const onGrown = own && this.reeveBoard !== undefined && !this.reeveBoard.closing
        // R-6.2
        const isStill = isScoreGame(action) && (!plays || prefersReducedMotion.current)
        // R-3.7.1 What this seat has seen its own Move walk; what plays after it starts from its
        // State.
        const standing = isMove(action) || !this.cardSent ? this.standing : undefined
        const flies = isStill ? undefined : from
        const flightChange: FlightChange | undefined = flies
            ? {
                  from: fed?.state ?? collected ?? flies,
                  to,
                  action,
                  viewerId: this.myPlayerId,
                  ...(this.offTurnDiscard.openSeat
                      ? { openSeat: this.offTurnDiscard.openSeat }
                      : {}),
                  ...(undone ? { undone } : {}),
                  ...(roll ? { roll } : {}),
                  ...(dealt ? { dealt } : {}),
                  ...(fed ? { fedAhead: fed.fed, tilesAhead: fed.tiles } : {}),
                  ...(kind === 'own-action' && isGuildAction(action) && this.cardSent
                      ? { counted: this.countedAtSend }
                      : {}),
                  ...(onGrown ? { reeveGrown: true } : {}),
                  ...(kind === 'own-action' && this.writFan
                      ? { moving: this.movingWrits(this.writFan) }
                      : {}),
                  ...(standing ? { standing } : {})
              }
            : undefined
        const planned: FlightPlan = flightChange
            ? this.flightAnimator.plan(flightChange)
            : { flights: [], seconds: 0 }
        if (from && kind === 'other-action' && !this.stepSkip.playing) {
            await this.showTheAct({ from, to }, action, planned)
        }
        const boardsAt = await this.boardAnimator.onGameStateChange({
            ...change,
            ...(undone ? { undone } : {}),
            flightRoom: planned.seconds,
            ...(kind === 'own-action' ? { walkers: walkersOf(action) } : {}),
            ...(standing ? { standing } : {})
        })
        const gliding =
            kind === 'own-action' || kind === 'other-action' ? this.cardGlide.secondsLeft : 0
        // R-3.11.2 What was drawn stands by the farm before it flies, with reduced motion too.
        const stands = dealt && this.harvestTable.popup?.split ? SplitStandsSeconds : 0
        // R-6.2 The last dawn's table stands its time before the game's own scores play.
        const tallied = isScoreGame(action) ? this.dawnTally.secondsLeft : 0
        const flightsAt = Math.max(boardsAt, gliding, stands, tallied)
        const flights = flightChange ? withTheWalk(flightChange, planned, flightsAt) : planned
        if (gliding > 0 || stands > 0) {
            ensureDuration(animationContext.actionTimeline, Math.max(gliding, stands))
        }
        if (isScoreGame(action)) {
            const { actionTimeline } = animationContext
            actionTimeline.call(() => this.dawnTally.close(), [], flightsAt)
            if (plays && action.metadata) {
                const plan = planEndRun(action.metadata, flightsAt)
                this.endRun.play(
                    actionTimeline,
                    isStill ? { ...plan, stops: [], endsAt: flightsAt } : plan,
                    (stop) => this.beginStage(stop)
                )
                actionTimeline.call(() => this.speakTheEnd(action), [], plan.startsAt)
            }
        }
        if (dealt?.kind === 'out-of') {
            this.leavingAnimator.closePopup(animationContext, flightsAt)
            animationContext.actionTimeline.call(
                () => this.harvestTable.goodsLeave(),
                [],
                flightsAt
            )
        }
        const lands = onGrown ? reeveLandsAt(flights) : undefined
        if (lands !== undefined) {
            animationContext.actionTimeline.call(
                () => {
                    this.reeveLanded = true
                },
                [],
                flightsAt + lands
            )
        }
        if (roll) {
            this.leavingAnimator.rollAway(animationContext, flightsAt)
        }
        if (isChooseStartingGoods(action)) {
            this.leavingAnimator.closeGoods(
                animationContext,
                flightsAt,
                this.flightAnimator.landsOnGoodsCard(flights)
            )
        }
        await this.taxScrollAnimator.onGameStateChange({
            from,
            action,
            animationContext,
            ...(this.myPlayerId ? { viewerId: this.myPlayerId } : {})
        })
        const rests = this.cardEnds.onGameStateChange({
            from,
            to,
            action,
            animationContext,
            kind,
            nextWaits: this.nextWaits
        })
        if (rests) {
            this.taxScrollAnimator.closeBy(animationContext, CardRestSeconds)
        }
        const plateSeat = this.plateSeatIn(to)
        const passes = plateSeat !== this.myPlayerId
        this.plateTallies.onGameStateChange({
            tallies: (flights.tallies ?? []).map((tally) => this.untold(tally)),
            ...(from && undone && passes
                ? { arriving: tallyThePlate({ from, to, undone, viewerId: plateSeat }, []) }
                : {}),
            after: new Map(
                to.findPlayerState(this.myPlayerId ?? '')
                    ? plateCellsOf(to, this.myPlayerId ?? '').map(({ key, count }) => [key, count])
                    : []
            ),
            animationContext,
            startsAt: flightsAt,
            stands,
            passes,
            undoes: undone !== undefined
        })
        if (from) {
            this.panelTallies.onGameStateChange({
                change: {
                    from,
                    to,
                    action,
                    viewerId: this.myPlayerId,
                    ...(undone ? { undone } : {})
                },
                plan: flights,
                animationContext,
                startsAt: flightsAt,
                stands
            })
        }
        await this.flightAnimator.play(flights, animationContext, flightsAt)
        // The press came while the step was being set out.
        if (this.stepSkip.ended) {
            animationContext.actionTimeline.clear()
            this.tellTheScores(action)
        }
    }

    /**
     * R-4.8.2 A count that fell as its good was added is told no second time as the good leaves.
     */
    private untold(tally: PlateTally): PlateTally {
        return this.stagedCounts.get(tally.cell) === tally.count ? { ...tally, change: 0 } : tally
    }

    readonly slidesWith = (view: DawnView) => {
        this.dawnView = view
        return () => {
            if (this.dawnView === view) {
                this.dawnView = undefined
            }
        }
    }

    /** R-4.12 */
    private tellTheDawn(action: GameAction | undefined, from: HydratedFeudumGameState | undefined) {
        if (isBeginDawn(action) && from) {
            this.beforeLastDawn =
                action.metadata && sunray(action.metadata.epoch).epoch === LastEpoch
                    ? Object.fromEntries(
                          from.players.map(({ playerId, score }) => [playerId, score])
                      )
                    : undefined
        }
        if (isRollProgressDie(action) && action.metadata?.epochTriggered) {
            this.dawnTally.begin(action.metadata.epochTriggered)
            this.dawnView?.begin()
        }
        if (isCollectLandscapes(action) && action.playerId === this.myPlayerId) {
            this.dawnTally.close()
        }
    }

    private tellTheScores(action: GameAction | undefined) {
        if (isBeginDawn(action) && action.metadata) {
            this.dawnTally.showWhole(action.metadata)
        }
        if (isScoreGame(action)) {
            this.dawnTally.close()
            if (this.ending) {
                this.endRun.showWhole()
                this.speakTheEnd(action)
            }
        }
    }

    /** R-6.2 */
    private speakTheEnd({ metadata }: ScoreGame) {
        if (prefersReducedMotion.current && metadata) {
            this.endSpoken = endWords(metadata, this.ending?.view.tieBreak, (playerId) =>
                this.getPlayerName(playerId)
            )
        }
    }

    /** R-6.2 */
    private playsTheEnd(action: GameAction | undefined): boolean {
        return (
            isScoreGame(action) &&
            action.metadata !== undefined &&
            (!this.isViewingHistory || this.historyLog.replaying)
        )
    }

    endSpoken: readonly string[] = $state.raw([])

    private clearTheEnd() {
        this.endRun.clear()
        this.stageOnMap = undefined
        this.columnPressed = undefined
    }

    private beginStage({ stage }: EndStop) {
        const { ending } = this
        if (!ending || this.stepSkip.ended) {
            return
        }
        const shownOn = (table: TableShown) =>
            stageShown(stage, ending.counted, { ...table, phone: this.layout.phone })
        const table = this.dawnView?.showStage(
            (one) => shownOn(one).tabs,
            this.myPlayerId,
            !this.isViewingHistory
        )
        this.stageOnMap = shownOn(table ?? { scale: this.boardScale })
    }

    /** R-6.2 */
    pressEndColumn(column: PressedColumn) {
        const { endCounted } = this
        this.columnPressed = this.columnPressed === column ? undefined : column
        if (endCounted && this.columnPressed) {
            this.columnSeen = this.dawnView?.standAtStage(
                (table) =>
                    stageShown(column, endCounted, { ...table, phone: this.layout.phone }).tabs,
                this.myPlayerId
            )
        }
    }

    leaveEndColumn(): boolean {
        const stands = this.endColumn !== undefined
        this.columnPressed = undefined
        return stands
    }

    get takesMapPress(): boolean {
        return this.stepSkip.playing || this.dawnTable !== undefined || this.endColumn !== undefined
    }

    get isPressLate(): boolean {
        return this.dawnTally.justGone && this.landscapes.panel !== undefined
    }

    endSteps() {
        if (!this.stepSkip.playing) {
            if (!this.leaveEndColumn()) {
                this.dawnTally.close()
            }
            return
        }
        this.dawnTally.isSkipped = true
        this.stepSkip.end()
        this.stepRings.clear()
    }

    private slidesToActs: ((places: readonly BoundingBox[]) => boolean) | undefined
    private comesToActs: (() => boolean) | undefined

    watchActs(
        slides: (places: readonly BoundingBox[]) => boolean,
        comes: () => boolean = () => false
    ): () => void {
        this.slidesToActs = slides
        this.comesToActs = comes
        return () => {
            if (this.slidesToActs === slides) {
                this.slidesToActs = undefined
                this.comesToActs = undefined
            }
        }
    }

    private async showTheAct(
        change: BoardChange,
        action: GameAction | undefined,
        { flights }: FlightPlan
    ) {
        const { from, to } = change
        const asked = to.flow.combat ?? to.flow.starve ?? from.flow.combat ?? from.flow.starve
        const tally = this.watchedTally(to)
        const places = actedOn({
            walks: walksOf(change, action),
            flights,
            ...(asked ? { settles: { spaceId: asked.spaceId, ...(tally ? { tally } : {}) } } : {})
        })
        if (this.slidesToActs?.(places)) {
            await new Promise<void>((resolve) => {
                onceCome(() => this.comesToActs?.() ?? false, LongestSlideMs, resolve)
            })
        }
    }

    /** R-4.8.2 */
    private watchedTally(state: HydratedFeudumGameState): BoundingBox | undefined {
        const { combat } = state.flow
        if (!combat) {
            return undefined
        }
        const nameOf = (playerId: string) => this.getPlayerName(playerId)
        const fight = {
            tally: fightTallyOf(state, followUpSeat(state), combat, NoExtras, nameOf),
            rows: []
        }
        const { upright, narrowSideways } = this.layout
        const ask = sizedAsk({ fight }, this.chipSizes.pressed)
        return drawnPick(state, NoBoardOffer, ask, upright, narrowSideways).fightPlace?.card
    }

    private plateSeatIn(state: HydratedFeudumGameState): string | undefined {
        return passesWithTheTurn(this)
            ? firstActiveSeat(this.game, state.activePlayerIds)
            : this.myPlayerId
    }

    override shouldAutoStepAction(action: GameAction, next?: GameAction) {
        return !this.historyLog.replaying && super.shouldAutoStepAction(action, next)
    }

    override async undo() {
        if (!this.isViewingHistory) {
            this.cardGlide.setOff('back')
            if (writsAt(this.writFan, 'kept').length > 0) {
                this.drawnWrits.setOff('back')
            }
        }
        await super.undo()
    }

    override beforeNewState(transition: PresentedTransition) {
        this.historyLog.stands()
        this.moments.letGo()
        if (transition.kind === 'undo') {
            this.cardGlide.setOff('back')
        } else if (transition.kind === 'own-action' && this.guild.grown) {
            this.movesTheCard()
        }
        this.rolling = undefined
        this.stepRun.settle()
        this.stepsWithoutAction = false
        this.playsWhole = false
        void this.guildSlider.arrives(
            transition.kind === 'own-action' || transition.kind === 'undo',
            this.waitForVisibleTransitionSettled()
        )
        this.boardAnimator.settle()
        this.stepSkip.settle()
        this.endComing = undefined
        if (transition.intent === 'actions') {
            this.stepRings.settle()
            this.dawnTally.settle()
            if (!this.historyLog.replaying) {
                this.clearTheEnd()
            }
        } else {
            this.clearTheEnd()
            this.endSpoken = []
            this.stepRings.clear()
            this.dawnTally.clear()
        }
        this.flightAnimator.settle()
        this.plateTallies.settle({
            played: transition.intent === 'actions' || transition.kind === 'undo'
        })
        this.panelTallies.settle()
        this.pouchAnimator.settle()
        this.taxScrollAnimator.settle()
        this.drawnWrits.settle()
        this.harvestTable.settle()
        this.leavingAnimator.settle()
        this.handAnimator.settle()
        this.cardEnds.settle()
        this.replayed = []
        this.shownNow = []
        this.watchedNow = undefined
        this.fightOver = false
    }

    /** What is staged goes with what this seat has sent, and is no pick to take back. */
    private get picksGo(): boolean {
        return this.cardSent || (this.playSentIn !== undefined && this.playSentIn === this.decision)
    }

    /**
     * Read as the session reads its Undo on a seat's own screen, with the replayed Actions after
     * the shown ones. On a hotseat or with admin or explore access Undo reads otherwise, and a
     * staged pick simply goes with the state.
     */
    private undoEndsWith(replayed: readonly GameAction[]): boolean {
        const me = this.myPlayerId
        const staged = this.hasLocalSelection
        const pickWaits = staged && !this.picksGo
        const undoShows = staged || this.undoableAction !== undefined
        if (
            me === undefined ||
            !undoShows ||
            pickWaits ||
            this.game.hotseat ||
            this.isActingAdmin ||
            this.isExploring
        ) {
            return false
        }
        return (
            latestPlayerUndoTarget(
                [...this.undoableActions({ stopAtReveal: false }), ...replayed],
                me
            ) === undefined
        )
    }

    private isOffered(type: ActionType): boolean {
        return !this.isViewingHistory && this.validActionTypes.includes(type)
    }

    /** R-3.14.2, R-X.1 */
    private seals: readonly { target: BoardTarget; spaceId: SpaceId; role: StarveRole }[] =
        $derived.by(() => {
            const me = this.myPlayerId
            const state = this.gameState
            if (
                !me ||
                this.isViewingHistory ||
                !this.validActionTypes.includes(ActionType.ReclaimImmunitySeal)
            ) {
                return []
            }
            return reclaimImmunitySealOffers(state, me).map(({ spaceId, role }) => ({
                target: sealTarget(spaceId, role),
                spaceId,
                role
            }))
        })

    private get feedPick() {
        return this.atWill.raised ? this.nourish.stillPick : this.nourish.pick
    }

    private pickedOffer: BoardOffer = $derived(
        deriveBoardOffer(
            this.gameState,
            {
                startingPawnSpace: this.startingPawn.spaceId,
                ...(this.turn.cardPick && !this.atWill.raised
                    ? { cardPick: this.turn.cardPick }
                    : {}),
                ...(this.move.pick && !this.atWill.raised ? { movePick: this.move.pick } : {}),
                ...(this.guild.pick && !this.atWill.raised ? { guildPick: this.guild.pick } : {}),
                ...(this.atWillStage ? { atWillPick: this.atWillStage } : {}),
                ...(this.feedPick ? { nourishPick: this.feedPick } : {}),
                ...(this.landscapes.pick ? { landscapesPick: this.landscapes.pick } : {}),
                ...(this.myPlayerId && this.seals.length > 0 && !this.atWill.raised
                    ? {
                          sealPick: {
                              deciderId: this.myPlayerId,
                              targets: this.seals.map(({ target }) => target)
                          }
                      }
                    : {})
            },
            this.offerSeen
        )
    )

    private get offerSeen() {
        return {
            viewerId: this.myPlayerId,
            validActions: this.validActionTypes,
            viewingHistory: this.isViewingHistory,
            updatingVisibleState: this.updatingVisibleState || this.cardSent
        }
    }

    private currentOffer: BoardOffer = $derived(
        withWatchedFight(this.pickedOffer, this.gameState, {
            viewerId: this.myPlayerId,
            viewingHistory: this.isViewingHistory,
            fightOver: this.fightOver
        })
    )

    private standsOn({ staged, first, vesselsMoved = [] }: StandingSteps): Partial<BoardOffer> {
        return { staged, first, vesselsMoved }
    }

    boardOffer: BoardOffer = $derived(
        this.stepRun.offer ??
            this.harvestOffer ??
            (this.standing
                ? { ...this.currentOffer, ...this.standsOn(this.standing) }
                : this.currentOffer)
    )

    /** R-4.7 */
    reeveBoard: ReeveBoard | undefined = $derived.by(() => {
        const { reeve, answer } = this.disc
        if (!reeve || !this.layout.phone || this.atWill.raised || this.atWillStage) {
            return undefined
        }
        if (this.cardSent) {
            const closing = !answer || this.reeveLanded || this.layout.reducedMotion
            return { ...reeve, closing }
        }
        const offer = this.boardOffer.targets.get(reeveTarget(reeve.space))
        return offer && isPickable(offer.role) ? { ...reeve, offer, closing: false } : undefined
    })

    grownGuild: GuildId | undefined = $derived(this.guild.grown?.guild ?? this.reeveBoard?.guild)

    private tableOffer: BoardOffer = $derived.by(() => {
        const { reeve } = this.disc
        if (!reeve || !this.layout.phone) {
            return this.boardOffer
        }
        const drawn = this.reeveBoard ? askedGrown : askedNowhere
        return drawn(this.boardOffer, reeveTarget(reeve.space))
    })

    /** R-3.11 */
    private get harvestOffer(): BoardOffer | undefined {
        const { farm } = this.harvestTable
        return (
            farm &&
            offerOfPick(harvestPick(farm.spaceId, farm.deciderId, true), {
                viewerId: this.myPlayerId,
                validActions: [ActionType.ChooseFavours],
                viewingHistory: this.isViewingHistory,
                updatingVisibleState: false
            })
        )
    }

    private menuPointer:
        { readonly owner: object; readonly lights: () => readonly BoardTarget[] } | undefined =
        $state.raw(undefined)

    pointAtRow(owner: object, lights: () => readonly BoardTarget[]) {
        this.menuPointer = { owner, lights }
    }

    leaveRow(owner: object) {
        if (this.menuPointer?.owner === owner) {
            this.menuPointer = undefined
        }
    }

    /** Touch has no hover, so a tap on the row's preview path stands in for it. */
    toggleRowPreview(owner: object, lights: () => readonly BoardTarget[]) {
        if (this.menuPointer?.owner === owner) {
            this.menuPointer = undefined
        } else {
            this.pointAtRow(owner, lights)
        }
    }

    isRowPointedAt(owner: object): boolean {
        return this.menuPointer?.owner === owner
    }

    private pointingAtUndo = $state(false)

    pointAtUndo(pointing: boolean) {
        this.pointingAtUndo = pointing
    }

    get undoPointed(): boolean {
        return this.pointingAtUndo
    }

    private undoPreview: UndoPreview | undefined = $derived.by(() => {
        if (
            !this.pointingAtUndo ||
            this.isViewingHistory ||
            this.updatingVisibleState ||
            this.cardSent ||
            this.stepRun.running
        ) {
            return undefined
        }
        if (this.hasLocalSelection) {
            const next = this.undoOrder.find(({ localSelection }) => localSelection.hasManual())
            const taken = next === this.move ? this.move.lastSteps : undefined
            return taken && stagedUndoPreview(this.gameState, this.boardOffer, taken)
        }
        return (
            this.undoableAction &&
            sentUndoPreview(this.gameState, this.boardOffer, this.undoableAction)
        )
    })

    private brightTargets: ReadonlySet<BoardTarget> = $derived(
        new Set(
            this.isViewingHistory || this.updatingVisibleState || this.cardSent
                ? []
                : (this.menuPointer?.lights() ?? [])
        )
    )

    private readonly refusals = new RefusedPress()

    /** Px per board unit; never read for an offer. */
    private boardScale = $state(PlainScale)
    private guildsSize = $state(1)
    /** In px. */
    private chipRoom: ViewRoom | undefined = $state.raw()

    restBoardAt(scale: number) {
        if (scale > 0 && Math.abs(scale / this.boardScale - 1) > ChipScaleMatch) {
            this.boardScale = scale
        }
    }

    boardStandsAt(scale: number): boolean {
        return Math.abs(scale / this.boardScale - 1) <= ChipScaleMatch
    }

    standGuildsAt(size: number) {
        this.guildsSize = size
    }

    frameBoardAt(scale: number, room?: ViewRoom) {
        this.restBoardAt(scale)
        this.chipRoom = room
    }

    private chipSizesOf = (scale: number, room?: ViewRoom): ChipSizes =>
        chipSizesAt(scale, this.layout.phone, this.layout.sideways, room)

    chipSizes: ChipSizes = $derived.by(() => this.chipSizesOf(this.boardScale, this.chipRoom))
    private guildChipSizes: ChipSizes = $derived.by(() =>
        this.guildsSize === 1
            ? this.chipSizes
            : this.chipSizesOf(this.boardScale * this.guildsSize, this.chipRoom)
    )

    boardChrome: BoardChrome = $derived.by(() => ({
        offer: this.drawn.offer,
        crossSize: this.chipSizes.pressed,
        guildCrossSize: this.guildChipSizes.pressed,
        ...(this.layout.upright ? { lensOfFinger: GuildLens.ofFingerUpright } : {}),
        ...(this.layout.sideways && this.boardScale > 0
            ? { guildFinger: PressPixels / (this.boardScale * this.guildsSize) }
            : {}),
        pressBoxes: this.drawn.pressBoxes,
        ...(this.boardPopup ? { popupOver: this.boardPopup.anchor } : {}),
        haulTabs: this.haulTabs,
        ...(this.myPlayerId === undefined ? {} : { markerPaint: this.paintOf(this.myPlayerId) }),
        paintOf: this.paintOf,
        bright: this.brightTargets,
        press: (target) => {
            void this.pressBoardTarget(target)
        },
        refuse: (target) => {
            this.refusals.refuse(target)
        },
        decline: (target) => {
            void this.declineBoardTarget(target)
        },
        ...(this.refusals.target ? { refused: this.refusals.target } : {}),
        ...(this.undoPreview ? { undoes: this.undoPreview } : {}),
        ...(this.stepRun.running ? { runs: this.stepRun.running.piece } : {}),
        openStack: (region, pressed) => {
            if (this.endWalk()) {
                return
            }
            this.layers.readPlace(() => stackFaceOf(this.gameState, region), pressed)
        },
        openSite: (spaceId, pressed) => {
            if (this.endWalk()) {
                return
            }
            this.layers.readPlace(
                () =>
                    spaceFaceOf(this.gameState, this.drawn.offer, spaceId, (playerId) =>
                        this.getPlayerName(playerId)
                    ),
                pressed
            )
        }
    }))

    private cardPopup: FlowPopup | undefined = $derived.by(() => {
        const popup = this.turnPanel?.flow?.popup
        return popup?.tailed
            ? {
                  ...popup,
                  ...(this.turn.payment ? { paidOnPlate: true as const } : {}),
                  close: () => this.turn.anchorPick(popup.anchor)?.press(this.turn)
              }
            : popup
    })

    boardPopup: FlowPopup | undefined = $derived.by(() => {
        const flowPopup = this.cardSent
            ? undefined
            : (this.guildPanel?.popup ??
              this.movePanel?.popup ??
              this.cardPopup ??
              this.favoursPopup)
        return (
            this.harvestTable.popup ??
            flowPopup ??
            this.rolling?.popup ??
            this.startingCharacterPopup
        )
    })

    /** Held as it was sent, so the pawn rolls from it; it sends nothing more. */
    private rolling: { readonly popup: FlowPopup; readonly roll: DieRoll } | undefined =
        $state.raw()

    private startingCharacterPopup: FlowPopup | undefined = $derived.by(() => {
        const panel = this.startingPawnPanel
        return panel?.pickedSpace && panel.asksCharacter
            ? {
                  anchor: spaceTarget(panel.pickedSpace),
                  heading: 'Who stands here?',
                  pointed: true,
                  choices: panel.characters.map(({ character, rank, picked }) => ({
                      ...rankedDie(character, rank),
                      picked,
                      press: () => {
                          void this.pressStartingCharacter(character)
                      }
                  })),
                  close: () => this.closeStartingPawnPopup()
              }
            : undefined
    })

    closeStartingPawnPopup() {
        if (this.startingPawn.asksCharacter) {
            this.startingPawn.clearFrom('first')
        }
    }

    private rollOf(action: GameAction | undefined): DieRoll | undefined {
        const roll = this.rolling?.roll
        return roll &&
            (isPlaceStartingPawn(action) || isMigrate(action)) &&
            action.playerId === this.myPlayerId
            ? roll
            : undefined
    }

    /**
     * A send that fails, or brings no new state, lets it go too. It lets go of its own hold only:
     * on a shared screen the next seat may already hold its own.
     */
    private async sendRolling(held: typeof this.rolling, send: () => Promise<void>) {
        this.rolling = held
        try {
            await send()
        } finally {
            await this.waitForVisibleTransitionSettled()
            if (this.rolling === held) {
                this.rolling = undefined
            }
        }
    }

    /** R-4.4-H1 */
    private tilesSent: ReadonlyMap<TileId, TilePays> | undefined = $state.raw()

    private async sendPaid(
        paid: ReadonlyMap<TileId, TilePays>,
        send: () => Promise<void>
    ): Promise<void> {
        if (paid.size === 0) {
            await send()
            return
        }
        this.tilesSent = paid
        try {
            await send()
        } finally {
            await this.waitForVisibleTransitionSettled()
            if (this.tilesSent === paid) {
                this.tilesSent = undefined
            }
        }
    }

    /** R-4.4-H1 */
    private get tilesPaid(): ReadonlyMap<TileId, TilePays> {
        const me = this.myPlayerId
        const held = me ? this.gameState.getPlayerState(me).regionTiles : []
        return new Map(
            held.flatMap((tileId) => {
                const pays = this.tilePaysFor(tileId)
                if (!pays?.brings) {
                    return []
                }
                const { label, does, brings, eaten } = pays
                return [[tileId, { label, does, brings, ...(eaten ? { eaten } : {}) }] as const]
            })
        )
    }

    /** R-4.4-H1 */
    async pressTilePays({ press }: TilePays) {
        if (press) {
            press()
            const { paidPlay: immunity } = this.answerStarve
            const { paidPlay: shovels } = this.keepWrits
            if (immunity || shovels) {
                await this.sendPaid(this.tilesPaid, () =>
                    immunity ? this.sendTurnPlay(immunity) : this.sendCardPlay(shovels)
                )
                return
            }
            const sends = this.atWill.sendsNow ?? this.turn.sendsNow
            await this.sendPaid(sends ? this.tilesPaid : new Map(), () =>
                this.sendTurnIfCompleted()
            )
        }
    }

    async pressPopupChoice(choice: PanelChoice) {
        const popup = this.boardPopup
        const held = popup === this.rolling?.popup || popup === this.harvestTable.popup
        if (!popup || !choice.press || held) {
            return
        }
        const paid = this.tilesPaid
        const { press } = choice
        this.pressStep(() => press(this.turn))
        const { art } = choice
        if (popup.tailed && art?.kind === 'die' && this.turn.sendsNow) {
            const roll = { row: choice.label, character: art.guild }
            await this.sendPaid(paid, () =>
                this.sendRolling({ popup, roll }, () => this.sendTurnIfCompleted())
            )
        } else {
            await this.sendTurnIfCompleted(popup)
        }
    }

    async pressBoardTarget(target: BoardTarget) {
        if (this.endWalk()) {
            return
        }
        if (this.boardPopup && roleOf(this.boardOffer, target) !== 'open') {
            const again =
                this.boardPopup === this.cardPopup ? this.turn.anchorPick(target) : undefined
            again?.press(this.turn)
            return
        }
        const startingSpace = StartingSpaceIds.find((spaceId) => spaceTarget(spaceId) === target)
        if (this.placingStartingPawn && startingSpace) {
            await this.pressStartingSpace(startingSpace)
            return
        }
        await this.pressTurnTarget(target)
    }

    private choosingStartingGoods: boolean = $derived(
        this.isOffered(ActionType.ChooseStartingGoods)
    )

    startingGoodsPanel: StartingGoodsPanel | undefined = $derived.by(() => {
        const state = this.gameState
        const deciderId = setupSeat(state)
        if (
            this.isViewingHistory ||
            state.machineState !== MachineState.ChoosingStartingGoods ||
            !deciderId
        ) {
            return undefined
        }
        const deciding = this.choosingStartingGoods
        const draft = this.startingGoods
        const picked = deciding ? draft.goods : []
        return {
            deciderId,
            deciding,
            goods: Goods.map((good) => {
                const refusal = deciding && this.startingGoodRefusal(good)
                const spent = deciding && !refusal && this.startingGoodSpent(good)
                return {
                    good,
                    picked: picked.includes(good),
                    ...(refusal ? { refusal } : {}),
                    ...(spent ? { spent: true as const } : {})
                }
            }),
            ...(deciding && draft.asksSulfur ? { sulfurTo: draft.sulfurTo } : {}),
            ...(deciding && draft.goods.length === StartingGoodsChosen
                ? { primary: { label: primaryLabel(draft.primaryName), enabled: draft.ready } }
                : {})
        }
    })

    private goodsFoldedIn: string | undefined = $state()

    get goodsFolded(): boolean {
        return this.goodsFoldedIn !== undefined && this.goodsFoldedIn === this.decision
    }

    foldStartingGoods(folded: boolean) {
        this.goodsFoldedIn = folded ? this.decision : undefined
    }

    /** R-1.4.8 */
    private startingGoodRefusal(good: Good): string | undefined {
        return this.startingGoods.goods.includes(good)
            ? undefined
            : reasonStartingGoodRefused(this.gameState, good)
    }

    /** R-1.4.8 */
    private startingGoodSpent(good: Good): boolean {
        const { goods } = this.startingGoods
        return (
            !goods.includes(good) &&
            goods.length === StartingGoodsChosen &&
            reasonStartingGoodsRefused(this.gameState, [...goods, good]) !== undefined
        )
    }

    pressStartingGood(good: Good) {
        if (this.choosingStartingGoods && !reasonStartingGoodRefused(this.gameState, good)) {
            this.startingGoods.press(good)
        }
    }

    chooseSulfurDestination(destination: SulfurDestination) {
        if (this.choosingStartingGoods) {
            this.startingGoods.chooseSulfurDestination(destination)
        }
    }

    async sendStartingGoods() {
        const { goods, sulfurTo, ready } = this.startingGoods
        const sulfurToBarrel = sulfurTo === 'barrel'
        if (
            !this.choosingStartingGoods ||
            !ready ||
            reasonStartingGoodsRefused(this.gameState, goods, sulfurToBarrel)
        ) {
            return
        }
        await this.applyAction(
            this.createPlayerAction(ChooseStartingGoods, {
                goods: [...goods],
                ...(sulfurToBarrel ? { sulfurToBarrel } : {})
            })
        )
    }

    private placingStartingPawn: boolean = $derived(this.isOffered(ActionType.PlaceStartingPawn))

    startingPawnPanel: StartingPawnPanel | undefined = $derived.by(() => {
        const state = this.gameState
        const deciderId = setupSeat(state)
        if (
            this.isViewingHistory ||
            state.machineState !== MachineState.PlacingStartingPawn ||
            !deciderId
        ) {
            return undefined
        }
        const deciding = this.placingStartingPawn
        const draft = this.startingPawn
        return {
            deciderId,
            deciding,
            characters: startingPawnOffers(state, deciderId).characters.map(
                ({ character, rank }) => ({
                    character,
                    ...(rank ? { rank } : {}),
                    picked: deciding && draft.character === character
                })
            ),
            ...(deciding && draft.spaceId ? { pickedSpace: draft.spaceId } : {}),
            asksCharacter: deciding && draft.asksCharacter
        }
    })

    async pressStartingCharacter(character: Character) {
        if (this.placingStartingPawn && !this.rolling) {
            const popup = this.startingCharacterPopup
            this.startingPawn.press({ kind: 'character', character })
            const index = this.startingPawnPanel?.characters.findIndex(
                (offer) => offer.character === character
            )
            const row = index === undefined ? undefined : popup?.choices[index]?.label
            const mine =
                popup && row && this.startingPawn.complete
                    ? { popup, roll: { row, character } }
                    : undefined
            await this.sendRolling(mine, () => this.sendStartingPawnIfCompleted())
        }
    }

    async pressStartingSpace(spaceId: SpaceId) {
        if (this.placingStartingPawn && !reasonStartingPawnRefused(spaceId)) {
            this.startingPawn.press({ kind: 'space', spaceId })
            await this.sendStartingPawnIfCompleted()
        }
    }

    private async sendStartingPawnIfCompleted() {
        if (this.startingPawn.complete && sendsOnPress(this.startingPawn)) {
            await this.sendOrAskAgain(this.startingPawn, () => this.sendStartingPawn())
        }
    }

    async sendStartingPawn() {
        const { character, spaceId } = this.startingPawn
        if (this.placingStartingPawn && character && spaceId) {
            await this.applyAction(
                this.createPlayerAction(PlaceStartingPawn, { character, spaceId })
            )
        }
    }

    private drafted = $derived(this.hand.hand)

    private handPreview = $derived.by(() => {
        const me = this.myPlayerId
        return this.handKey && me
            ? previewFinaliseHand(this.gameState, me, this.drafted)
            : undefined
    })

    handPanel: HandPanel | undefined = $derived.by(() => {
        const state = this.gameState
        const { selection } = state.flow
        if (
            this.isViewingHistory ||
            state.machineState !== MachineState.SelectingHands ||
            !selection
        ) {
            return undefined
        }
        const me = this.myPlayerId
        const drafting = this.handDrafting()
        const set = me && selection.finalised.includes(me) ? this.handSet(me) : undefined
        const yet = state.turnManager.turnOrder.filter(
            (playerId) => !selection.finalised.includes(playerId) && playerId !== me
        )
        return {
            ...(drafting ? { drafting } : {}),
            ...(set ? { set } : {}),
            ...(!drafting && yet.length > 0 ? { waitingOn: yet } : {})
        }
    })

    /** R-3.1-H1, R-4.10-H4, R-4.12.3 The steps that wait on several seats at once. */
    bandWaiting: readonly string[] | undefined = $derived.by(() => {
        if (this.dawnEpoch !== undefined || this.isMyTurn || this.gameEnds) {
            return undefined
        }
        const setup = this.startingGoodsPanel ?? this.startingPawnPanel
        if (setup) {
            return [setup.deciderId]
        }
        return this.handPanel?.waitingOn ?? this.watchingPanel?.waitingOn
    })

    /** R-3.1-H1 Owner-known: the seat's own hand and good. */
    private handSet(me: string): HandSet {
        const { hand, committedPouch } = this.gameState.getPlayerState(me)
        return { cards: hand ?? [], ...(committedPouch ? { pouchGood: committedPouch } : {}) }
    }

    /** R-3.3 Only the personal supply's goods may go in the pouch; barrel sulfur may not. */
    private pouchHoldings(me: string): PouchHoldings {
        const player = this.gameState.getPlayerState(me)
        return {
            saltpeter: !reasonPouchRefused(player, 'saltpeter'),
            sulfur: !reasonPouchRefused(player, 'sulfur')
        }
    }

    private handDrafting(): HandDrafting | undefined {
        const me = this.myPlayerId
        const preview = this.handPreview
        if (!me || !preview) {
            return undefined
        }
        const { cards, pouchGood } = this.drafted
        return {
            picked: cards,
            ...(pouchGood ? { pouchGood } : {}),
            holds: this.pouchHoldings(me),
            complete: preview.reason === undefined
        }
    }

    private readonly handRefusals = new RefusedPress<HandRefusal>()

    /** R-3.3 */
    private playingHand(me: string): BottomHandView | undefined {
        const panel = this.turnPanel
        if (!panel || this.turn.card) {
            return undefined
        }
        const { pouch } = this.gameState.getPlayerState(me)
        return {
            paint: this.paintOf(me),
            cards: panel.cards.map(({ kind }) => ({
                kind,
                ...cardFace(kind),
                picked: panel.raised === kind
            })),
            drafting: false,
            playing: true,
            ...(pouch ? { pouchGood: pouch } : {}),
            ...(panel.two ? { two: panel.two } : {}),
            ...(panel.raised ? { raised: panel.raised } : {})
        }
    }

    /** R-3.14.1, R-3.14.2 */
    private answeringHand(me: string): BottomHandView | undefined {
        const answer = this.boardAnswer
        if (!answer) {
            return undefined
        }
        const held = this.gameState.getPlayerState(me).hand ?? []
        const lit: ActionCardKind | undefined = answer.press ? 'defend' : undefined
        return {
            paint: this.paintOf(me),
            cards: ActionCards.filter(({ kind }) => held.includes(kind)).map(({ kind }) => ({
                kind,
                ...cardFace(kind),
                picked: kind === lit
            })),
            drafting: false,
            answering: lit ? { lit } : {},
            ...(lit ? { raised: lit } : {})
        }
    }

    /** R-3.15, R-3.15.2, R-3.15-H1 */
    private replayingHand(me: string): BottomHandView | undefined {
        const fan = this.turnPanel?.fan
        if (!fan) {
            return undefined
        }
        return {
            paint: this.paintOf(me),
            cards: fan.cards.map((kind) => ({
                kind,
                ...cardFace(kind),
                picked: fan.lit.includes(kind)
            })),
            drafting: false,
            replaying: { lit: fan.lit, dejaVu: fan.dejaVu }
        }
    }

    cardLights(kind: ActionCardKind): readonly BoardTarget[] {
        if (this.turnPanel?.fan) {
            return this.turn.replayLights(kind)
        }
        return this.turnPanel?.cards.find((card) => card.kind === kind)?.lights() ?? []
    }

    bottomHand: BottomHandView | undefined = $derived.by(() => {
        const me = this.myPlayerId
        const { drafting, set } = this.handPanel ?? {}
        if (me && !drafting && !set) {
            return this.answeringHand(me) ?? this.replayingHand(me) ?? this.playingHand(me)
        }
        if (!me || (!drafting && !set)) {
            return undefined
        }
        const picked: readonly ActionCardKind[] = drafting?.picked ?? set?.cards ?? []
        const pouchGood = drafting ? drafting.pouchGood : set?.pouchGood
        // R-3.1-H1 Once set, only the cards picked, in card-number order.
        const shown = drafting
            ? ActionCards
            : ActionCards.filter(({ kind }) => picked.includes(kind))
        const saltpeterOn = drafting
            ? saltpeterCard({ cards: picked, ...(pouchGood ? { pouchGood } : {}) })
            : undefined
        const refused = drafting ? this.handRefusals.target : undefined
        return {
            paint: this.paintOf(me),
            cards: shown.map(({ kind }) => ({
                kind,
                ...cardFace(kind),
                picked: picked.includes(kind)
            })),
            drafting: drafting !== undefined,
            ...(pouchGood ? { pouchGood } : {}),
            ...(saltpeterOn ? { saltpeterOn } : {}),
            ...(drafting?.holds.sulfur
                ? { sulfur: { on: pouchGood === 'sulfur', greyed: picked.length > HandSize } }
                : {}),
            ...(drafting?.complete && this.isOffered(ActionType.FinaliseHand)
                ? { king: primaryLabel('Long live the king', { revealsInfo: true }) }
                : {}),
            ...(refused ? { refused } : {})
        }
    })

    /**
     * R-3.1, R-3.1-H1, R-3.3 Every seat drafts at once, and any seat may edit until its own send.
     */
    toggleHandCard(kind: ActionCardKind) {
        const me = this.myPlayerId
        if (!this.handKey || !me) {
            return
        }
        const press = pressHandCard(this.drafted, kind, this.pouchHoldings(me))
        if ('hand' in press) {
            this.hand.take(press.hand)
        } else {
            this.handRefusals.refuse({ card: kind, cause: press.refused })
        }
    }

    /** R-3.3 */
    pressSulfur() {
        const me = this.myPlayerId
        if (!this.handKey || !me) {
            return
        }
        const hand = pressSulfur(this.drafted, this.pouchHoldings(me))
        if (hand) {
            this.hand.take(hand)
        } else {
            this.handRefusals.refuse({ cause: 'full' })
        }
    }

    /** R-X.2 The confirming press: a card or pouch press never sends. */
    async finaliseHand() {
        const { cards, pouchGood } = this.drafted
        if (
            !this.isOffered(ActionType.FinaliseHand) ||
            !this.handPreview ||
            this.handPreview.reason
        ) {
            return
        }
        await this.applyAction(
            this.createPlayerAction(FinaliseHand, {
                cards: [...cards],
                ...(pouchGood ? { pouchGood } : {}),
                simultaneousGroupId: handSelectionGroup(this.gameState)
            })
        )
    }

    private turnContext: TurnContext | undefined = $derived.by(() => {
        const me = this.myPlayerId
        return me && this.isOffered(ActionType.ForfeitCard)
            ? {
                  state: this.gameState,
                  playerId: me,
                  nameOf: (playerId) => this.getPlayerName(playerId)
              }
            : undefined
    })

    private moveContext: MoveContext | undefined = $derived.by(() => {
        const context = this.turnContext
        return context && this.turn.mode === ActionType.Move
            ? {
                  state: context.state,
                  playerId: context.playerId,
                  input: this.turn.cardInput,
                  cardManual: this.turn.allManual
              }
            : undefined
    })

    private guildContext: GuildContext | undefined = $derived.by(() => {
        const context = this.turnContext
        const mode = this.turn.mode
        return context && (mode === ActionType.GuildAction || mode === ActionType.Feast)
            ? { ...context, input: this.turn.cardInput, cardManual: this.turn.allManual }
            : undefined
    })

    turnPanel: TurnPanel | undefined = $derived(this.turn.panel)

    movePanel: MovePanel | undefined = $derived(this.move.panel)

    guildPanel: GuildPanel | undefined = $derived(this.guild.panel)

    /** A phone's layout places the fight's tally; never read for an offer. */
    private readonly layout = new PhoneLayout()

    private sentSnugAt: TallyCorner | undefined = $state.raw()

    /** R-4.8.2 Read from the State for every seat; others see the extras only once sent. */
    boardFight: BoardFight | undefined = $derived.by(() => {
        if (this.isViewingHistory) {
            return undefined
        }
        const staged = this.turnPanel?.flow?.fight
        if (staged) {
            return {
                tally: staged.tally,
                ...(this.cardSent
                    ? {}
                    : {
                          send: {
                              broken: staged.broken,
                              label: 'Conquer',
                              press: () => {
                                  void this.sendFight()
                              }
                          }
                      }),
                rows: []
            }
        }
        const state = this.gameState
        const { combat } = state.flow
        if (!combat) {
            return undefined
        }
        const attackerId = followUpSeat(state)
        const nameOf = (playerId: string) => this.getPlayerName(playerId)
        const snugAt =
            this.sentSnugAt && attackerId === this.myPlayerId ? { snugAt: this.sentSnugAt } : {}
        const commit = this.commitPanel
        if (!commit) {
            const tally = fightTallyOf(state, attackerId, combat, NoExtras, nameOf)
            return { tally, rows: [], ...snugAt }
        }
        return {
            tally: fightTallyOf(state, attackerId, combat, commit.extras, nameOf),
            ...(this.cardSent ? { rows: [], ...snugAt } : this.commitControls(commit))
        }
    })

    /** R-4.8 */
    private commitControls(commit: CommitPanel): Pick<BoardFight, 'send' | 'rows' | 'offered'> {
        return {
            send: {
                broken: !commit.strength.attackerWins,
                label: 'Attack',
                ...(commit.enabled
                    ? {
                          press: () => {
                              void this.sendFight()
                          }
                      }
                    : {})
            },
            rows: commit.rows.map((row) => this.commitRowOf(row)),
            offered: commit.offered.map((row) => this.commitRowOf(row))
        }
    }

    private commitRowOf({ key, choices, cross }: CommitChoiceRow): CommitRow {
        return {
            key,
            chips: choices.map(({ label, art, spent, taken, press }) => ({
                chip: { kind: 'threat', label, art, tone: 'tab' },
                spent,
                ...(taken === undefined ? {} : { taken }),
                ...(press ? { press } : {})
            })),
            cross
        }
    }

    private drawerOf = $derived.by(() => {
        const state = this.gameState
        const ask = { fight: this.boardFight, starve: this.starveSend, answer: this.boardAnswer }
        const { upright, narrowSideways } = this.layout
        return (offer: BoardOffer) => {
            const haulAt = haulGrounds(state)
            return (sizes: ChipSizes, overTheMap = false, onGuilds = sizes): DrawnPick => {
                const sized = sizedOffer(offer, sizes, onGuilds)
                const haul = haulAt(sized, sizes.haul)
                return drawnPick(
                    state,
                    haul ? haulOffer(sized, haul) : packedOffer(state, sized, overTheMap),
                    sizedAsk(ask, sizes.pressed),
                    upright,
                    narrowSideways
                )
            }
        }
    })
    private drawnAt = $derived(this.drawerOf(this.tableOffer))

    private drawn: DrawnPick = $derived(this.drawnAt(this.chipSizes, true, this.guildChipSizes))
    boardAsk: BoardAsk = $derived(this.drawn.ask)

    /** R-4.8.2 */
    fightPlace: FightPlace | undefined = $derived(this.drawn.fightPlace)

    /** R-3.14.1, R-3.14.2 */
    answerPlace: AnswerPlace | undefined = $derived(this.drawn.answerPlace)

    /** R-3.13.2 */
    starveSend: BoardStarveSend | undefined = $derived.by(() => {
        const send = this.cardSent ? undefined : this.turnPanel?.flow?.starveSend
        return send
            ? {
                  target: send.target,
                  chip: {
                      kind: 'role',
                      label: 'Starve the People',
                      art: StarveArt,
                      tone: 'amber'
                  },
                  press: () => {
                      void this.sendStarve()
                  }
              }
            : undefined
    })

    /** R-4.8 Its press records one Action. */
    async sendFight() {
        const staged = this.turnPanel?.flow?.fight
        if (staged) {
            staged.press(this.turn)
            await this.sendOrAskAgain(this.turn, () => this.sendTurnIfCompleted())
            return
        }
        if (this.commitPanel?.enabled) {
            const { card, scale, snug } = this.fightPlace ?? {}
            const at = card && scale && snug ? { x: card.x, y: card.y, scale } : undefined
            this.sentSnugAt = at
            await this.sendPaid(this.tilesPaid, () => this.sendFollowUp('commitAttack'))
            void this.waitForVisibleTransitionSettled().then(() => {
                if (this.sentSnugAt === at) {
                    this.sentSnugAt = undefined
                }
            })
        }
    }

    /** R-3.13.2 */
    async sendStarve() {
        const send = this.turnPanel?.flow?.starveSend
        if (send) {
            send.press(this.turn)
            await this.sendOrAskAgain(this.turn, () => this.sendTurnIfCompleted())
        }
    }

    /**
     * A table drawn anew under a grown board knows them from nowhere else: a pair of boards has no
     * frame.
     */
    guildMeets: MeetingFrame | undefined = $derived.by(() => {
        const state = this.gameState
        const pick = this.guild.meetingPick
        if (!pick || this.cardSent) {
            return undefined
        }
        const drawnAt = this.drawerOf(deriveBoardOffer(state, { guildPick: pick }, this.offerSeen))
        const spacesAt = (sizes: ChipSizes, overTheMap = false) =>
            meetingBoxes(state, drawnAt(sizes, overTheMap).offer)
        const plain = spacesAt(PlainSizes)
        const boxesOf = (spaces: readonly LitBox[]) => spaces.map(({ drawn }) => drawn)
        return plain.length > 0
            ? {
                  key: [...pick.picked, '|', ...plain.map(({ target }) => target)].join(' '),
                  rect: unionOfBoxes(boxesOf(plain)),
                  at: (scale, room) =>
                      unionOfBoxes(boxesOf(spacesAt(this.chipSizesOf(scale, room)))),
                  clear: (scale, room) => {
                      const { offer } = drawnAt(this.chipSizesOf(scale, room))
                      return (!room || offer.packed !== undefined) && chipsClear(state, offer)
                  },
                  boxes: (scale, room) => boxesOf(spacesAt(this.chipSizesOf(scale, room), true))
              }
            : undefined
    })

    /** Its key is read at one size, so no zoom frames a pick anew. */
    pickFrame: PickFrame | undefined = $derived.by(() => {
        const state = this.gameState
        const anchor = this.boardPopup?.anchor ?? this.owedAt
        const asked = this.feedFrame ?? this.collectFrame
        if (asked && !anchor && !this.atWillStage) {
            return asked
        }
        const { drawnAt } = this
        const frameOf = ({ offer, extra }: DrawnPick) => pickFrameOf(state, offer, anchor, extra)
        // A good's ring is so small that its chips, not it, say how close a phone's view may come.
        const plain =
            this.layout.phone && asksPilfer(this.boardOffer)
                ? this.chipSizesOf(1 / PhonePixel)
                : PlainSizes
        // R-4.3-H3
        const asksAt = anchor !== undefined && anchor === this.guild.owedAt
        const rectOf = (drawn: DrawnPick) =>
            (asksAt ? meetingBoxes(state, drawn.offer).at(0)?.drawn : undefined) ??
            frameOf(drawn)?.rect
        const asDrawn = drawnAt(plain)
        const frame = frameOf(asDrawn)
        const leaves = asDrawn.extra?.leaves
        const clear = (scale: number, room?: ViewRoom) => {
            const { offer } = drawnAt(this.chipSizesOf(scale, room))
            return (!room || offer.packed !== undefined) && chipsClear(state, offer)
        }
        return (
            frame && {
                ...frame,
                ...(leaves ? { leaves } : {}),
                at: (scale: number, room?: ViewRoom) => {
                    const drawn = drawnAt(this.chipSizesOf(scale, room))
                    const { packed } = drawn.offer
                    const alone = packed?.alone ? packed.window : undefined
                    return alone ?? rectOf(drawn) ?? frame.rect
                },
                clear,
                place: (scale: number, room?: ViewRoom) => {
                    const { offer, extra } = drawnAt(this.chipSizesOf(scale, room), true)
                    return pickPlaceOf(state, offer, anchor, extra, this.layout.sideways)
                },
                ...(anchor ? { popupAnchor: anchor } : {}),
                ...(anchor && !this.boardPopup ? { owes: true as const } : {}),
                ...(this.atWillStage ? { keepsView: true as const } : {})
            }
        )
    })

    viewWaits: boolean = $derived(
        this.piecesFly ||
            this.stepRun.walks ||
            (this.stepRings.lasting.length > 0 && this.pickFrame === undefined)
    )

    ownTurn: number | undefined = $derived.by(() => {
        const turn = this.isViewingHistory ? undefined : this.gameState.turnManager.currentTurn()
        return turn?.playerId === this.myPlayerId ? turn?.start : undefined
    })

    ownPawns: readonly BoundingBox[] = $derived(pawnsOnMap(this.gameState, this.myPlayerId))

    /**
     * R-4.3-H3 On a phone they stay out while none is lit, clear of the space and the tiles that
     * pay there.
     */
    guildSides: GuildSides | undefined = $derived(
        this.layout.phone && this.guildPanel?.boardsWait
            ? undefined
            : sidesIn(this.guildPanel?.stage, litTargets(this.drawn.offer))
    )

    /** R-4.3-H3 */
    feastPaid: boolean = $derived(
        this.guildSides !== undefined &&
            this.guild.value('sulfurTile') !== undefined &&
            this.atWill.raised === undefined
    )

    slideGuilds(slide: GuildSlide) {
        this.guildSlider.slideTo(slide)
    }

    litOnTable: readonly GlowSource[] = $derived(
        litBoxes(this.gameState, this.drawn.offer).map(({ ring, drawn }) =>
            this.layout.sideways ? { ...ring, drawn } : ring
        )
    )

    readCharter: KingdomCharter | undefined = $derived(kingdomCharterOf(this.layers.takenUp))

    readRings: readonly GlowSource[] | undefined = $derived(
        this.readCharter?.spaces.map((spaceId) => {
            const ring = squareAround(SpaceCentres[spaceId], 2 * RoundRingReach)
            return this.layout.sideways ? { ...ring, drawn: ring } : ring
        })
    )

    /** R-4.4.3 */
    ladderOf(charter: KingdomCharter, holder = this.myPlayerId): SeatLadder {
        return {
            ...charterLadderOf(charter, this.gameState, holder),
            ruler: holder === this.viewer ? 'You rule' : `${this.getPlayerName(holder)} rules`
        }
    }

    askedOnTable: readonly BoundingBox[] = $derived.by(() => {
        if (this.readCharter) {
            return []
        }
        const { offer, extra } = this.drawn
        const { anchors, lit } = pickPlaceOf(
            this.gameState,
            offer,
            this.boardPopup?.anchor,
            extra,
            true
        )
        return [...anchors, ...lit.map(({ box }) => box)]
    })

    pressTurnCard(kind: ActionCardKind) {
        this.turnPanel?.cards.find((card) => card.kind === kind)?.press()
    }

    /** R-3.14.1 A card with nothing left to choose, Defend in turn, plays at once. */
    async playTurnCard(kind: ActionCardKind) {
        this.pressTurnCard(kind)
        await this.sendTurnIfCompleted()
    }

    /** R-3.3 */
    async playFromHand(kind: ActionCardKind) {
        this.cardGlide.setOff('play')
        const panel = this.turnPanel
        if (!panel || this.turn.card || !panel.cards.some((card) => card.kind === kind)) {
            return
        }
        if (!panel.two?.on) {
            await this.playTurnCard(kind)
            return
        }
        if (!panel.raised || panel.raised === kind) {
            this.turn.raise(kind)
            return
        }
        this.turn.pair(panel.raised, kind)
        await this.sendTurnIfCompleted()
    }

    /** R-3.15 */
    async replayFromHand(kind: ActionCardKind) {
        if (!this.turnPanel?.fan?.lit.includes(kind)) {
            return
        }
        this.cardGlide.setOff('play')
        this.turn.replay(kind)
        await this.sendTurnIfCompleted()
    }

    /** R-3.15.2, R-4.3-H3 */
    async payDejaVu() {
        if (!this.turnPanel?.dejaVu) {
            return
        }
        this.turn.payDejaVu()
        await this.sendTurnIfCompleted()
    }

    /** R-3.15.2 */
    declineDejaVu() {
        this.cardGlide.setOff('back')
        this.turn.dropReplay()
    }

    /** R-3.3 */
    pressTwoCards() {
        if (this.turnPanel?.two) {
            this.turn.toggleSecondCard()
        }
    }

    /** R-4.10.1, R-4.3.4 The table as this seat's own answers leave it, no other seat's to see. */
    shownState: HydratedFeudumGameState = $derived(
        this.nourish.tabled ?? this.landscapes.tabled ?? this.gameState
    )

    /** R-4.10.1 Every one of them, answered or not, so it holds still. */
    private feedGround: FeedGround | undefined = $derived.by(() => this.feedGroundOf())

    private feedGroundOf(leastWays = 0): FeedGround | undefined {
        const me = this.myPlayerId
        const pawns = this.nourishPanel?.pawns ?? []
        const { feedOffer } = this
        const asks =
            me !== undefined &&
            !this.mapVeiled &&
            pawns.some(({ n }) => this.currentOffer.targets.has(pawnTarget(me, n)))
        return asks && feedOffer
            ? feedGround(this.gameState, feedOffer, me, pawns, {
                  sizes: this.askSizes,
                  ways: Math.max(pawns[0].ways.length, leastWays)
              })
            : undefined
    }

    private askSizes = $derived(AskSize[this.layout.phone ? 'phone' : 'desk'])

    /** R-4.10.1 */
    feedTabs: FeedGround | undefined = $derived(this.atWill.raised ? undefined : this.feedGround)

    private feedOffer: BoardOffer | undefined = $derived.by(() => {
        const me = this.myPlayerId
        const pawns = this.nourishPanel?.pawns
        return me && pawns ? litAlone(pawns.map(({ n }) => pawnTarget(me, n))) : undefined
    })

    private feedFrame: PickFrame | undefined = $derived.by(() => {
        const me = this.myPlayerId
        const { aim } = this.feedTable
        const offer = aim && me ? litAlone(aim.open.map((n) => pawnTarget(me, n))) : this.feedOffer
        // R-4.10.2 A tile may yet put wine on the tabs: the view leaves room for it from the first.
        const ground = this.feedGroundOf(this.nourish.tileRoom?.ways)
        return offer && this.askFrame(this.feedTable, `feeding ${aim?.turns ?? 0}`, offer, ground)
    })

    private askFrame<Group extends AskGroup>(
        table: { turnsTo(group: Group): boolean },
        key: string,
        offer: BoardOffer,
        ground: AskGround<Group> | undefined
    ): PickFrame | undefined {
        const { gameState: state } = this
        const frame = pickFrameOf(state, offer)
        return (
            frame && {
                ...frame,
                key: `${key} ${frame.key}`,
                ...(ground
                    ? {
                          standsIn: (view: TableView, covered?: BoundingBox, toBeat?: ToBeat) =>
                              askStandsIn(
                                  covered ? { ...ground, covered } : ground,
                                  view,
                                  (group) => table.turnsTo(group),
                                  toBeat
                              )
                      }
                    : {}),
                place: () => pickPlaceOf(state, offer, undefined, undefined, this.layout.sideways)
            }
        )
    }

    /** R-4.3.4 */
    collectChips: CollectGround | undefined = $derived.by(() => {
        const spaces = this.landscapes.panel?.spaces ?? []
        const { collectOffer } = this
        const asks =
            !this.mapVeiled &&
            spaces.some(({ spaceId }) => this.currentOffer.targets.has(spaceTarget(spaceId)))
        return asks && collectOffer
            ? collectGround(this.gameState, collectOffer, spaces, this.askSizes)
            : undefined
    })

    private collectOffer: BoardOffer | undefined = $derived.by(() => {
        const spaces = this.landscapes.panel?.spaces
        return spaces && litAlone(spaces.map(({ spaceId }) => spaceTarget(spaceId)))
    })

    private collectFrame: PickFrame | undefined = $derived.by(() => {
        const { aim } = this.collectTable
        const offer =
            this.collectOffer && aim ? litAlone(aim.open.map(spaceTarget)) : this.collectOffer
        return (
            offer &&
            this.askFrame(
                this.collectTable,
                `collecting ${aim?.turns ?? 0}`,
                offer,
                this.collectChips
            )
        )
    })

    /** Read apart, as it changes on a slide. */
    private haulOnCard = $derived(this.haulTabs.stand?.onCard)

    /** R-3.2, R-1.1, R-3.7.1 */
    playedControls: PlayedControls | undefined = $derived.by(() => {
        if (this.cardSent) {
            return undefined
        }
        const shovels = this.writFan?.shovels
        if (shovels) {
            return { shovels }
        }
        const panel = this.turnPanel
        if (!panel || panel.slot.length === 0 || !this.turn.card) {
            return undefined
        }
        const move = this.movePanel
        if (move && panel.onCard) {
            return {
                ...(panel.forfeit && move.forfeits ? { forfeit: panel.forfeit } : {}),
                ...(move.send ? { send: move.send } : {}),
                ...(move.done ? { done: 'Done' } : {}),
                steps: move.steps
            }
        }
        const trade = this.guild.playedTrade
        if (trade) {
            // R-4.6.3
            return {
                ...(trade.done
                    ? { done: 'Done', ...(trade.ready ? { doneReady: true } : {}) }
                    : panel.forfeit
                      ? { forfeit: panel.forfeit }
                      : {}),
                ...(trade.most > 1 ? { goods: { most: trade.most, bought: trade.bought } } : {})
            }
        }
        const send = panel.onCard ? panel.primary : undefined
        const left = panel.onCard ? panel.flow?.markersLeft : undefined
        const haul = this.haulOnCard
        const controls: PlayedControls = {
            ...(panel.dejaVu ? { dejaVu: panel.dejaVu } : {}),
            ...(panel.onCard && panel.flow?.donePlay
                ? { done: 'Done' }
                : panel.forfeit
                  ? { forfeit: panel.forfeit }
                  : {}),
            ...(send ? { send } : {}),
            ...(left !== undefined ? { markers: { left } } : {}),
            ...(haul ? { haul } : {})
        }
        return Object.keys(controls).length > 0 ? controls : undefined
    })

    /**
     * R-3.3 Read from the state and the turn's Actions, so a reload and History View show the same.
     */
    playedSlot: readonly SlotCard[] = $derived.by(() => {
        const me = this.myPlayerId
        const state = this.gameState
        if (me === undefined || cardTurnSeat(state) !== me) {
            return []
        }
        const card = this.turnPanel ? this.turn.card : undefined
        const replayedKind = this.turn.value('replay')
        const waiting = this.isViewingHistory ? undefined : this.turn.waitingWith(state, me)
        return slotCardsOf(turnCardsOf(state, me, this.actions), {
            ...(card ? { picked: { kind: card, ...(replayedKind ? { replayedKind } : {}) } } : {}),
            ...(waiting ? { waiting } : {}),
            passing: this.shownNow.some((action) => isAdvanceTurn(action) || answersVoyage(action))
        })
    })

    private watchedSlot: WatchedSlot | undefined = $derived(
        this.watchedNow
            ? this.watchedNow.slot
            : watchedSlotOf(this.gameState, this.myPlayerId, this.actions)
    )

    tableSlot: TableSlot | undefined = $derived.by(() => {
        if (this.watchedSlot) {
            return { ...this.watchedSlot, own: false }
        }
        return this.myPlayerId !== undefined && this.playedSlot.length > 0
            ? { playerId: this.myPlayerId, cards: this.playedSlot, own: true }
            : undefined
    })

    watchesATurn: boolean = $derived.by(() => {
        const seat = cardTurnSeat(this.gameState)
        return seat !== undefined && (seat !== this.myPlayerId || this.isViewingHistory)
    })

    ownHandCount: number = $derived(
        this.gameState.findPlayerState(this.myPlayerId ?? '')?.handCount ?? 0
    )

    taxScroll: TaxScroll | undefined = $derived.by(() => {
        const shown = this.taxScrollAnimator.shown
        if (shown) {
            return shown
        }
        return this.taxScrollAnimator.closed ? undefined : this.taxPicked
    })

    /** R-3.12 */
    private taxPicked: TaxScroll | undefined = $derived.by(() => {
        const me = this.myPlayerId
        if (me === undefined || !this.turnPanel || this.turn.mode !== ActionType.Tax) {
            return undefined
        }
        const state = this.gameState
        return taxScrollOf(state, me, taxPreview(state, me, { collect: false }).shillings)
    })

    closeTaxScroll() {
        this.taxScrollAnimator.close()
    }

    private seatPanelIn(state: HydratedFeudumGameState, playerId: string): SeatPanelView {
        return seatPanelOf({
            state,
            playerId,
            viewerId: this.myPlayerId,
            hostView: this.isViewingHost,
            nameOf: (id) => this.getPlayerName(id),
            draftedPouch: this.hand.hand.pouchGood,
            handOnDesk: this.turnPanel !== undefined
        })
    }

    seatPanel(playerId: string): SeatPanelView {
        // R-6.2 While the final scores play no seat is asked for anything, nor holds a card.
        const shown = (this.runShows && this.ending?.counted.state) || this.shownState
        const view = this.seatPanelIn(shown, playerId)
        const supply = this.panelTallies.supplyOf(playerId, view.supply)
        // R-3.1-H1 A pouch the reveal is turning shows its face before the state does.
        const revealing = this.pouchAnimator.revealing.get(playerId)
        const { ended } = this.cardEnds
        const after =
            ended?.playerId === playerId ? this.seatPanelIn(ended.state, playerId) : undefined
        return {
            ...view,
            // R-6.2 The number and the laurel keep to what the end table has counted.
            ribbon: { ...view.ribbon, ...this.standings?.get(playerId) },
            supply:
                playerId === this.myPlayerId
                    ? countedSupply(supply, (cell) => this.stagedCounts.get(cell))
                    : supply,
            ...(revealing ? { pouch: revealing } : {}),
            ...(after ? { cards: withCardEnded(after.cards) } : {})
        }
    }

    async pressTurnChoice(choice: PanelChoice) {
        if (this.turnPanel && choice.press) {
            const { press } = choice
            this.pressStep(() => press(this.turn))
            await this.sendTurnIfCompleted()
        }
    }

    private turnPickAt(target: BoardTarget): FlowPick | undefined {
        return (
            this.atWill.pickOf(target) ??
            this.disc.pickOf(target) ??
            this.turn.pickOf(target) ??
            this.move.pickOf(target) ??
            this.guild.pickOf(target)
        )
    }

    private movesTheCard() {
        if (this.guild.pick && !this.layout.phone) {
            this.cardGlide.setOff('aside')
        }
    }

    async pressTurnTarget(target: BoardTarget) {
        // R-3.14.2 One press takes the seal back.
        const seal = this.seals.find((one) => one.target === target)
        if (seal) {
            await this.applyAction(
                this.createPlayerAction(ReclaimImmunitySeal, {
                    spaceId: seal.spaceId,
                    role: seal.role
                })
            )
            return
        }
        const pick = this.turnPickAt(target)
        if (pick) {
            this.movesTheCard()
            this.pressStep(() => pick.press(this.turn))
            await this.sendTurnIfCompleted()
            return
        }
        const fed = this.nourish.pawnAt(target)
        if (fed !== undefined) {
            this.askAgain(fed)
        }
        const collected = this.landscapes.landscapeAt(target)
        if (collected !== undefined) {
            this.askCollectAgain(collected)
        }
    }

    /** R-4.10.1 */
    async pressFeed(n: PawnNumber, feed: Feed) {
        await this.pressAsked(this.feedTable, () => this.nourish.feed(n, feed))
    }

    /** R-4.3.4 */
    async pressCollect(spaceId: SpaceId, press: CollectStep['press']) {
        const { landscapes } = this
        await this.pressAsked(this.collectTable, () =>
            press === 'barrel' ? landscapes.pressBarrel(spaceId) : landscapes.answer(spaceId, press)
        )
    }

    private async pressAsked(table: FeedTable | CollectTable, press: () => void) {
        if (table.isSending) {
            return
        }
        this.pressOn(table, press)
        const { play } = table.draft
        if (!play) {
            return
        }
        const { decision } = this
        const takeOff = table.draft.sendingLast()
        table.isSending = true
        try {
            await this.sendPaid(this.tilesPaid, () => this.sendCardPlay(play))
            // The decision reads the shown state, which a send that landed may not have reached
            // yet. In history no decision reads, so nothing tells it landed and no full draft is
            // left behind.
            await this.waitForVisibleTransitionSettled()
        } finally {
            table.isSending = false
        }
        if (this.decision === decision || this.decision === undefined) {
            takeOff()
        } else {
            table.sent()
        }
    }

    askAgain(n: PawnNumber) {
        if (!this.feedTable.isSending) {
            this.pressOn(this.feedTable, () => this.nourish.reopen(n))
        }
    }

    askCollectAgain(spaceId: SpaceId) {
        if (!this.collectTable.isSending) {
            this.pressOn(this.collectTable, () => this.landscapes.reopen(spaceId))
        }
    }

    private undoneBy(table: FeedTable | CollectTable): LocalSelection {
        const { localSelection } = table.draft
        return {
            ...localSelection,
            undo: () => {
                let undone = false
                this.pressOn(table, () => {
                    undone = localSelection.undo()
                })
                return undone
            }
        }
    }

    async declineBoardTarget(target: BoardTarget) {
        if (this.endWalk() || this.boardPopup) {
            return
        }
        const decline = this.turnPickAt(target)?.decline
        if (decline) {
            this.pressStep(() => decline(this.turn))
            await this.sendTurnIfCompleted()
        }
    }

    /** R-X.2 A press while a send is on its way sends nothing, so it says nothing of that send. */
    private keepingPicks(): () => void {
        const kept = this.busy
            ? []
            : [this.turn, this.move, this.atWill].map((draft) => draft.keepingPicks())
        return () => {
            for (const keep of kept) {
                keep()
            }
        }
    }

    /** R-X.2 For a send with no button to come back to. */
    private async sendOrAskAgain(
        draft: { takingLastBack(): () => void },
        send: () => Promise<void>
    ) {
        if (this.busy) {
            await send()
            return
        }
        const takeBack = draft.takingLastBack()
        await send()
        await this.waitForVisibleTransitionSettled()
        takeBack()
    }

    private async sendAtWill(play: FlowPlay) {
        await (this.atWill.ofAWrit
            ? this.sendOrAskAgain(this.atWill, () => this.sendTurnPlay(play))
            : this.sendTurnPlay(play))
    }

    private async sendTurnPlay(play: FlowPlay | undefined) {
        if (!play) {
            return
        }
        const { decision } = this
        const action = play.build(this)
        const keepPicks = this.keepingPicks()
        if (!this.busy) {
            this.playSentIn = decision
        }
        try {
            await this.applyAction(action)
        } finally {
            void this.waitForVisibleTransitionSettled().then(() => {
                keepPicks()
                if (this.playSentIn === decision) {
                    this.playSentIn = undefined
                }
            })
        }
    }

    /**
     * What was pressed goes at the press, but for a Harvest's popup, `pressedIn`, which stands till
     * the result.
     */
    private async sendCardPlay(
        play: FlowPlay | undefined,
        pressedIn?: FlowPopup,
        counted: PlateChanges = this.guild.onPlate,
        stood?: StandingSteps
    ) {
        if (!play) {
            return
        }
        const { decision } = this
        const action = play.build(this)
        const pressed = isChooseFavours(action) ? this.favours.goodsPopup : pressedIn
        this.stepRun.settle()
        const draft = isMove(action) ? this.walkedNow : undefined
        const from = this.gameState.actionChecksum
        const keepPicks = this.keepingPicks()
        const letGo = this.busy ? undefined : this.harvestTable.sent(action, pressed)
        if (!this.busy) {
            this.sentIn = decision
            this.countedAtSend = counted
            this.moveSent = draft && { id: action.id, from, stood: stood ?? draft, draft }
            this.moveRefused = false
            this.reeveLanded = false
        }
        await this.applyAction(action)
        void this.waitForVisibleTransitionSettled().then(() => {
            keepPicks()
            if (this.sentIn === decision) {
                this.sentIn = undefined
            }
            letGo?.()
        })
    }

    private async sendTurnIfCompleted(pressedIn?: FlowPopup, counted?: PlateChanges) {
        const { sendsNow } = this.atWill
        const { lastPress } = this
        this.lastPress = undefined
        if (sendsNow) {
            await this.sendAtWill(sendsNow)
            return
        }
        const { sendsNow: favours } = this.favours
        if (favours) {
            await this.sendOrAskAgain(this.favours, () => this.sendCardPlay(favours, pressedIn))
            return
        }
        const { sendsNow: cardSends } = this.turn
        const { sendsNow: guildSends } = this.guild
        const play = this.disc.sendsNow ?? guildSends ?? this.move.sendsNow ?? cardSends
        const pays = (cardSends ?? guildSends) && !this.tilesSent
        const paid = pays ? this.tilesPaid : new Map<TileId, TilePays>()
        await this.sendPaid(paid, () => this.sendCardPlay(play, pressedIn, counted, lastPress))
    }

    async sendTurnCard() {
        const play = this.guild.play ?? this.move.play ?? this.turn.flow?.play
        await this.sendPaid(this.tilesPaid, () => this.sendCardPlay(play))
    }

    /** R-3.7.1, R-4.6.3, R-3.8-H1 */
    async pressPlayedDone() {
        const play = this.guild.donePlay ?? this.turn.flow?.donePlay
        if (play) {
            await this.sendPaid(this.tilesPaid, () => this.sendCardPlay(play))
            return
        }
        this.pressStep(() => this.move.stop())
        await this.sendTurnIfCompleted()
    }

    /** What that pick buys is not on the plate yet: it is told as it lands. */
    async pressGrown(press: () => void) {
        const counted = this.guild.onPlate
        this.movesTheCard()
        press()
        await this.sendTurnIfCompleted(undefined, counted)
    }

    /** R-3.2 */
    async forfeitTurnCard() {
        await this.sendCardPlay(this.turn.forfeitPlay)
    }

    private contextFor(playerId: string): TurnContext {
        return {
            state: this.gameState,
            playerId,
            nameOf: (id) => this.getPlayerName(id)
        }
    }

    private deciding(type: ActionType): TurnContext | undefined {
        const me = this.myPlayerId
        return me && this.isOffered(type) ? this.contextFor(me) : undefined
    }

    /** R-4.4-H1, R-4.4-H5 */
    private atWillContext: AtWillContext | undefined = $derived.by(() => {
        const me = this.myPlayerId
        const cardPicked = this.turn.card !== undefined
        if (!me || this.isViewingHistory || (cardPicked && this.cardHoldsBoard)) {
            return undefined
        }
        const offered = [...atWillOffers(this.gameState, me), ActionType.DiscardWrit].filter(
            (type) => this.validActionTypes.includes(type)
        )
        return offered.length > 0
            ? {
                  ...this.contextFor(me),
                  offered,
                  tilesFeed: this.nourish.tilesFeed,
                  ...(cardPicked ? { cardPicked } : {})
              }
            : undefined
    })

    private get cardHoldsBoard(): boolean {
        return this.turn.holdsBoard || this.move.hasManual || this.guild.hasManual
    }

    mat: MatView | undefined = $derived.by(() => {
        const me = this.myPlayerId
        return me ? this.atWill.matOf(this.gameState, me) : undefined
    })

    /** R-4.4-H1 */
    private tilePayment: TilePayment | undefined = $derived.by(() => {
        if (this.atWill.raised) {
            return this.atWill.tilePayment
        }
        if (this.cardSent) {
            return undefined
        }
        const { payment } = this.turn
        return payment
            ? { ...payment, stage: (cover) => this.turn.payWith(cover) }
            : (this.guild.payment ??
                  this.commitAttack.tilePayment ??
                  this.answerStarve.tilePayment ??
                  this.keepWrits.tilePayment)
    })

    /** R-4.3-H3 */
    private owedAt: BoardTarget | undefined = $derived.by(() => {
        const flow = this.turnPanel?.flow
        if (this.cardSent) {
            return undefined
        }
        const owes = flow?.payment !== undefined && shortGoods(flow.payment).length > 0
        return owes && !flow.popup ? flow.picked[0] : this.guild.owedAt
    })

    /** R-4.3-H3, R-3.16.3 */
    owedTab: OwedTabRoom | undefined = $derived.by(() => {
        const flow = this.turnPanel?.flow
        const [space] = flow?.payment ? flow.picked : [this.guild.owedAt]
        const chip = space && chipOf(this.boardOffer, space)
        const height = flow?.payment ? CostTabHeight : ChipPixels.phone
        return (
            chip && {
                across: (chipLayout(chip).innerWidth * height) / (2 * ChipHeight),
                over: height + ChipRise
            }
        )
    })

    feedsNow: boolean = $derived.by(() => !this.atWill.raised && this.nourishPanel !== undefined)

    /** R-4.3.3 One that leaves it short of food puts its tiles to that first. */
    private pressOn(table: FeedTable | CollectTable, change: () => void) {
        table.press(change)
        if (this.nourish.tilesFeed) {
            this.atWill.letTileGo()
        }
    }

    /** R-4.3.3 */
    private asFeedPress<T extends { readonly press?: () => void }>(pressed: T): T {
        const { press } = pressed
        return press ? { ...pressed, press: () => this.pressOn(this.feedTable, press) } : pressed
    }

    private tilePaysFor(tileId: TileId): TilePays | undefined {
        const feeds = this.feedsNow ? this.nourish.tilePays(tileId) : undefined
        return feeds ? this.asFeedPress(feeds) : tilePaysOf(this.tilePayment, tileId)
    }

    /** R-4.3.3, R-4.4-H1 */
    private plateGoods: readonly PlateGood[] | undefined = $derived.by(() => {
        const asked = this.feedsNow ? this.nourish.tileAsked : undefined
        if (!asked) {
            return this.atWill.plateGoods
        }
        const { tileId, feeds, others } = asked
        const { haversack } = this.gameState.supply
        return [
            ...feeds.map((good) => this.asFeedPress(good)),
            ...others.map((good) => ({
                good,
                ...draftChoice(`${good} ${haversack[good]}, for your supply`, false, () => {
                    this.atWill.spend(tileId, { good })
                })
            }))
        ]
    })

    /** R-4.6.3 */
    private countedAtSend: PlateChanges = $state.raw(NoPlateChanges)

    /** R-4.10.2 */
    private sulfurSplits: readonly SulfurSplit[] | undefined = $derived.by(() => {
        const context = this.cardSent ? undefined : this.deciding(ActionType.StoreSulfur)
        return context && sulfurSplitsOf(context)
    })

    ownPlate: OwnPlateView | undefined = $derived.by(() => {
        const me = this.myPlayerId
        if (!me) {
            return undefined
        }
        const goods = this.plateGoods
        const staged = this.guild.onPlate
        const room = this.feedsNow ? this.nourish.tileRoom : undefined
        const { sulfurSplits } = this
        return {
            playerId: me,
            ...(sulfurSplits ? { sulfurSplits } : {}),
            ...(goods ? { goods } : {}),
            ...(room ? { goodsRoom: room.asked } : {}),
            ...(staged.size > 0 && !this.cardSent ? { staged } : {}),
            stands: plateCellsOf(this.shownState, me),
            cells: plateCellsOf(
                this.shownState,
                me,
                new Map([...this.plateTallies.counts, ...this.stagedCounts]),
                this.plateTallies.tiles,
                this.cardSent ? this.countedAtSend : staged,
                this.plateTallies.tagged(me)
            ).map((cell) => {
                const pays = cell.kind === 'tile' ? this.tilePaysNow(cell.tileId) : undefined
                if (pays) {
                    return { ...cell, pays }
                }
                const choice =
                    cell.kind === 'tile'
                        ? this.atWill.plateChoice({ tileId: cell.tileId })
                        : cell.kind === 'vessel'
                          ? this.atWill.plateChoice({ vessel: cell.vessel })
                          : undefined
                return choice ? { ...cell, choice } : cell
            })
        }
    })

    /** Once sent, the tile that paid keeps its good, with no press, until the pieces take it. */
    private tilePaysNow(tileId: TileId): TilePays | undefined {
        const sent = this.tilesSent
        return sent ? sent.get(tileId) : this.tilePaysFor(tileId)
    }

    /** R-4.4-H5 */
    private offTurnDiscardContext: OffTurnDiscardContext | undefined = $derived.by(() => {
        if (
            !this.game.hotseat ||
            this.game.storage !== GameStorage.Local ||
            this.isViewingHistory ||
            this.scoresStand
        ) {
            return undefined
        }
        const me = this.myPlayerId
        const state = this.gameState
        return {
            state,
            seats: state.turnManager.turnOrder.filter(
                (playerId) => playerId !== me && discardWritOffers(state, playerId).length > 0
            ),
            nameOf: (playerId) => this.getPlayerName(playerId)
        }
    })

    theirWrits: MatView | undefined = $derived(this.offTurnDiscard.writs)

    /** R-4.4-H5 */
    writsPressOf(playerId: string): WritsPress | undefined {
        return this.offTurnDiscard.pressOf(playerId)
    }

    private get atWillStage() {
        const pick = this.atWill.pick
        const deciderId = this.myPlayerId
        const offered = this.validActionTypes.includes(ActionType.PlaceVessel)
        return pick && deciderId && offered
            ? { ...pick, action: ActionType.PlaceVessel, deciderId }
            : undefined
    }

    writFan: WritFanView | undefined = $derived(this.keepWrits.fan)
    private readonly writsStand: boolean = $derived(!this.atWill.hasManual)
    writsOver: readonly OverWrit[] = $derived.by(() => {
        if (!this.writsStand) {
            return []
        }
        const shown = this.writFan?.writs ?? []
        const coming = this.drawnWrits.dealt.filter(
            (writId) => !shown.some((writ) => writ.writId === writId)
        )
        return [
            ...shown.flatMap(({ writId, label, picked, at: stands }, at) =>
                stands === 'over'
                    ? [{ writId, label, picked, at, of: shown.length, unseen: false }]
                    : []
            ),
            ...coming.map((writId, at) => ({
                writId,
                label: writName(writId),
                picked: false,
                at,
                of: coming.length,
                unseen: true
            }))
        ]
    })
    writsOverLimit: number | undefined = $derived(this.atWill.overLimit)
    mapVeiled: boolean = $derived(
        (this.writsStand && (this.writFan !== undefined || this.drawnWrits.dealt.length > 0)) ||
            (this.writsOverLimit !== undefined && this.atWill.pick === undefined)
    )
    private movingWrits(fan: WritFanView): readonly WritId[] {
        const joinsTheBack = this.layout.upright
        return [...writsAt(fan, 'over'), ...(joinsTheBack ? writsAt(fan, 'kept') : [])].map(
            ({ writId }) => writId
        )
    }
    /** R-3.11.3 */
    favoursPopup: FlowPopup | undefined = $derived.by(() => {
        const popup = this.favours.popup
        if (!popup) {
            return undefined
        }
        return {
            ...popup,
            ...(this.favours.declinable
                ? { decline: { label: 'No favours', press: () => this.chooseNoFavours() } }
                : {})
        }
    })
    commitPanel: CommitPanel | undefined = $derived(this.commitAttack.panel)

    /** R-4.8.2, R-X.1 */
    private stagedCounts: ReadonlyMap<string, number> = $derived(
        new Map(
            [...(this.commitPanel?.goodsLeft ?? [])].map(([good, count]) => [`good:${good}`, count])
        )
    )
    nourishPanel: NourishPanel | undefined = $derived(this.nourish.panel)
    discPanel: DiscPanel | undefined = $derived(this.disc.panel)
    atWillPanel: AtWillPanel | undefined = $derived(this.atWill.panel)

    /**
     * R-3.14.1, R-3.14.2 Derived for the asked seat alone, so no other seat's view reads its hand
     * (R-3.14-H1).
     */
    boardAnswer: BoardAnswer | undefined = $derived.by(() => {
        if (this.isViewingHistory) {
            return undefined
        }
        const attack = this.deciding(ActionType.AnswerAttack)
        if (attack) {
            return attackAnswerOf(attack, (flip) => {
                void this.answerAttack(flip)
            })
        }
        const starve = this.answerStarve.answer
        const { flow } = this.gameState
        if (!starve || !flow.starve) {
            return undefined
        }
        const { spaceId, targetPlayerId, role } = flow.starve
        return {
            kind: 'starve',
            target: markerTarget(spaceId, targetPlayerId, role),
            holds: starve.holds,
            chip: royalImmunityChip(starve.short),
            ...(starve.payable
                ? {
                      press: () => {
                          void this.pressRoyalImmunity()
                      }
                  }
                : {}),
            cross: {
                label: LetItGo,
                press: () => {
                    void this.answerStarveWith(false)
                }
            }
        }
    })

    /** R-3.14.2 Or it asks for the tile that brings the food. */
    async pressRoyalImmunity() {
        if (this.answerStarve.pressImmunity() === 'send') {
            await this.answerStarveWith(true)
        }
    }

    watchingPanel: WatchingPanel | undefined = $derived.by(() =>
        this.isViewingHistory
            ? undefined
            : watchingPanelOf({
                  state: this.gameState,
                  viewerId: this.myPlayerId
              })
    )

    /**
     * docs/hidden-information.md: the line reads nothing of the state. A reader named undefined is
     * nobody's seat, as a finished game's one screen for all seats has it, and stays nobody's.
     */
    actionLine(
        action: GameAction,
        { viewerId }: { readonly viewerId: string | undefined } = { viewerId: this.myPlayerId }
    ): string | undefined {
        return describeAction(action, this.lineView(viewerId))
    }

    /** For a screen reader alone, where only its number tells two forests apart. */
    actionName(action: GameAction, viewerId: string | undefined): string | undefined {
        const call = gameCallOf(action)
        return call
            ? `${gameCallDescription(call, (id) => this.getPlayerName(id))}.`
            : describeAction(action, this.lineView(viewerId, spaceLabel))
    }

    stepPicture: StepPicture | undefined = $derived.by(() => {
        const { step, viewerId } = this.historyLog
        return step && stepPicture(step, { viewerId, hostView: this.isViewingHost })
    })

    stepWords(step: StepShown): string {
        const { viewerId } = this.historyLog
        return stepWords(step, this.lineView(viewerId), (action) =>
            gameCallOf(action) ? this.actionName(action, viewerId) : undefined
        )
    }

    stepName({ told }: StepShown): string {
        const { viewerId } = this.historyLog
        return told.actions.flatMap((action) => this.actionName(action, viewerId) ?? []).join(' · ')
    }

    private lineView(viewerId: string | undefined, placeName?: PlaceName): ActionLineView {
        const seats = () => this.gameState.players.map(({ playerId }) => playerId)
        return {
            viewerId,
            hostView: this.isViewingHost,
            nameOf: (id) => this.getPlayerName(id),
            dummyName: (rowId) => this.colourPaintOf(dummyRowColour(this.gameState, rowId)).owner,
            // Read only by the line that names them, so no other line follows the state.
            get seats() {
                return seats()
            },
            ...(placeName ? { placeName } : {})
        }
    }

    /** R-4.4-H5 */
    previousSeatLine: string | undefined = $derived.by(() => {
        if (this.isViewingHistory) {
            return undefined
        }
        const turns = this.gameState.turnManager.series
        const last = this.actions.findLast((action) =>
            isDecisionPress(action, turnSeatAt(turns, action))
        )
        // R-3.14.1 Defend played in turn says itself: the card stands played and its +1 lands.
        return last && !isPlayDefend(last) ? this.actionName(last, this.myPlayerId) : undefined
    })

    /** R-4.12 */
    dawnTable: DawnTableView | undefined = $derived(
        this.landscapes.panel === undefined ? this.dawnTally.table : undefined
    )

    /** R-6.2 */
    private runShows: boolean = $derived(
        this.ending !== undefined && (this.endRun.plays || this.endRun.over)
    )

    dawnEpoch: Epoch | undefined = $derived(
        this.runShows ? undefined : (this.dawnTally.plays ?? this.dawnTable?.epoch)
    )

    scoresStand: boolean = $derived(this.dawnTable !== undefined || this.runShows)

    /** R-6.2 From the first of the final scores on. */
    gameEnds: boolean = $derived(this.runShows || this.gameState.result !== undefined)

    /** R-6.1, R-6.2 */
    endTable: EndTableView | undefined = $derived.by(() => {
        const { ending, dawnTable, beforeLastDawn } = this
        if (ending && this.runShows) {
            const { moment } = this.endRun
            return moment
                ? runEndTable(ending.view, ending.turns, moment)
                : wholeEndTable(ending.view)
        }
        if (dawnTable) {
            return dawnTable.epoch === LastEpoch && beforeLastDawn
                ? dawnEndTable(beforeLastDawn, dawnTable)
                : undefined
        }
        return this.gameEnd && wholeEndTable(this.gameEnd, this.endColumn)
    })

    /** R-6.1, R-6.2 */
    private standings: ReadonlyMap<string, SeatStanding> | undefined = $derived.by(() => {
        const { ending, beforeLastDawn } = this
        if (ending && this.runShows) {
            const { moment } = this.endRun
            const { rows, winners } = ending.view
            const ahead = moment?.leading ?? winners
            const told = moment?.told ?? true
            return new Map(
                rows.map(({ playerId, score }) => {
                    const leading = ahead.includes(playerId)
                    const now = moment?.scores[playerId] ?? score
                    return [playerId, { score: now, leading, won: leading && told }]
                })
            )
        }
        const { table } = this.dawnTally
        if (table?.epoch !== LastEpoch || !beforeLastDawn) {
            return undefined
        }
        const scores = table.rows.map(({ playerId, total }) => ({
            playerId,
            score: (beforeLastDawn[playerId] ?? 0) + total
        }))
        const ahead = seatsAhead(scores)
        return new Map(
            scores.map(({ playerId, score }) => [
                playerId,
                { score, leading: ahead.includes(playerId), won: false }
            ])
        )
    })

    /** R-6.2, R-6.3 */
    gameEnd: GameEndView | undefined = $derived.by(() =>
        this.isViewingHistory || this.scoresStand || !this.gameState.result
            ? undefined
            : gameEndOf(this.actions)
    )

    /** R-6.2 Nothing at a step of the History. */
    private endCounted: EndCounted | undefined = $derived(
        this.gameEnd && endCountedOf(this.actions, this.gameState, this.colourOf)
    )

    endColumns: ReadonlySet<PressedColumn> = $derived(
        this.endCounted ? pressedColumns(this.endCounted) : new Set<PressedColumn>()
    )

    endColumn: PressedColumn | undefined = $derived(
        this.endCounted ? this.columnPressed : undefined
    )

    private stageNow: StageShown | undefined = $derived.by(() => {
        const { endCounted, endColumn } = this
        if (endCounted && endColumn) {
            const scale = this.boardScale
            const { columnSeen } = this
            const isAsSeen = columnSeen && Math.abs(columnSeen.scale / scale - 1) <= ChipScaleMatch
            const table = isAsSeen ? columnSeen : { scale }
            return stageShown(endColumn, endCounted, { ...table, phone: this.layout.phone })
        }
        return this.endRun.tabs ? this.stageOnMap : undefined
    })

    /** In seconds. */
    stageSeconds: number = $derived(this.endColumn ? TurnSeconds : (this.endRun.tabs?.seconds ?? 0))

    /** R-6.2 */
    stageTabs: readonly StageTab[] = $derived(this.stageNow?.tabs ?? [])

    stageLit: readonly GlowSource[] | undefined = $derived(
        this.runShows || this.endColumn ? this.stageTabs.map(({ box }) => box) : undefined
    )

    /** R-6.2 */
    endPurses: readonly EndPurse[] | undefined = $derived(this.stageNow?.purses)

    /** R-4.4.3 */
    endCharters: readonly TurnedCharter[] | undefined = $derived(
        this.endColumn || this.endRun.tabs
            ? this.stageNow?.charters
            : this.endRun.shows === 'charters'
              ? this.stageOnMap?.charters
              : undefined
    )

    endDark: boolean = $derived(this.endColumn === 'charters' || this.endRun.dark)

    /** R-6.3 */
    endWinners: readonly string[] = $derived.by(() => {
        if (this.ending && this.runShows && !this.isViewingHistory) {
            const { moment } = this.endRun
            return !moment || moment.told ? this.ending.view.winners : []
        }
        if (this.isViewingHistory || this.dawnEpoch !== undefined || !this.gameState.result) {
            return []
        }
        const called = this.gameCall ? this.gameState.winningPlayerIds : []
        return this.gameEnd?.winners ?? called
    })

    /** R-4.12.3, R-6.2 */
    dawnPlaceKept: boolean = $derived(
        this.dawnTally.placed ||
            this.runShows ||
            this.gameEnd !== undefined ||
            (this.myPlayerId !== undefined &&
                !this.isViewingHistory &&
                this.gameState.machineState === MachineState.CollectingLandscapes)
    )

    /** R-6.1 No hand is chosen again once the last dawn has come. */
    handReturns: boolean = $derived(
        !this.runShows && (this.dawnEpoch ?? sunray(this.gameState.epoch).epoch) < LastEpoch
    )

    deckNote: string | undefined = $derived.by(() =>
        this.myPlayerId && !this.isViewingHistory
            ? deckNoteOf(this.gameState, this.myPlayerId)
            : undefined
    )

    actionPanel: ActionPanelView = $derived(actionPanelOf(this))

    async pressDraftChoice(choice: { readonly press?: () => void }) {
        if (choice.press) {
            const feeding = this.feedsNow
            choice.press()
            const { atWill, offTurnDiscard } = this
            if (offTurnDiscard.sendsNow) {
                try {
                    await this.sendTurnPlay(offTurnDiscard.sendsNow)
                } finally {
                    offTurnDiscard.sent()
                }
            } else if (atWill.answersLimit) {
                try {
                    await this.sendCardPlay(atWill.sendsNow)
                } finally {
                    atWill.sent()
                }
            } else if (feeding && atWill.spendsTile) {
                // R-4.4-H1 One that came to nothing would go with the next press of what feeds.
                try {
                    await this.sendTurnPlay(atWill.sendsNow)
                } finally {
                    atWill.unspend()
                }
            } else if (atWill.sendsNow) {
                await this.sendAtWill(atWill.sendsNow)
            } else {
                await this.sendCardPlay(this.disc.sendsNow)
            }
        }
    }

    private tabDiscard: Promise<void> = Promise.resolve()

    /**
     * Pressed while another tab's writ flies, it waits for it, and sends only if its own still
     * stands.
     */
    async pressDiscardTab({ playerId }: MatView, writId: WritId) {
        this.tabDiscard = this.discardAfter(this.tabDiscard, playerId, writId)
        await this.tabDiscard
    }

    private async discardAfter(earlier: Promise<void>, playerId: string, writId: WritId) {
        await Promise.allSettled([earlier])
        await this.waitForVisibleTransitionSettled()
        const mat = this.theirWrits ?? this.mat
        const writ =
            mat?.playerId === playerId ? mat.writs.find((one) => one.writId === writId) : undefined
        if (writ?.discard) {
            await this.pressDraftChoice({ press: writ.discard })
            await this.waitForVisibleTransitionSettled()
        }
    }

    /** R-4.4-H1 */
    async sendFollowUp(draft: FollowUpDraft) {
        const { play } = this[draft]
        await (CardFollowUps.includes(draft) ? this.sendCardPlay(play) : this.sendTurnPlay(play))
    }

    /** R-4.4.1 */
    async pressWrit(writId: WritId) {
        const puts = writsAt(this.writFan, 'kept').some((writ) => writ.writId === writId)
        this.drawnWrits.setOff(puts ? 'back' : 'keep')
        if (this.keepWrits.pressWrit(writId) === 'send') {
            const { play } = this.keepWrits
            await this.sendOrAskAgain(this.keepWrits, () => this.sendCardPlay(play))
        }
    }

    /** R-3.10.2 */
    async pressShovels() {
        if (this.keepWrits.pressShovels() === 'send') {
            await this.sendCardPlay(this.keepWrits.shovelsPlay)
        }
    }

    /** R-3.10.2 */
    async declineShovels() {
        if (this.writFan?.shovels) {
            await this.sendCardPlay(this.keepWrits.play)
        }
    }

    /** R-3.11.3 */
    async chooseNoFavours() {
        if (this.favours.popup) {
            await this.sendCardPlay({
                build: (maker) => maker.createPlayerAction(ChooseFavours, { favours: null })
            })
        }
    }

    /** R-4.10.2 */
    async storeSulfur({ toBarrel }: SulfurSplit) {
        if (this.sulfurSplits) {
            const group = storeSulfurGroup(this.gameState)
            await this.sendCardPlay({
                build: (maker) =>
                    maker.createPlayerAction(StoreSulfur, {
                        toBarrel,
                        ...(group ? { simultaneousGroupId: group } : {})
                    })
            })
        }
    }

    /** R-3.14.1 An ask never answers itself. */
    async answerAttack(flipDefend: boolean) {
        const context = this.deciding(ActionType.AnswerAttack)
        const offer = context && answerAttackOffer(context.state, context.playerId)
        if (offer && (!flipDefend || offer.holdsDefend)) {
            await this.applyAction(
                this.createPlayerAction(AnswerAttack, { revealsInfo: true, flipDefend })
            )
        }
    }

    /** R-3.14.1, R-3.14.2 */
    async answerWithCard(kind: ActionCardKind) {
        const answer = this.boardAnswer
        if (!answer?.press || kind !== this.bottomHand?.answering?.lit) {
            return
        }
        await (answer.kind === 'attack' ? this.answerAttack(true) : this.pressRoyalImmunity())
    }

    /** R-3.14.2 */
    async answerStarveWith(royalImmunity: boolean) {
        await this.sendTurnPlay(this.answerStarve.playOf(royalImmunity))
    }
}
