import type { StagedSelectionState } from '@tabletop/frontend-components'
import type { BoundingBox } from '@tabletop/common'
import {
    type CardPlayInput,
    type CompletionCount,
    Feast,
    type FeastOffer,
    feastOffers,
    GuildAction,
    guildActionOffers,
    GuildById,
    type GuildFunctionName,
    type GuildId,
    GuildIds,
    type HydratedFeudumGameState,
    Spaces,
    type SpaceId,
    type TileId
} from '@tabletop/feudum'
import { functionStrip, tradeMedallion } from '$lib/utils/guildPrint.js'
import {
    benchOffer,
    feastBenchSource,
    guildBenchSource,
    loneChoices,
    type BenchOffer,
    type BenchPick,
    type BenchPresser,
    type BenchSeat,
    type BenchSource,
    type BenchStages
} from './benchOffer.js'
import {
    guildTarget,
    spaceTarget,
    type BoardTarget,
    type ChipArt,
    type ChipNote,
    type PickTarget,
    type StagePick
} from './boardOffer.js'
import {
    boardTradeOf,
    isBoardTrade,
    NoTrade,
    type BoardTradeView,
    type StagedTrade,
    type TameChoice,
    type TradePick,
    type TradePiece,
    type WineChoice,
    type WineTo
} from './boardTrade.js'
import type { FlowPick, FlowPlay, FlowPopup, PanelChoice } from './cardFlows.js'
import { pickIn } from './cardFlows.js'
import { feastInput, feastTiles, printedCost } from './cardModes.js'
import { farmTradeOf, type FarmTradeView, type RewardChoice } from './farmTrade.js'
import {
    guildPairOf,
    onTheBoard,
    pairedGuild,
    type GuildPairView,
    type PairFunction
} from './guildPair.js'
import { StagedDraft, withLoneChoice } from './stagedDraft.svelte.js'
import type { TilePayment } from './tileCover.js'
import { NoPlateChanges, type PlateChanges } from './tradeOnPlate.js'

export type GuildDraftValues = {
    /** R-3.16.3 */
    feastSpace: SpaceId
    /** R-4.3-H3 */
    sulfurTile: TileId
    /** R-3.16 */
    guild: GuildId
    /** R-3.16.3 */
    feastOf: { readonly opponentId: string; readonly guildId: GuildId }
    /** R-3.16.1 */
    fn: GuildFunctionName
    /** R-4.6.3 */
    trade: StagedTrade
    /** R-4.6.3 */
    farm: SpaceId
    split: number
    /** R-4.6.1 */
    picks: readonly BenchPick[]
    /** R-4.6.1 */
    count: CompletionCount
}

export const GuildStageOrder = [
    'feastSpace',
    'sulfurTile',
    'guild',
    'feastOf',
    'fn',
    'trade',
    'farm',
    'split',
    'picks',
    'count'
] as const satisfies readonly (keyof GuildDraftValues)[]
type MissingStages = Exclude<keyof GuildDraftValues, (typeof GuildStageOrder)[number]>
const stageCoverage: MissingStages extends never ? true : never = true
void stageCoverage

export type GuildStageName = 'guild' | 'grown' | 'pair' | 'map'

/** R-X.1 Present only while this seat's Guild card is played. */
export interface GuildContext {
    readonly state: HydratedFeudumGameState
    readonly playerId: string
    readonly nameOf: (playerId: string) => string
    /** R-3.3, R-3.15 */
    readonly input: CardPlayInput
    readonly cardManual: boolean
}

/** R-3.16.1, R-3.16.3 */
export interface GrownFunction {
    readonly fn: GuildFunctionName
    readonly box: BoundingBox
    readonly label: string
    readonly feast?: {
        readonly opponentId: string
        /** R-4.3-H3 */
        readonly short?: true
    }
    readonly press: () => void
}

const stagePickOf = ({ picks, instead = [], unlit, picked }: GuildView): StagePick => ({
    targets: [
        ...picks.map(({ target, notes }): PickTarget => ({
            target,
            ...(notes ? { notes } : {})
        })),
        ...instead.map(({ target }): PickTarget => ({ target, open: true })),
        ...unlit
    ],
    picked
})

/** R-3.16.3 */
interface FeastStrip {
    readonly opponentId: string
    readonly guildId: GuildId
    readonly fn: PairFunction
    readonly spaceIds: readonly SpaceId[]
}

type LoneOpen =
    | { readonly kind: 'own'; readonly fn: GuildFunctionName }
    | { readonly kind: 'feast'; readonly strip: FeastStrip }

export type GrownPiece = TradePiece & { readonly press?: () => void }

export type GrownWine = WineChoice & { readonly press: (to: WineTo) => void }

/** R-4.6.3 */
export type GrownTame = TameChoice & { readonly press: () => void; readonly decline: () => void }

export interface PlayedTrade {
    readonly done: boolean
    readonly ready?: true
    readonly most: number
    readonly bought: number
}

export interface GrownGuild {
    readonly guild: GuildId
    readonly opens: readonly GrownFunction[]
    /** R-3.16.3 */
    readonly feasts?: true
    readonly medallion?: BoundingBox
    readonly trade?: GrownTrade
    /** R-4.6.4, R-4.6.5 */
    readonly pair?: GuildPairView
}

export type GrownTrade = Omit<BoardTradeView, 'pieces' | 'wine' | 'tames'> & {
    readonly pieces: readonly GrownPiece[]
    readonly wine: readonly GrownWine[]
    readonly tames: readonly GrownTame[]
}

export interface GuildPanel {
    readonly line?: string
    readonly stage: GuildStageName
    /** R-4.3-H3 */
    readonly boardsWait?: true
    readonly popup?: FlowPopup
}

interface GuildView {
    readonly line?: string
    readonly stage: GuildStageName
    readonly boardsWait?: true
    readonly picks: readonly FlowPick[]
    readonly unlit: readonly PickTarget[]
    /** R-4.6.3 */
    readonly instead?: readonly FlowPick[]
    readonly picked: readonly BoardTarget[]
    readonly popup?: FlowPopup
}

interface GuildTable extends GuildContext {
    /** R-3.16, R-4.3-H3 */
    readonly short: boolean
    readonly feasts: readonly FeastOffer[]
}

/** R-4.3-H3 */
function guildTableOf(context: GuildContext, sulfurTile?: TileId): GuildTable {
    const { state, playerId } = context
    const input = sulfurTile ? feastInput(context, context.input, sulfurTile) : context.input
    return {
        ...context,
        input,
        short: feastTiles(context, input).length > 0,
        // R-4.3-H3
        feasts: feastOffers(state, playerId, feastInput(context, input))
    }
}

/** R-3.16, R-3.16.3, R-4.6 The rule is in the logic package; this holds the presses. */
export class GuildDraft extends StagedDraft<GuildDraftValues> {
    /** Read once: each reading of the feasts spends the tiles on a copy of the state. */
    private readonly table: GuildTable | undefined = $derived.by(() => {
        const context = this.contextOf()
        return context && guildTableOf(context, super.read().sulfurTile?.value)
    })

    private readonly seeing: StagedSelectionState<GuildDraftValues> = $derived.by(() =>
        this.withLoneChoices(super.read())
    )

    constructor(
        private readonly contextOf: () => GuildContext | undefined,
        decisionOf?: () => string | undefined
    ) {
        super(GuildStageOrder, decisionOf)
    }

    /** R-X.1 */
    protected override read(): StagedSelectionState<GuildDraftValues> {
        return this.seeing
    }

    /**
     * R-3.16 A lone function goes with the press on its board; every other stage filled alone waits
     * for the primary.
     */
    override get allManual(): boolean {
        const stages = this.read()
        const pressed = stages.guild?.source === 'manual'
        return GuildStageOrder.every(
            (stage) =>
                stages[stage]?.source !== 'auto' ||
                ((stage === 'fn' || stage === 'feastOf') && pressed)
        )
    }

    /** R-3.16.3 */
    private feastStrips(context: GuildTable, space: SpaceId | undefined): readonly FeastStrip[] {
        const strips: FeastStrip[] = []
        for (const offer of context.feasts) {
            const { fn } = offer
            // R-3.16.3 A feast is its holder's pull or push, by their rank: never a trade.
            if (offer.reason || fn === 'trade' || (space && offer.spaceId !== space)) {
                continue
            }
            const same = strips.findIndex(
                ({ opponentId, guildId }) =>
                    opponentId === offer.opponentId && guildId === offer.guildId
            )
            const strip = strips[same]
            if (strip) {
                strips[same] = { ...strip, spaceIds: [...strip.spaceIds, offer.spaceId] }
            } else {
                strips.push({
                    opponentId: offer.opponentId,
                    guildId: offer.guildId,
                    fn,
                    spaceIds: [offer.spaceId]
                })
            }
        }
        return strips
    }

    /** R-3.16.3 */
    private feastSpaces(context: GuildTable): readonly SpaceId[] {
        const spaces = this.feastStrips(context, undefined).flatMap(({ spaceIds }) => spaceIds)
        return Spaces.flatMap(({ id }) => (spaces.includes(id) ? [id] : []))
    }

    /** R-3.16, R-3.16.3, R-4.3-H3 */
    private litGuilds(
        context: GuildTable,
        stages: StagedSelectionState<GuildDraftValues>
    ): readonly GuildId[] {
        const space = stages.feastSpace?.value
        const feasts = this.feastStrips(context, space)
        const own = (space ? [] : guildActionOffers(context.state, context.playerId)).filter(
            ({ reason }) => !reason
        )
        if (own.length === 0 && context.short) {
            return []
        }
        return GuildIds.filter(
            (guildId) =>
                own.some((offer) => offer.guildId === guildId) ||
                feasts.some((strip) => strip.guildId === guildId)
        )
    }

    private withLoneChoices(
        stored: StagedSelectionState<GuildDraftValues>
    ): StagedSelectionState<GuildDraftValues> {
        const context = this.table
        if (!context) {
            return {}
        }
        const first = withLoneChoice<GuildDraftValues, 'guild'>(
            stored,
            GuildStageOrder,
            'guild',
            this.litGuilds(context, stored)
        )
        const opened = this.withLoneOpen(first, this.loneOpen(context, first))
        const source = this.sourceIn(context, opened)
        return source ? this.withLoneBench(context, source, opened) : opened
    }

    private withLoneOpen(
        stages: StagedSelectionState<GuildDraftValues>,
        lone: LoneOpen | undefined
    ): StagedSelectionState<GuildDraftValues> {
        if (lone?.kind === 'own') {
            return withLoneChoice<GuildDraftValues, 'fn'>(stages, GuildStageOrder, 'fn', [lone.fn])
        }
        if (lone?.kind === 'feast') {
            const { opponentId, guildId } = lone.strip
            return withLoneChoice<GuildDraftValues, 'feastOf'>(stages, GuildStageOrder, 'feastOf', [
                { opponentId, guildId }
            ])
        }
        return stages
    }

    /** R-3.16.1 */
    private openFunctions(
        context: GuildContext,
        guild: GuildId,
        stages: StagedSelectionState<GuildDraftValues> = this.selection
    ): readonly GuildFunctionName[] {
        if (stages.feastSpace) {
            return []
        }
        return guildActionOffers(context.state, context.playerId)
            .filter((offer) => offer.guildId === guild && !offer.reason)
            .map(({ fn }) => fn)
    }

    /**
     * However many spaces offer the feast, it asks nothing more: the space changes nothing a feast
     * does.
     */
    private loneOpen(
        context: GuildTable,
        stages: StagedSelectionState<GuildDraftValues>
    ): LoneOpen | undefined {
        const guild = stages.guild?.value
        if (!guild || stages.fn || stages.trade || stages.feastOf) {
            return undefined
        }
        const own = this.openFunctions(context, guild, stages)
        const feasts = this.feastStrips(context, stages.feastSpace?.value).filter(
            (strip) => strip.guildId === guild
        )
        const [only, ...more] = own
        if (feasts.length === 0) {
            return only && more.length === 0 && !(only === 'trade' && isBoardTrade(guild))
                ? { kind: 'own', fn: only }
                : undefined
        }
        const [strip, ...others] = feasts
        return strip && others.length === 0 && own.length === 0
            ? { kind: 'feast', strip }
            : undefined
    }

    /** R-3.16.3 The space changes nothing the feast does. */
    private feastSpaceOf(
        context: GuildTable,
        stages: StagedSelectionState<GuildDraftValues>,
        { opponentId, guildId }: GuildDraftValues['feastOf']
    ): SpaceId | undefined {
        const strip = this.feastStrips(context, undefined).find(
            (one) => one.opponentId === opponentId && one.guildId === guildId
        )
        const pressed = stages.feastSpace?.value
        return pressed && strip?.spaceIds.includes(pressed) ? pressed : strip?.spaceIds[0]
    }

    private withLoneBench(
        context: GuildContext,
        source: BenchSource,
        first: StagedSelectionState<GuildDraftValues>
    ): StagedSelectionState<GuildDraftValues> {
        const seat = this.seatOf(context)
        const stage = <TStage extends keyof GuildDraftValues>(
            stages: StagedSelectionState<GuildDraftValues>,
            name: TStage,
            value: GuildDraftValues[TStage] | undefined
        ) =>
            value === undefined
                ? stages
                : withLoneChoice<GuildDraftValues, TStage>(stages, GuildStageOrder, name, [value])
        const lone = (stages: StagedSelectionState<GuildDraftValues>) =>
            loneChoices(seat, source, this.benchStages(stages))
        const farm = stage(first, 'farm', lone(first).farm)
        const split = stage(farm, 'split', lone(farm).split)
        // R-3.16.3
        const picks = source.feast ? split : stage(split, 'picks', lone(split).picks)
        // R-4.6.1 Asked only where the two ways differ.
        return onTheBoard(source.fn) ? picks : stage(picks, 'count', lone(picks).count)
    }

    private seatOf({ state, playerId, nameOf, input }: GuildContext): BenchSeat {
        return { state, playerId, nameOf, input }
    }

    private benchStages(stages: StagedSelectionState<GuildDraftValues>): BenchStages {
        const { farm, split, picks, count } = stages
        return {
            picks: picks?.value ?? [],
            ...(farm ? { farm: farm.value } : {}),
            ...(split ? { takeFood: split.value } : {}),
            ...(count ? { count: count.value } : {})
        }
    }

    private sourceIn(
        context: GuildTable,
        stages: StagedSelectionState<GuildDraftValues>
    ): BenchSource | undefined {
        const seat = this.seatOf(context)
        const feastOf = stages.feastOf?.value
        if (feastOf) {
            const spaceId = this.feastSpaceOf(context, stages, feastOf)
            return spaceId ? feastBenchSource(seat, { spaceId, ...feastOf }) : undefined
        }
        const guild = stages.guild?.value
        const fn = stages.fn?.value
        return guild && fn ? guildBenchSource(seat, guild, fn) : undefined
    }

    private readonly presser: BenchPresser = {
        picks: (picks) => {
            this.push('picks', picks)
        },
        count: (count) => {
            this.set('count', count)
        }
    }

    /** R-3.16, R-4.6.1 */
    lightsOpening(context: GuildContext): readonly BoardTarget[] {
        return this.guildView(guildTableOf(context), {}).picks.map(({ target }) => target)
    }

    /** R-3.16.3, R-4.3-H3 */
    private feastCost(short: boolean): string {
        const cost = printedCost('guild')
        return cost ? `, ${cost}${short ? ', short' : ''}` : ''
    }

    /** R-3.16.3 */
    private feastNote(context: GuildTable, spaceId: SpaceId): ChipNote {
        const guests = new Set(
            this.feastStrips(context, spaceId).map(({ opponentId }) => opponentId)
        )
        const names = [...guests].map((playerId) => context.nameOf(playerId))
        const short = context.short
        return {
            kind: 'cost',
            label: `Feast with ${names.join(' or ')}${this.feastCost(short)}`,
            art: [
                ...[...guests].map((playerId): ChipArt => ({ kind: 'marker', playerId })),
                { kind: 'barrel', holds: 'sulfur', ...(short ? { short } : {}) }
            ]
        }
    }

    /** R-3.16, R-3.16.3, R-4.3-H3 */
    private guildView(
        context: GuildTable,
        stages: StagedSelectionState<GuildDraftValues> = this.selection
    ): GuildView {
        const lit = this.litGuilds(context, stages)
        const pressed = stages.feastSpace?.value
        const short = context.short
        const spaces = this.feastSpaces(context)
            .filter((spaceId) => short || spaceId !== pressed)
            .map((spaceId): FlowPick => ({
                target: spaceTarget(spaceId),
                notes: [this.feastNote(context, spaceId)],
                press: () => {
                    // R-4.3-H3 Whichever space the feast is made at.
                    const paid = stages.sulfurTile?.value
                    this.set('feastSpace', spaceId)
                    if (paid) {
                        this.set('sulfurTile', paid)
                    }
                }
            }))
        const askedAt = (guildId: GuildId): SpaceId | undefined =>
            short && this.openFunctions(context, guildId, stages).length === 0
                ? this.feastStrips(context, undefined).find((strip) => strip.guildId === guildId)
                      ?.spaceIds[0]
                : undefined
        return {
            stage: 'guild',
            ...(short && lit.length === 0 ? { boardsWait: true } : {}),
            picks: [
                ...lit.map((guildId): FlowPick => ({
                    target: guildTarget(guildId),
                    press: () => {
                        const spaceId = askedAt(guildId)
                        if (spaceId) {
                            this.set('feastSpace', spaceId)
                        } else {
                            this.set('guild', guildId)
                        }
                    }
                })),
                ...spaces
            ],
            unlit: GuildIds.filter((guildId) => !lit.includes(guildId)).map((guildId) => ({
                target: guildTarget(guildId),
                unlit: true
            })),
            picked: pressed ? [spaceTarget(pressed)] : []
        }
    }

    /** R-4.6.3 */
    private stageTrade(
        staged: StagedTrade,
        next: StagedTrade['picks'],
        wine: readonly GrownWine[]
    ) {
        const settled = Array.from(
            { length: Math.max(staged.wine.length, ...wine.map(({ index }) => index + 1)) },
            (_, index): WineTo | undefined =>
                staged.wine[index] ??
                (wine.some((choice) => choice.index === index) ? 'supply' : undefined)
        )
        this.set('trade', { picks: next, wine: settled })
    }

    private grownTrade(
        context: GuildContext,
        guild: GuildId,
        staged: StagedTrade
    ): GrownGuild['trade'] {
        if (!isBoardTrade(guild) || !this.openFunctions(context, guild).includes('trade')) {
            return undefined
        }
        const view = boardTradeOf(this.seatOf(context), guild, staged)
        const next = (pick: TradePick) => () => {
            this.stageTrade(staged, [...staged.picks, pick], wine)
        }
        const wine = view.wine.map((choice): GrownWine => ({
            ...choice,
            press: (to) => {
                const settled = Array.from(
                    { length: Math.max(staged.wine.length, choice.index + 1) },
                    (_, index) => (index === choice.index ? to : staged.wine[index])
                )
                this.set('trade', { picks: staged.picks, wine: settled })
            }
        }))
        const pieces = view.pieces.map((piece): GrownPiece =>
            piece.role === 'lit' ? { ...piece, press: next(piece.pick) } : piece
        )
        const tames = view.tames.map((choice): GrownTame => ({
            ...choice,
            press: next({ kind: 'tame', monster: choice.monster }),
            decline: next({ kind: 'decline', monster: choice.monster })
        }))
        return { ...view, pieces, wine, tames }
    }

    /** R-4.6.3 */
    private tradeNow: GrownTrade | undefined = $derived.by(() => {
        const context = this.table
        const { guild, fn, feastOf, feastSpace } = this.selection
        return context && guild && !fn && !feastOf && !feastSpace
            ? this.grownTrade(context, guild.value, this.value('trade') ?? NoTrade)
            : undefined
    })

    get onPlate(): PlateChanges {
        return this.tradeNow?.onPlate ?? NoPlateChanges
    }

    private grownOf(context: GuildTable, guild: GuildId): GrownGuild {
        const staged = this.value('trade') ?? NoTrade
        const trade = this.tradeNow
        const unstaged = staged.picks.length === 0
        const own = (unstaged ? this.openFunctions(context, guild) : [])
            .filter((fn) => !(fn === 'trade' && trade))
            .map((fn): GrownFunction => ({
                fn,
                box: fn === 'trade' ? tradeMedallion(guild) : functionStrip(guild, fn),
                label: `${GuildById[guild].name} ${fn}`,
                press: () => {
                    this.set('fn', fn)
                }
            }))
        // R-3.16.3
        const short = context.short
        const strips = this.feastStrips(context, this.value('feastSpace')).filter(
            (strip) => strip.guildId === guild
        )
        const feasts = (unstaged ? strips : []).map(
            ({ opponentId, fn, spaceIds }): GrownFunction => ({
                fn,
                box: functionStrip(guild, fn),
                label: `${GuildById[guild].name} ${fn}, feast with ${context.nameOf(opponentId)}${this.feastCost(short)}`,
                feast: { opponentId, ...(short ? { short } : {}) },
                press: () => {
                    if (short) {
                        this.set('feastSpace', spaceIds[0])
                    } else {
                        this.set('feastOf', { opponentId, guildId: guild })
                    }
                }
            })
        )
        return {
            guild,
            opens: [...own, ...feasts],
            ...(strips.length > 0 ? { feasts: true } : {}),
            ...(trade ? { medallion: tradeMedallion(guild), trade } : {})
        }
    }

    private grownView(context: GuildTable, guild: GuildId): GuildView {
        const staged = (this.value('trade') ?? NoTrade).picks.length > 0
        const boards = new Set(GuildIds.filter((id) => id !== guild).map(guildTarget))
        const swaps = (staged ? [] : this.guildView(context).picks).filter(({ target }) =>
            boards.has(target)
        )
        const dark = GuildIds.filter(
            (guildId) =>
                guildId !== guild && !swaps.some(({ target }) => target === guildTarget(guildId))
        )
        return {
            stage: 'grown',
            picks: swaps,
            unlit: dark.map((guildId) => ({ target: guildTarget(guildId), unlit: true })),
            picked: [guildTarget(guild)]
        }
    }

    /** R-4.6.3 */
    private deployView(guild: GuildId, trade: GrownTrade): GuildView {
        const staged = this.value('trade') ?? NoTrade
        return {
            line: GuildById[guild].name,
            stage: 'map',
            picks: (trade.deploy?.spaces ?? []).map((spaceId): FlowPick => ({
                target: spaceTarget(spaceId),
                press: () => {
                    this.stageTrade(staged, [...staged.picks, { kind: 'deploy', spaceId }], [])
                }
            })),
            unlit: [],
            picked: [guildTarget(guild)]
        }
    }

    private farmTrade(context: GuildContext): FarmTradeView {
        const { farm, split } = this.selection
        return farmTradeOf(this.seatOf(context), farm?.value, split?.value)
    }

    /** R-4.6.3, R-1.1-H2 */
    private rewardChoice({ takeFood, food, shillings, refusal }: RewardChoice): PanelChoice {
        const words = [
            ...(food > 0 ? [`${food} food`] : []),
            ...(shillings > 0 ? [`${shillings} ${shillings === 1 ? 'shilling' : 'shillings'}`] : [])
        ]
        return {
            label: words.join(', '),
            art: { kind: 'reward', food, shillings },
            picked: false,
            ...(refusal
                ? { refusal }
                : {
                      press: () => {
                          this.set('split', takeFood)
                      }
                  })
        }
    }

    /** R-4.6.3 */
    private farmView(context: GuildContext): GuildView {
        const { farm } = this.selection
        const view = this.farmTrade(context)
        const farms = view.farms.map(({ spaceId, sent, goods }): FlowPick => ({
            target: spaceTarget(spaceId),
            notes: [
                {
                    kind: 'gain',
                    haul: 'farm',
                    label: `${sent} goods`,
                    art: goods.map(({ good, count }) => ({ kind: 'good', good, count }))
                }
            ],
            press: () => {
                this.set('farm', spaceId)
            }
        }))
        return {
            line: GuildById.farmer.name,
            stage: 'map',
            ...(farm ? { picks: [], instead: farms } : { picks: farms }),
            unlit: [],
            picked: [guildTarget('farmer'), ...(farm ? [spaceTarget(farm.value)] : [])],
            // R-4.6.3
            ...(farm && view.rewards.length > 0
                ? {
                      popup: {
                          anchor: spaceTarget(farm.value),
                          pictures: true,
                          joined: 'farm',
                          choices: view.rewards.map((reward) => this.rewardChoice(reward))
                      }
                  }
                : {})
        }
    }

    private view: GuildView | undefined = $derived.by(() => {
        const context = this.table
        if (!context) {
            return undefined
        }
        const stages = this.selection
        const source = this.sourceIn(context, stages)
        if (source) {
            return this.farmerTrades(source) ? this.farmView(context) : this.pairView(source)
        }
        const guild = stages.guild?.value
        if (!guild) {
            return this.guildView(context)
        }
        const trade = this.tradeNow
        return trade?.deploy ? this.deployView(guild, trade) : this.grownView(context, guild)
    })

    grown: GrownGuild | undefined = $derived.by(() => {
        const context = this.table
        const guild = this.selection.guild?.value
        const stage = this.view?.stage
        if (!context || !guild) {
            return undefined
        }
        if (stage === 'pair' && this.pairNow) {
            return { guild, opens: [], pair: this.pairNow }
        }
        return stage === 'grown' ? this.grownOf(context, guild) : undefined
    })

    private pairView(source: BenchSource): GuildView {
        const guild = source.guildId
        const other = source.fn === 'trade' ? guild : pairedGuild(guild, source.fn)
        return {
            stage: 'pair',
            picks: [],
            unlit: GuildIds.filter((id) => id !== guild && id !== other).map((id) => ({
                target: guildTarget(id),
                unlit: true
            })),
            picked: [guildTarget(guild), guildTarget(other)]
        }
    }

    private pairBench: { bench: BenchOffer; source: BenchSource } | undefined = $derived.by(() => {
        const context = this.table
        const stages = this.selection
        const source = context && this.sourceIn(context, stages)
        if (!context || !source || !onTheBoard(source.fn)) {
            return undefined
        }
        const bench = benchOffer(
            this.seatOf(context),
            source,
            this.benchStages(stages),
            this.presser
        )
        return { bench, source }
    })

    private pairNow: GuildPairView | undefined = $derived.by(() => {
        const context = this.table
        const staged = this.pairBench
        return context && staged
            ? guildPairOf(
                  staged.bench,
                  this.benchStages(this.selection),
                  context.state,
                  context.playerId,
                  this.presser
              )
            : undefined
    })

    /** R-4.6.4, R-4.6.5, R-3.16.3 */
    private pairPlay(context: GuildContext): FlowPlay | undefined {
        const staged = this.pairBench
        if (!staged || !this.pairNow?.ready) {
            return undefined
        }
        const { input } = context
        const { guildId, fn, feast } = staged.source
        const { params, preview } = staged.bench
        return {
            revealsInfo: preview?.revealsInfo === true,
            build: (maker) =>
                feast
                    ? maker.createPlayerAction(Feast, { ...input, ...feast, guildId, params })
                    : maker.createPlayerAction(GuildAction, { ...input, guildId, fn, params })
        }
    }

    /** R-4.6.3 A feast is never a trade. */
    private farmerTrades(source: BenchSource): boolean {
        return source.guildId === 'farmer' && source.fn === 'trade'
    }

    private farmPlay(context: GuildContext): FlowPlay | undefined {
        const { params, preview } = this.farmTrade(context)
        const { input } = context
        return params
            ? {
                  revealsInfo: preview?.revealsInfo === true,
                  build: (maker) =>
                      maker.createPlayerAction(GuildAction, {
                          ...input,
                          guildId: 'farmer',
                          fn: 'trade',
                          params
                      })
              }
            : undefined
    }

    private farmContext(): GuildContext | undefined {
        const context = this.table
        const source = context && this.sourceIn(context, this.selection)
        return source && this.farmerTrades(source) ? context : undefined
    }

    private tradePlay(context: GuildContext, trade: GrownTrade): FlowPlay | undefined {
        if (trade.bought === 0 || !trade.preview || trade.preview.refused) {
            return undefined
        }
        const { input } = context
        const { guild: guildId, params } = trade
        return {
            revealsInfo: trade.preview.revealsInfo === true,
            build: (maker) =>
                maker.createPlayerAction(GuildAction, { ...input, guildId, fn: 'trade', params })
        }
    }

    /**
     * R-4.6.3 A sulfur waiting goes to the supply, and a monster with no space yet is left untamed.
     */
    get donePlay(): FlowPlay | undefined {
        const context = this.table
        const trade = this.tradeNow
        if (context && trade) {
            return this.tradePlay(context, trade)
        }
        if (context && this.pairNow) {
            return this.pairPlay(context)
        }
        const farming = this.farmContext()
        return farming ? this.farmPlay(farming) : undefined
    }

    get playedTrade(): PlayedTrade | undefined {
        const trade = this.tradeNow
        if (trade) {
            return {
                done: trade.bought > 0,
                ...(trade.complete ? { ready: true } : {}),
                most: trade.most,
                bought: trade.bought
            }
        }
        const pair = this.pairNow
        if (pair) {
            return {
                done: pair.ready,
                ...(pair.over ? { ready: true } : {}),
                most: pair.most,
                bought: pair.moved
            }
        }
        const farming = this.farmContext()
        if (!farming) {
            return undefined
        }
        return this.farmPlay(farming)
            ? { done: true, ready: true, most: 1, bought: 0 }
            : { done: false, most: 1, bought: 0 }
    }

    play: FlowPlay | undefined = $derived.by(() => {
        const context = this.table
        const trade = this.tradeNow
        if (context && trade) {
            return trade.complete ? this.tradePlay(context, trade) : undefined
        }
        if (context && this.pairNow) {
            // R-4.6.5, R-3.16.3
            return this.pairNow.endsAlone ? this.pairPlay(context) : undefined
        }
        const farming = this.farmContext()
        return farming ? this.farmPlay(farming) : undefined
    })

    /** R-X.2, R-3.16.3 */
    get sendsNow(): FlowPlay | undefined {
        const context = this.table
        const { play } = this
        const pressed =
            this.selection.feastOf !== undefined || (context?.cardManual === true && this.allManual)
        return play && pressed ? play : undefined
    }

    panel: GuildPanel | undefined = $derived.by(() => {
        const { view } = this
        if (!view) {
            return undefined
        }
        return {
            ...(view.line ? { line: view.line } : {}),
            stage: view.stage,
            ...(view.boardsWait ? { boardsWait: true } : {}),
            ...(view.popup ? { popup: view.popup } : {})
        }
    })

    /** R-4.3-H3 */
    get owedAt(): BoardTarget | undefined {
        const context = this.table
        const space = this.value('feastSpace')
        return context && space && context.short ? spaceTarget(space) : undefined
    }

    /** R-3.16, R-4.3-H3 */
    get payment(): TilePayment | undefined {
        const tileId = this.value('sulfurTile')
        return tileId !== undefined || this.owedAt
            ? {
                  needs: ['sulfur'],
                  cover: tileId ? [tileId] : [],
                  stage: ([paid]) => {
                      if (paid) {
                          this.set('sulfurTile', paid)
                      } else {
                          this.clearFrom('sulfurTile')
                      }
                  }
              }
            : undefined
    }

    pick: StagePick | undefined = $derived.by(() => {
        return this.view && stagePickOf(this.view)
    })

    meetingPick: StagePick | undefined = $derived.by(() => {
        const context = this.table
        const stage = this.view?.stage
        return context && stage && stage !== 'map'
            ? stagePickOf(this.guildView(context))
            : undefined
    })

    pickOf(target: BoardTarget): FlowPick | undefined {
        return (
            pickIn(this.view, target) ?? this.view?.instead?.find((pick) => pick.target === target)
        )
    }
}
