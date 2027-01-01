import {
    ActionType,
    DiscardAnyTime,
    DiscardWrit,
    discardWritOffers,
    type Good,
    type GuildId,
    type HydratedFeudumGameState,
    MachineState,
    type MandateAlternativeId,
    type PawnNumber,
    PlaceVessel,
    placeVesselOffers,
    PlayMandate,
    playMandateOffers,
    type PlayMandateOffer,
    reasonPlayMandateRefused,
    spaced,
    SpendRegionTile,
    spendRegionTileOffers,
    type TileId,
    type VesselType,
    type WritId,
    WritLimit
} from '@tabletop/feudum'
import {
    clearStagedSelectionAtOrAfter,
    getStagedSelectionValue,
    setStagedSelectionValue,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import { pawnTarget, type BoardTarget, type StagePick } from './boardOffer.js'
import type { FlowPick, FlowPlay } from './cardFlows.js'
import type { TurnContext } from './cardModes.js'
import { primaryLabel, sendsOnPress } from './confirmingSend.js'
import { DeciderDraft, draftChoice, playUnless, type DraftChoice } from './deciderDraft.svelte.js'
import type { PlateGood } from './ownPlate.js'
import { coverSpends, shortGoods, type TilePayment } from './tileCover.js'
import { tileName } from './tileName.js'
import type { TurnPrimary } from './turnDraft.svelte.js'
import { printedPart, sideOf } from './writHalves.js'
import { mandateChoiceLabel, writName } from './writLabels.js'
import {
    halfKey,
    halfTilesPay,
    mandatePayment,
    rewardPieces,
    turnedInPieces,
    type MatHalf,
    type MatView,
    type RaisedWrit
} from './writMat.js'

export interface MandatePick {
    readonly writId: WritId
    readonly alternative?: MandateAlternativeId
    readonly rewardGuild?: GuildId
    /** R-4.4-H4 */
    readonly vessel?: VesselType
}

export type AtWillValues = {
    writ: WritId
    mandate: MandatePick
    /** R-4.4-H1 */
    cover: readonly TileId[]
    discard: WritId
    tile: TileId
    good: { readonly good: Good; readonly sulfurToBarrel?: true }
    vessel: VesselType
    pawn: PawnNumber
}

export const AtWillStageOrder: readonly (keyof AtWillValues)[] = [
    'writ',
    'mandate',
    'cover',
    'discard',
    'tile',
    'good',
    'vessel',
    'pawn'
]

export interface AtWillContext extends TurnContext {
    readonly offered: readonly ActionType[]
    /** R-4.4-H1 */
    readonly cardPicked?: boolean
    /** R-4.3.3 */
    readonly tilesFeed?: boolean
}

export interface AtWillPanel {
    readonly primary: TurnPrimary
}

/** R-4.4-H1 */
export class AtWillDraft extends DeciderDraft<AtWillValues, AtWillContext> {
    constructor(contextOf: () => AtWillContext | undefined, decisionOf?: () => string | undefined) {
        super(AtWillStageOrder, contextOf, decisionOf)
    }

    /** R-4.3.3 */
    protected override withAutos(
        stages: StagedSelectionState<AtWillValues>,
        { tilesFeed }: AtWillContext
    ): StagedSelectionState<AtWillValues> {
        const staged = getStagedSelectionValue<AtWillValues, 'tile'>(stages, 'tile') !== undefined
        const chosen = getStagedSelectionValue<AtWillValues, 'good'>(stages, 'good') !== undefined
        return tilesFeed && staged && !chosen
            ? clearStagedSelectionAtOrAfter(stages, AtWillStageOrder, 'tile')
            : stages
    }

    letTileGo() {
        if (this.value('good') === undefined) {
            this.clearFrom('tile')
        }
    }

    /** R-4.4.2, R-4.4-H1 */
    private mandateOffers({ state, playerId }: AtWillContext) {
        return playMandateOffers(state, playerId).filter(({ refused }) => !refused)
    }

    /** R-4.4.2 What the logic refuses for a reason other than its goods is not drawn. */
    private halfOffers(context: AtWillContext, writId: WritId): readonly PlayMandateOffer[] {
        const { state, playerId } = context
        return playMandateOffers(state, playerId).filter(
            (offer) =>
                offer.writId === writId &&
                printedPart(writId, offer) !== undefined &&
                (!offer.refused ||
                    (!offer.wildTileNeeded &&
                        mandatePayment(state, playerId, offer).needs.length > 0))
        )
    }

    /** R-4.4-H1 */
    private halfPaidByTiles(context: AtWillContext): PlayMandateOffer | undefined {
        const writId = this.value('writ')
        const mandate = this.value('mandate')
        const halves = writId ? this.halfOffers(context, writId) : []
        return halfTilesPay(
            halves,
            mandate && halves.find((offer) => AtWillDraft.sameMandate(mandate, offer))
        )
    }

    /** R-4.4.2 */
    private mandateNow(context: AtWillContext): MandatePick | undefined {
        const mandate = this.value('mandate')
        const paid = !mandate && this.value('cover') ? this.halfPaidByTiles(context) : undefined
        return paid ? AtWillDraft.mandatePickOf(paid) : mandate
    }

    /** R-4.4-H1 */
    tilePayment: TilePayment | undefined = $derived.by(() => {
        const context = this.contextOf()
        const half = context && this.halfPaidByTiles(context)
        return (
            half && {
                ...mandatePayment(context.state, context.playerId, half, this.value('cover')),
                stage: (cover) => {
                    if (cover.length > 0) {
                        this.push('cover', cover)
                    } else {
                        this.clearFrom('cover')
                    }
                }
            }
        )
    })

    private discardOffers({ state, playerId, offered }: AtWillContext): readonly WritId[] {
        return offered.includes(ActionType.DiscardWrit) ? discardWritOffers(state, playerId) : []
    }

    /** R-4.4.4 */
    overLimit: number | undefined = $derived.by(() => {
        const context = this.contextOf()
        if (!context) {
            return undefined
        }
        const { state, playerId } = context
        return state.machineState === MachineState.DiscardingWrits &&
            state.activePlayerIds.includes(playerId)
            ? state.getPlayerState(playerId).writCount - WritLimit
            : undefined
    })

    private tileOffers({ state, playerId, offered }: AtWillContext) {
        return offered.includes(ActionType.SpendRegionTile)
            ? spendRegionTileOffers(state, playerId)
            : []
    }

    private vesselOffers({ state, playerId, offered }: AtWillContext) {
        return offered.includes(ActionType.PlaceVessel) ? placeVesselOffers(state, playerId) : []
    }

    play: FlowPlay | undefined = $derived.by(() => {
        const context = this.contextOf()
        if (!context) {
            return undefined
        }
        if (this.ofAWrit) {
            return this.writPlay(context)
        }
        return this.value('tile') ? this.tilePlay() : this.vesselPlay()
    })

    get answersLimit(): boolean {
        return this.overLimit !== undefined && this.value('discard') !== undefined
    }

    sent() {
        this.clearFrom('discard')
    }

    /** Its send has no button: a writ's half, its place under the deck, or its last answer sends. */
    get ofAWrit(): boolean {
        return this.value('writ') !== undefined || this.value('discard') !== undefined
    }

    /** R-X.2 A press sends even where it reveals: that Action is then where Undo stops. */
    sendsNow: FlowPlay | undefined = $derived.by(() =>
        this.play && (this.ofAWrit || sendsOnPress(this, this.play)) ? this.play : undefined
    )

    private writPlay(context: AtWillContext): FlowPlay | undefined {
        const discard = this.value('discard')
        if (discard) {
            return {
                build: (maker) =>
                    maker.createPlayerAction(DiscardWrit, { writId: discard, ...DiscardAnyTime })
            }
        }
        return this.mandatePlay(context)
    }

    /** R-4.4.2 */
    private mandatePlay(context: AtWillContext): FlowPlay | undefined {
        const { state, playerId } = context
        const mandate = this.mandateNow(context)
        const offer =
            mandate &&
            this.mandateOffers(context).find((row) => AtWillDraft.sameMandate(mandate, row))
        const payment = offer && mandatePayment(state, playerId, offer, this.value('cover'))
        if (!mandate || !offer || !payment || shortGoods(payment).length > 0) {
            return undefined
        }
        const { needs, cover } = payment
        const input = {
            ...mandate,
            ...(needs.length > 0 ? { wildTiles: coverSpends(cover, needs) } : {})
        }
        return playUnless(
            reasonPlayMandateRefused(state, playerId, input),
            (maker) => maker.createPlayerAction(PlayMandate, input),
            { revealsInfo: offer.revealsInfo }
        )
    }

    private tilePlay(): FlowPlay | undefined {
        const tileId = this.value('tile')
        const good = this.value('good')
        return tileId && good
            ? {
                  build: (maker) => maker.createPlayerAction(SpendRegionTile, { tileId, ...good })
              }
            : undefined
    }

    private vesselPlay(): FlowPlay | undefined {
        const vesselType = this.value('vessel')
        const pawn = this.value('pawn')
        return vesselType && pawn !== undefined
            ? { build: (maker) => maker.createPlayerAction(PlaceVessel, { vesselType, pawn }) }
            : undefined
    }

    private pressPiece<TStage extends 'tile' | 'vessel'>(
        stage: TStage,
        value: AtWillValues[TStage]
    ) {
        const picked = this.value(stage) === value
        this.clearFrom('writ')
        if (!picked) {
            this.set(stage, value)
        }
    }

    private pressWrit(writId: WritId) {
        const raised = this.value('writ') === writId
        this.clearFrom('writ')
        if (!raised) {
            this.set('writ', writId)
        }
    }

    /** R-4.4.4 */
    private pressDiscard(writId: WritId) {
        if (this.value('writ') !== writId) {
            this.clearFrom('writ')
        }
        this.set('discard', writId)
    }

    /** R-4.4.2 */
    private pressMandate(context: AtWillContext, mandate: MandatePick) {
        const picked = AtWillDraft.sameMandate(this.mandateNow(context), mandate)
        this.clearFrom('mandate')
        if (!picked) {
            this.set('mandate', mandate)
        }
    }

    /** R-4.3.3, R-4.10.2 */
    plateGoods: readonly PlateGood[] | undefined = $derived.by(() => {
        const context = this.contextOf()
        const tile = this.value('tile')
        if (!context || !tile) {
            return undefined
        }
        const offer = this.tileOffers(context).find(({ tileId }) => tileId === tile)
        const chosen = this.value('good')
        const { haversack } = context.state.supply
        return offer?.goods.flatMap((good): PlateGood[] => [
            {
                good,
                ...draftChoice(
                    `${good} ${haversack[good]}`,
                    chosen?.good === good && !chosen.sulfurToBarrel,
                    () => {
                        this.set('good', { good })
                    }
                )
            },
            ...(good === 'sulfur' && offer.sulfurToBarrel
                ? [
                      {
                          good,
                          intoBarrel: true as const,
                          ...draftChoice('Into the barrel', chosen?.sulfurToBarrel === true, () => {
                              this.set('good', { good, sulfurToBarrel: true })
                          })
                      }
                  ]
                : [])
        ])
    })

    /** R-4.3.3 */
    spend(tile: TileId, good: AtWillValues['good']) {
        const bare = clearStagedSelectionAtOrAfter(this.read(), AtWillStageOrder, 'writ')
        const staged = setStagedSelectionValue(bare, AtWillStageOrder, 'tile', tile, 'manual')
        this.write(setStagedSelectionValue(staged, AtWillStageOrder, 'good', good, 'manual'))
    }

    get spendsTile(): boolean {
        return this.sendsNow !== undefined && this.value('tile') !== undefined
    }

    unspend() {
        this.clearFrom('tile')
    }

    /** R-4.2.2 */
    plateChoice(
        piece: { readonly tileId: TileId } | { readonly vessel: VesselType }
    ): DraftChoice | undefined {
        const context = this.contextOf()
        if (!context || context.cardPicked || this.value('writ')) {
            return undefined
        }
        if ('tileId' in piece) {
            const { tileId } = piece
            return this.tileOffers(context).some((offer) => offer.tileId === tileId)
                ? draftChoice(`Spend ${tileName(tileId)}`, this.value('tile') === tileId, () => {
                      this.pressPiece('tile', tileId)
                  })
                : undefined
        }
        const offer = this.vesselOffers(context).find(
            ({ vesselType }) => vesselType === piece.vessel
        )
        if (!offer) {
            return undefined
        }
        return {
            ...draftChoice(
                `Place ${spaced(piece.vessel)}`,
                this.value('vessel') === piece.vessel,
                () => {
                    this.pressPiece('vessel', piece.vessel)
                }
            ),
            lights: () => offer.pawns.map((n) => pawnTarget(context.playerId, n))
        }
    }

    panel: AtWillPanel | undefined = $derived.by(() => {
        const primary = this.primaryOf()
        return primary ? { primary } : undefined
    })

    /** R-X.2 */
    private primaryOf(): TurnPrimary | undefined {
        const { play } = this
        if (!play || this.sendsNow || this.ofAWrit) {
            return undefined
        }
        const vessel = this.value('vessel') !== undefined
        return {
            label: primaryLabel(vessel ? 'Place' : 'Spend', play),
            ...(vessel ? { named: primaryLabel('Place vessel', play) } : {}),
            enabled: true
        }
    }

    /** R-4.2.2 */
    private picks: readonly FlowPick[] = $derived.by(() => {
        const context = this.contextOf()
        const vessel = this.value('vessel')
        if (!context || !vessel) {
            return []
        }
        const offer = this.vesselOffers(context).find(({ vesselType }) => vesselType === vessel)
        return (offer?.pawns ?? []).map((n) => ({
            target: pawnTarget(context.playerId, n),
            press: () => {
                this.set('pawn', n)
            }
        }))
    })

    get pick(): StagePick | undefined {
        return this.picks.length > 0
            ? { targets: this.picks.map(({ target }) => ({ target })), picked: [] }
            : undefined
    }

    pickOf(target: BoardTarget): FlowPick | undefined {
        return this.picks.find((pick) => pick.target === target)
    }

    private static mandatePickOf(offer: PlayMandateOffer): MandatePick {
        return {
            writId: offer.writId,
            ...(offer.alternative ? { alternative: offer.alternative } : {}),
            ...(offer.rewardGuild ? { rewardGuild: offer.rewardGuild } : {}),
            ...(offer.vessel ? { vessel: offer.vessel } : {})
        }
    }

    /** R-4.4.2, R-4.3.3 */
    private halvesOf(context: AtWillContext, writId: WritId): readonly MatHalf[] {
        const { state, playerId } = context
        const picked = this.mandateNow(context)
        const paid = this.halfPaidByTiles(context)
        return this.halfOffers(context, writId).flatMap((offer): MatHalf[] => {
            const box = printedPart(writId, offer)
            if (!box) {
                return []
            }
            const pick = AtWillDraft.mandatePickOf(offer)
            const isPicked = AtWillDraft.sameMandate(picked, pick)
            const cover = isPicked ? this.value('cover') : undefined
            return [
                {
                    key: halfKey(offer),
                    box,
                    side: sideOf(box),
                    costs: turnedInPieces(
                        offer.turnedIn,
                        mandatePayment(state, playerId, offer, cover)
                    ),
                    gives: rewardPieces(offer.reward),
                    label: `${writName(writId)}, ${mandateChoiceLabel(offer, context.state.supply)}`,
                    picked: isPicked,
                    ...(paid && AtWillDraft.sameMandate(pick, paid)
                        ? { awaited: true as const }
                        : {}),
                    ...(offer.refused
                        ? {}
                        : {
                              press: () => {
                                  this.pressMandate(context, pick)
                              }
                          })
                }
            ]
        })
    }

    private raisedOf(context: AtWillContext | undefined): RaisedWrit | undefined {
        const writId = this.value('writ')
        if (!context || !writId) {
            return undefined
        }
        return {
            writId,
            label: writName(writId),
            halves: this.halvesOf(context, writId),
            ...(this.discardOffers(context).includes(writId)
                ? {
                      under: () => {
                          this.set('discard', writId)
                      }
                  }
                : {}),
            lower: () => {
                this.clearFrom('writ')
            }
        }
    }

    /** docs/hidden-information.md: read from the seat's own projection alone. */
    matOf(state: HydratedFeudumGameState, playerId: string): MatView | undefined {
        const writs = state.getPlayerState(playerId).writs ?? []
        if (writs.length === 0) {
            return undefined
        }
        const context = this.contextOf()
        const live = context?.playerId === playerId ? context : undefined
        const playable = new Set(
            live
                ? this.mandateOffers(live)
                      .filter((offer) => printedPart(offer.writId, offer))
                      .map(({ writId }) => writId)
                : []
        )
        const discards = live ? this.discardOffers(live) : []
        const raised = this.raisedOf(live)
        return {
            playerId,
            writs: writs.map((writId) => ({
                writId,
                label: writName(writId),
                raised: raised?.writId === writId,
                ...(live && (playable.has(writId) || discards.includes(writId))
                    ? {
                          press: () => {
                              this.pressWrit(writId)
                          }
                      }
                    : {}),
                ...(this.overLimit !== undefined && discards.includes(writId)
                    ? {
                          discard: () => {
                              this.pressDiscard(writId)
                          }
                      }
                    : {})
            })),
            ...(raised ? { raised } : {})
        }
    }

    get raised(): WritId | undefined {
        return this.value('writ')
    }

    private static sameMandate(a: MandatePick | undefined, b: MandatePick): boolean {
        return (
            a?.writId === b.writId &&
            a.alternative === b.alternative &&
            a.rewardGuild === b.rewardGuild &&
            a.vessel === b.vessel
        )
    }
}
