import {
    getStagedSelectionEntry,
    getStagedSelectionValue,
    pushStagedSelectionValue,
    setStagedSelectionValue,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import {
    ActionType,
    atWillOffers,
    discardWritOffers,
    cardOf,
    cardPlayOffers,
    dejaVuCover,
    ForfeitCard,
    MachineState,
    moveOffers,
    reasonForfeitRefused,
    type ActionCardKind,
    type CardPlayInput,
    type Good,
    type HydratedFeudumGameState,
    type RepeatMode,
    type CardPlayOffers,
    type SpaceId,
    type TileId
} from '@tabletop/feudum'
import {
    flowOf,
    TurnStageOrder,
    type FlowInput,
    type FlowPick,
    type FlowPlay,
    type FlowView,
    guildCardMode,
    improveCardMode,
    type PanelChoice,
    type TurnDraftValues,
    type TurnPresser,
    type TurnStage,
    pickIn
} from './cardFlows.js'
import {
    cardModes,
    improvable,
    loneMode,
    type CardAction,
    type CardMode,
    type TurnContext
} from './cardModes.js'
import { primaryLabel, sendsOnPress } from './confirmingSend.js'
import { heldPawns } from './heldPawns.js'
import { nothingLeft } from './nothingLeft.js'
import { coverSpends, type CoveredPayment } from './tileCover.js'
import type { BoardTarget, StagePick } from './boardOffer.js'
import { StagedDraft, withLoneChoice } from './stagedDraft.svelte.js'

type TurnStages = StagedSelectionState<TurnDraftValues>

export interface TurnPrimary {
    readonly label: string
    readonly named?: string
    readonly enabled: boolean
    readonly ready?: true
}

export interface TurnCardRow {
    readonly kind: ActionCardKind
    readonly label: string
    readonly picked: boolean
    readonly press: () => void
    readonly lights: () => readonly BoardTarget[]
}

/** R-3.15, R-3.15.2 */
export interface ReplayFan {
    readonly cards: readonly ActionCardKind[]
    readonly lit: readonly ActionCardKind[]
    readonly dejaVu: readonly ActionCardKind[]
}

/** R-3.15.2, R-4.3-H3 */
export interface DejaVuChip {
    readonly label: string
    readonly short?: true
    readonly asks?: true
}

export const DejaVuLabel = 'Déjà Vu · 1 saltpeter'

/** R-3.15.2 */
const DejaVuNeeds: readonly Good[] = ['saltpeter']

export interface TurnPanel {
    readonly slot: readonly ActionCardKind[]
    readonly cards: readonly TurnCardRow[]
    /** R-3.15 */
    readonly fan?: ReplayFan
    /** R-3.15.2 */
    readonly dejaVu?: DejaVuChip
    readonly modes: readonly PanelChoice[]
    /** R-3.13-H1, R-3.15 The engine refuses every other mode. */
    readonly forfeitOnly: boolean
    readonly fact?: string
    /** R-3.7 */
    readonly spoken?: string
    /** R-3.2 */
    readonly forfeit?: string
    /** R-3.3 Present while the pouch holds an unused sulfur and no card is picked. */
    readonly two?: { readonly on: boolean }
    /** R-3.3 */
    readonly raised?: ActionCardKind
    readonly onCard: boolean
    readonly flow?: FlowView
    readonly primary?: TurnPrimary
}

export const OnCardModes: readonly CardAction[] = [
    ActionType.Tax,
    ActionType.Migrate,
    ActionType.Influence,
    ActionType.Improve,
    ActionType.TendLandscape,
    ActionType.Harvest,
    ActionType.Move,
    ActionType.Conquer
]

/** R-3.9.1, R-3.9.3, R-3.16, R-3.16.3 Two ways share one pick, so the card has no mode rows. */
const SharedPick: readonly ActionCardKind[] = ['improve', 'guild']

function cardMode(
    context: TurnContext,
    kind: ActionCardKind | undefined,
    modes: readonly CardMode[],
    spaceId: SpaceId | undefined,
    input: CardPlayInput
): CardAction | undefined {
    if (kind && SharedPick.includes(kind)) {
        const open = modes.filter(({ refusal }) => !refusal).map(({ action }) => action)
        return kind === 'guild'
            ? guildCardMode(open)
            : improveCardMode(context, open, spaceId, input)
    }
    return loneMode(modes)
}

/** R-3.3 The second waits for the first's Action. */
interface QueuedSecond {
    readonly first: ActionCardKind
    readonly second: ActionCardKind
    readonly played: number
}

/** R-3.2 The rules stay in the logic's offers. */
export class TurnDraft extends StagedDraft<TurnDraftValues> implements TurnPresser {
    private readonly seeing: TurnStages = $derived.by(() => this.withLoneChoices(super.read()))
    private queued: QueuedSecond | undefined = $state.raw()

    constructor(
        private readonly contextOf: () => TurnContext | undefined,
        private readonly onReselect?: () => void,
        private readonly lightsOfHandOff?: (
            action: ActionType,
            context: TurnContext,
            input: CardPlayInput
        ) => readonly BoardTarget[],
        decisionOf?: () => string | undefined
    ) {
        super(TurnStageOrder, decisionOf)
    }

    /** R-X.1 Others and History View have no draft. */
    protected override read(): TurnStages {
        return this.seeing
    }

    private withLoneChoices(stored: TurnStages): TurnStages {
        const context = this.contextOf()
        if (!context) {
            return {}
        }
        const { state, playerId } = context
        const offers = cardPlayOffers(state, playerId)
        const second = this.heldSecond
        // R-3.3 The second of two picked together follows the first's Action, picked for the seat.
        let stages = second
            ? setStagedSelectionValue(stored, TurnStageOrder, 'card', second, 'auto')
            : withLoneChoice<TurnDraftValues, 'card'>(
                  stored,
                  TurnStageOrder,
                  'card',
                  // R-4.4-H1, R-4.4-H5 A lone card stays a press while at-will or a discard can act.
                  atWillOffers(state, playerId).length > 0 ||
                      discardWritOffers(state, playerId).length > 0
                      ? []
                      : offers.cards.map(({ kind }) => kind)
              )
        const input = this.inputOf(stages, offers)
        const modeNow = this.openMode(stages, context, input)
        const space = this.stageValue(stages, 'space')
        if (modeNow === ActionType.Improve) {
            const offer = improvable(context, input).find((row) => row.spaceId === space)
            stages = withLoneChoice<TurnDraftValues, 'guild'>(
                stages,
                TurnStageOrder,
                'guild',
                offer?.feudumGuilds ?? []
            )
        }
        return stages
    }

    /** R-3.3 */
    private readonly heldSecond: ActionCardKind | undefined = $derived.by(() => {
        const context = this.contextOf()
        if (!context || getStagedSelectionEntry(super.read(), 'card')) {
            return undefined
        }
        return this.queuedSecond(context, cardPlayOffers(context.state, context.playerId))
    })

    /** R-3.3 */
    override get allManual(): boolean {
        const stages = this.read()
        return TurnStageOrder.every(
            (stage) => stages[stage]?.source !== 'auto' || (stage === 'card' && this.lastInHand)
        )
    }

    private readonly lastInHand: boolean = $derived.by(() => {
        const context = this.contextOf()
        return (
            context !== undefined &&
            this.entry('card')?.source === 'auto' &&
            this.queuedSecond(context, cardPlayOffers(context.state, context.playerId)) ===
                undefined
        )
    })

    /** R-X.2 The last card sends on the seat's own press; with none to make, its tick sends it. */
    private sendsOnSeatsPress(play: FlowPlay): boolean {
        return sendsOnPress(this, play) && (!this.lastInHand || this.hasManual)
    }

    /** R-3.3 */
    protected override holdsPick(): boolean {
        return this.heldSecond !== undefined
    }

    /** R-3.3 The first stays played. */
    protected override letGoPick(): boolean {
        if (this.heldSecond === undefined) {
            return false
        }
        this.queued = undefined
        return true
    }

    /** R-3.3 */
    private queuedSecond(
        { state, playerId }: TurnContext,
        offers: CardPlayOffers
    ): ActionCardKind | undefined {
        const queued = this.queued
        if (!queued || !state.flow.turn?.secondCard) {
            return undefined
        }
        const { played } = state.getPlayerState(playerId)
        return played.length === queued.played + 1 &&
            played.at(-1)?.kind === queued.first &&
            offers.cards.some(({ kind }) => kind === queued.second)
            ? queued.second
            : undefined
    }

    /** R-3.15, R-4.3-H3 */
    private replayMode(stages: TurnStages, offers: CardPlayOffers): RepeatMode | undefined {
        const replay = this.stageValue(stages, 'replay')
        if (!replay) {
            return undefined
        }
        const offered = offers.repeats.find(({ kind }) => kind === replay)?.mode
        return offered ?? (this.shortKinds().includes(replay) ? 'deja-vu' : undefined)
    }

    /**
     * R-4.3-H3 The card must have a way to play once a tile, whichever it is, has gone for the
     * saltpeter.
     */
    private shortKinds(): readonly ActionCardKind[] {
        const context = this.contextOf()
        const covered = context && dejaVuCover(context.state, context.playerId)
        if (!covered) {
            return []
        }
        const wildTiles = coverSpends(covered.cover.tileIds, DejaVuNeeds)
        return covered.kinds.filter((kind) =>
            cardModes(context, kind, { asRepeat: 'deja-vu', wildTiles }).some(
                ({ refusal }) => !refusal
            )
        )
    }

    /** R-3.15.2, R-4.3-H3 */
    private asksDejaVuTile(stages: TurnStages): boolean {
        const replay = this.stageValue(stages, 'replay')
        return (
            replay !== undefined &&
            this.stageValue(stages, 'dejaVu') === true &&
            this.shortKinds().includes(replay)
        )
    }

    /** R-3.15.2, R-4.3-H3 */
    private waitsOnDejaVu(stages: TurnStages, offers: CardPlayOffers): boolean {
        return (
            this.replayMode(stages, offers) === 'deja-vu' &&
            (this.stageValue(stages, 'dejaVu') === undefined ||
                (this.asksDejaVuTile(stages) &&
                    this.stageValue(stages, 'dejaVuTile') === undefined))
        )
    }

    private inputOf(stages: TurnStages, offers: CardPlayOffers): CardPlayInput {
        const asRepeat = this.replayMode(stages, offers)
        const tile = this.asksDejaVuTile(stages) && this.stageValue(stages, 'dejaVuTile')
        return {
            ...(asRepeat ? { asRepeat } : {}),
            ...(tile ? { wildTiles: coverSpends([tile], DejaVuNeeds) } : {}),
            ...(this.stageValue(stages, 'secondCard') ? { secondCard: true } : {})
        }
    }

    private playedKind(stages: TurnStages): ActionCardKind | undefined {
        const card = this.stageValue(stages, 'card')
        return card === 'repeat' ? this.stageValue(stages, 'replay') : card
    }

    private modesOf(
        stages: TurnStages,
        context: TurnContext,
        input: CardPlayInput
    ): readonly CardMode[] {
        const kind = this.playedKind(stages)
        return kind ? cardModes(context, kind, input) : []
    }

    private openMode(
        stages: TurnStages,
        context: TurnContext,
        input: CardPlayInput
    ): CardAction | undefined {
        if (this.waitsOnDejaVu(stages, cardPlayOffers(context.state, context.playerId))) {
            return undefined
        }
        return (
            this.stageValue(stages, 'mode') ??
            cardMode(
                context,
                this.playedKind(stages),
                this.modesOf(stages, context, input),
                this.stageValue(stages, 'space'),
                input
            )
        )
    }

    private offers: CardPlayOffers | undefined = $derived.by(() => {
        const context = this.contextOf()
        return context && cardPlayOffers(context.state, context.playerId)
    })

    get holdsBoard(): boolean {
        const stages = this.selection
        return TurnStageOrder.slice(TurnStageOrder.indexOf('pawn')).some(
            (stage) => stages[stage]?.source === 'manual'
        )
    }

    get card(): ActionCardKind | undefined {
        return this.value('card')
    }

    cardInput: CardPlayInput = $derived.by(() =>
        this.offers ? this.inputOf(this.selection, this.offers) : {}
    )

    private modes: readonly CardMode[] = $derived.by(() => {
        const context = this.contextOf()
        return context ? this.modesOf(this.selection, context, this.cardInput) : []
    })

    mode: CardAction | undefined = $derived.by(() => {
        const context = this.contextOf()
        return context ? this.openMode(this.selection, context, this.cardInput) : undefined
    })

    flow: FlowView | undefined = $derived.by(() => {
        const context = this.contextOf()
        const { mode } = this
        if (!context || !mode) {
            return undefined
        }
        const flow: FlowInput = {
            ...context,
            input: this.cardInput,
            read: (stage) => this.value(stage)
        }
        const label = this.modes.find(({ action }) => action === mode)?.label ?? ''
        return flowOf(mode, flow, label)
    })

    pick<K extends TurnStage>(stage: K, value: TurnDraftValues[K]): void {
        if (this.value(stage) === value) {
            this.clearFrom(stage)
        } else {
            this.set(stage, value)
        }
        this.onReselect?.()
    }

    stack(stage: 'influence', value: TurnDraftValues['influence']): void {
        this.write(pushStagedSelectionValue(this.selection, TurnStageOrder, stage, value))
    }

    /** R-3.15.2, R-4.3-H3 */
    private dejaVuPayment: CoveredPayment | undefined = $derived.by(() => {
        const tile = this.value('dejaVuTile')
        return this.asksDejaVuTile(this.selection)
            ? { needs: DejaVuNeeds, cover: tile ? [tile] : [] }
            : undefined
    })

    /** R-4.4-H1 Déjà Vu's saltpeter first, then the card's own price. */
    payment: CoveredPayment | undefined = $derived.by(() => {
        const { dejaVuPayment: first } = this
        const own = this.flow?.payment
        return first && own
            ? { needs: [...first.needs, ...own.needs], cover: [...first.cover, ...own.cover] }
            : (own ?? first)
    })

    /** R-4.4-H1 Taking Déjà Vu's tile back takes what the card it opened had staged. */
    payWith(cover: readonly TileId[]): void {
        const replays = this.dejaVuPayment
        const [first] = cover
        const paid = this.value('dejaVuTile')
        if (replays && (paid === undefined || paid !== first)) {
            if (first && paid === undefined) {
                this.set('dejaVuTile', first)
            } else {
                this.clearFrom('dejaVuTile')
            }
            return
        }
        const own = replays ? cover.slice(replays.needs.length) : cover
        if (own.length > 0) {
            this.write(pushStagedSelectionValue(this.selection, TurnStageOrder, 'cover', own))
        } else {
            this.clearFrom('cover')
        }
    }

    /** R-3.3 */
    toggleSecondCard(): void {
        if (this.value('secondCard')) {
            this.clearFrom('secondCard')
        } else {
            this.set('secondCard', true)
        }
    }

    /** R-3.3 */
    raise(kind: ActionCardKind): void {
        this.queued = undefined
        this.pick('raised', kind)
    }

    /** R-3.3 */
    pair(first: ActionCardKind, second: ActionCardKind): void {
        const context = this.contextOf()
        if (!context) {
            return
        }
        const { played } = context.state.getPlayerState(context.playerId)
        this.queued = { first, second, played: played.length }
        this.pick('card', first)
    }

    /** R-3.3 */
    private waiting(card: ActionCardKind | undefined): ActionCardKind | undefined {
        const queued = this.queued
        return card && queued?.first === card && this.value('secondCard')
            ? queued.second
            : undefined
    }

    /** R-3.3 */
    waitingWith(state: HydratedFeudumGameState, playerId: string): ActionCardKind | undefined {
        const queued = this.queued
        const { played } = state.getPlayerState(playerId)
        const firstPlayed =
            queued !== undefined &&
            state.flow.turn?.secondCard === true &&
            state.machineState !== MachineState.PlayingCards &&
            played.length === queued.played + 1 &&
            played.at(-1)?.kind === queued.first
        return firstPlayed ? queued.second : this.waiting(this.card)
    }

    /** R-3.2 A Repeat is forfeited as itself. */
    get forfeitPlay(): FlowPlay | undefined {
        const context = this.contextOf()
        const { card } = this
        if (!context || !card) {
            return undefined
        }
        const secondCard = this.value('secondCard')
        const input = secondCard ? { secondCard } : {}
        return reasonForfeitRefused(context.state, context.playerId, card, input)
            ? undefined
            : {
                  build: (maker) => maker.createPlayerAction(ForfeitCard, { kind: card, ...input })
              }
    }

    private lightsOfMode(
        action: CardAction,
        label: string,
        card = this.value('card'),
        input = this.cardInput
    ): readonly BoardTarget[] {
        const context = this.contextOf()
        if (!context) {
            return []
        }
        const secondCard = this.value('secondCard')
        const replay = this.value('replay')
        const seeing: Partial<TurnDraftValues> = {
            ...(card ? { card } : {}),
            ...(secondCard ? { secondCard } : {}),
            ...(replay ? { replay } : {}),
            mode: action
        }
        const flow = flowOf(action, { ...context, input, read: (stage) => seeing[stage] }, label)
        return flow.handedOff
            ? (this.lightsOfHandOff?.(flow.handedOff, context, input) ?? [])
            : flow.picks.map(({ target }) => target)
    }

    private lightsOfCard(kind: ActionCardKind): readonly BoardTarget[] {
        const context = this.contextOf()
        if (!context || kind === 'repeat') {
            return []
        }
        const modes = cardModes(context, kind, this.cardInput)
        const action = cardMode(context, kind, modes, undefined, this.cardInput)
        const label = modes.find((mode) => mode.action === action)?.label
        return action && label ? this.lightsOfMode(action, label, kind) : []
    }

    /** R-3.15 */
    private lightsOfReplay(kind: ActionCardKind, asRepeat: RepeatMode): readonly BoardTarget[] {
        const context = this.contextOf()
        if (!context) {
            return []
        }
        const input = { ...this.cardInput, asRepeat }
        const modes = cardModes(context, kind, input)
        const action = cardMode(context, kind, modes, undefined, input)
        const label = modes.find((mode) => mode.action === action)?.label
        return action && label ? this.lightsOfMode(action, label, undefined, input) : []
    }

    /** R-3.7, R-4.2.4 */
    private get stuckPick(): StagePick | undefined {
        const context = this.panel?.spoken === undefined ? undefined : this.contextOf()
        return (
            context && {
                targets: heldPawns(
                    context.state,
                    moveOffers(context.state, context.playerId).pieces
                ),
                picked: [],
                stuck: true
            }
        )
    }

    cardPick: StagePick | undefined = $derived.by(() => {
        const { flow, stuckPick } = this
        if (stuckPick) {
            return stuckPick
        }
        return flow && (flow.picks.length > 0 || flow.landscape)
            ? {
                  targets: flow.picks.map(({ target, notes, decline, dashed }) => ({
                      target,
                      ...(notes ? { notes } : {}),
                      ...(decline ? { declines: true } : {}),
                      ...(dashed ? { dashed } : {})
                  })),
                  picked: flow.picked,
                  ...(flow.previews ? { previews: flow.previews } : {}),
                  ...(flow.landscape ? { landscape: flow.landscape } : {})
              }
            : undefined
    })

    pickOf(target: BoardTarget): FlowPick | undefined {
        return pickIn(this.flow, target)
    }

    anchorPick(target: BoardTarget): FlowPick | undefined {
        const { flow } = this
        return flow?.popup?.anchor === target
            ? flow.picks.find((pick) => pick.target === target)
            : undefined
    }

    get sendsNow(): FlowPlay | undefined {
        const { flow } = this
        return flow?.play && !flow.confirms && this.sendsOnSeatsPress(flow.play)
            ? flow.play
            : undefined
    }

    private get primary(): TurnPrimary | undefined {
        const { flow } = this
        if (
            !flow?.primaryName ||
            !(flow.confirms || (flow.play && !this.sendsOnSeatsPress(flow.play)))
        ) {
            return undefined
        }
        return {
            label: primaryLabel(flow.primaryName, flow.play),
            ...(flow.primaryNamed ? { named: primaryLabel(flow.primaryNamed, flow.play) } : {}),
            enabled: flow.play !== undefined,
            ...(flow.play && nothingLeft(flow) ? { ready: true } : {})
        }
    }

    /** R-3.15, R-3.15-H1, R-4.3-H3 Conquer and Defend never replay (R-3.5). */
    private replayFan(
        context: TurnContext,
        offers: CardPlayOffers,
        input: CardPlayInput
    ): ReplayFan {
        const { played } = context.state.getPlayerState(context.playerId)
        const cards = [...new Set(played.map(({ kind }) => kind))]
        const short = this.shortKinds()
        const offered = offers.repeats.filter(({ kind, mode }) =>
            cardModes(context, kind, { ...input, asRepeat: mode }).some(({ refusal }) => !refusal)
        )
        const modeOf = (kind: ActionCardKind): RepeatMode | undefined =>
            offered.find((offer) => offer.kind === kind)?.mode ??
            (short.includes(kind) ? 'deja-vu' : undefined)
        const lit = cards.filter((kind) => modeOf(kind) !== undefined)
        return {
            cards,
            lit,
            dejaVu: lit.filter((kind) => modeOf(kind) === 'deja-vu')
        }
    }

    /** R-3.15 */
    replay(kind: ActionCardKind): void {
        if (this.panel?.fan?.lit.includes(kind)) {
            this.pick('replay', kind)
        }
    }

    /** R-3.15.2 */
    payDejaVu(): void {
        if (this.panel?.dejaVu) {
            this.pick('dejaVu', true)
        }
    }

    /** R-3.15.2 */
    dropReplay(): void {
        if (this.value('replay')) {
            this.clearFrom('replay')
        }
    }

    replayLights(kind: ActionCardKind): readonly BoardTarget[] {
        const offer = this.offers?.repeats.find((repeat) => repeat.kind === kind)
        return offer?.mode === 'repeat' ? this.lightsOfReplay(kind, offer.mode) : []
    }

    /** R-3.15.2, R-4.3-H3 */
    private dejaVuChip(kind: ActionCardKind): DejaVuChip {
        return this.shortKinds().includes(kind)
            ? {
                  label: `${DejaVuLabel}, short`,
                  short: true,
                  ...(this.value('dejaVu') ? { asks: true } : {})
              }
            : { label: DejaVuLabel }
    }

    panel: TurnPanel | undefined = $derived.by(() => {
        const context = this.contextOf()
        const { offers } = this
        if (!context || !offers) {
            return undefined
        }
        const { state, playerId } = context
        const player = state.getPlayerState(playerId)
        const { card, mode, modes, flow, cardInput } = this
        const hand = offers.cards
        const first = state.flow.turn?.secondCard ? player.played.at(-1)?.kind : undefined
        const waiting = this.waiting(card)
        const slot = [
            ...(first ? [first] : []),
            ...(card ? [card] : []),
            ...(waiting ? [waiting] : [])
        ]
        const cards = hand.map(({ kind }): TurnCardRow => ({
            kind,
            label: cardOf(kind).printedName,
            picked: card === kind,
            press: () => {
                this.pick('card', kind)
            },
            lights: () => this.lightsOfCard(kind)
        }))
        if (!card) {
            const raised = this.value('raised')
            return {
                slot,
                cards,
                modes: [],
                forfeitOnly: false,
                onCard: false,
                ...(offers.secondCard ? { two: { on: this.value('secondCard') === true } } : {}),
                ...(raised ? { raised } : {})
            }
        }
        const logic = hand.find(({ kind }) => kind === card)
        const replay = this.value('replay')
        const fan =
            card === 'repeat' && !replay ? this.replayFan(context, offers, cardInput) : undefined
        const dejaVu =
            replay && this.waitsOnDejaVu(this.selection, offers)
                ? this.dejaVuChip(replay)
                : undefined
        const noneOpen = modes.length > 0 && modes.every(({ refusal }) => refusal)
        const notLast = logic?.forfeitOnly === true
        // R-3.15 Repeat is forfeit only with nothing lit among the round's cards.
        const forfeitOnly =
            card === 'repeat'
                ? fan
                    ? fan.lit.length === 0
                    : noneOpen && !dejaVu
                : notLast || noneOpen
        const fact = forfeitOnly ? this.forfeitFact(card, notLast, modes) : undefined
        const stuck = forfeitOnly && !notLast && modes.some((offered) => offered.stuck)
        const { primary } = this
        return {
            slot: replay ? [...slot, replay] : slot,
            cards,
            ...(fan ? { fan } : {}),
            ...(dejaVu ? { dejaVu } : {}),
            modes:
                forfeitOnly ||
                dejaVu ||
                SharedPick.includes(this.playedKind(this.selection) ?? card)
                    ? []
                    : modes
                          .filter(({ refusal }) => !refusal)
                          .map(({ action, label, shown, cost }): PanelChoice => ({
                              label,
                              ...(shown ? { shown } : {}),
                              ...(cost ? { cost } : {}),
                              picked: mode === action,
                              press: (draft: TurnPresser) => {
                                  draft.pick('mode', action)
                              },
                              lights: () => this.lightsOfMode(action, label)
                          })),
            forfeitOnly,
            onCard: mode !== undefined && OnCardModes.includes(mode),
            ...(fact && !stuck ? { fact } : {}),
            ...(stuck ? { spoken: fact } : {}),
            // R-3.2 Forfeiting Defend in turn could never beat its vp (known-deviations.md).
            ...(card === 'defend' && !forfeitOnly ? {} : { forfeit: 'Forfeit' }),
            ...(flow && !forfeitOnly ? { flow } : {}),
            ...(primary && !forfeitOnly ? { primary } : {})
        }
    })

    private stageValue<K extends TurnStage>(
        stages: TurnStages,
        stage: K
    ): TurnDraftValues[K] | undefined {
        return getStagedSelectionValue<TurnDraftValues, K>(stages, stage)
    }

    /** R-3.13-H1, R-3.15 */
    private forfeitFact(
        card: ActionCardKind,
        notLast: boolean,
        modes: readonly CardMode[]
    ): string | undefined {
        // R-3.15
        if (card === 'repeat') {
            return undefined
        }
        return notLast ? "Can't be played last." : modes.find(({ refusal }) => refusal)?.refusal
    }
}
