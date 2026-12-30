import type { StagedSelectionState } from '@tabletop/frontend-components'
import {
    KeepWrits,
    keepWritsOffer,
    reasonKeepWritsRefused,
    type Good,
    type TileId,
    type WritId
} from '@tabletop/feudum'
import type { ActionCardKind } from '@tabletop/feudum'
import type { ChipArt } from './boardOffer.js'
import type { FlowPlay } from './cardFlows.js'
import type { TurnContext } from './cardModes.js'
import { DeciderDraft, playUnless } from './deciderDraft.svelte.js'
import { withLoneChoice } from './stagedDraft.svelte.js'
import { coverSpends, type TilePayment } from './tileCover.js'
import { writName } from './writLabels.js'

export type KeepWritsValues = {
    /** R-4.4.1 */
    keep: readonly WritId[]
    /** R-3.10.2, R-4.4-H1 */
    asks: true
    /** R-4.4-H1 */
    cover: readonly TileId[]
}

export const KeepWritsStageOrder: readonly (keyof KeepWritsValues)[] = ['keep', 'asks', 'cover']

export interface FanWrit {
    readonly writId: WritId
    readonly label: string
    readonly picked: boolean
    /** R-4.4.1 */
    readonly at: 'over' | 'kept' | 'card'
}

export interface OverWrit extends Pick<FanWrit, 'writId' | 'label' | 'picked'> {
    readonly at: number
    readonly of: number
    readonly unseen: boolean
}

/** R-3.10.2 */
export interface ShovelsChip {
    readonly label: string
    readonly art: readonly ChipArt[]
    /** R-4.4-H1 */
    readonly short?: true
    readonly asks?: true
}

export interface WritFanView {
    readonly card?: ActionCardKind
    /** R-4.4.1 */
    readonly keep: number
    readonly writs: readonly FanWrit[]
    /** R-3.10.2 */
    readonly shovels?: ShovelsChip
}

export type WritPress = 'staged' | 'send' | undefined

/** R-4.4.1, R-3.10.2 */
export class KeepWritsDraft extends DeciderDraft<KeepWritsValues> {
    constructor(contextOf: () => TurnContext | undefined, decisionOf?: () => string | undefined) {
        super(KeepWritsStageOrder, contextOf, decisionOf)
    }

    private needs({ state, playerId }: TurnContext): readonly Good[] {
        return keepWritsOffer(state, playerId)?.shovelsAndSwords?.wildTileNeeded ? ['iron'] : []
    }

    protected override withAutos(
        stored: StagedSelectionState<KeepWritsValues>,
        context: TurnContext
    ): StagedSelectionState<KeepWritsValues> {
        const { state, playerId } = context
        const offer = keepWritsOffer(state, playerId)
        if (!offer) {
            return stored
        }
        return withLoneChoice<KeepWritsValues, 'keep'>(
            stored,
            KeepWritsStageOrder,
            'keep',
            offer.drawn.length === offer.keep ? [offer.drawn] : []
        )
    }

    /** R-4.4.1 The draw's others go under the deck. */
    play: FlowPlay | undefined = $derived.by(() => {
        const context = this.contextOf()
        if (!context) {
            return undefined
        }
        const keep = [...(this.value('keep') ?? [])]
        return playUnless(
            reasonKeepWritsRefused(context.state, context.playerId, { keep }),
            (maker) => maker.createPlayerAction(KeepWrits, { keep })
        )
    })

    /** R-3.10.2 */
    shovelsPlay: FlowPlay | undefined = $derived.by(() => {
        const context = this.contextOf()
        if (!context) {
            return undefined
        }
        const data = {
            keep: [...(this.value('keep') ?? [])],
            shovelsAndSwords: true as const,
            ...this.wildTiles(context)
        }
        return playUnless(reasonKeepWritsRefused(context.state, context.playerId, data), (maker) =>
            maker.createPlayerAction(KeepWrits, data)
        )
    })

    private wildTiles(context: TurnContext) {
        const cover = this.value('cover') ?? []
        return cover.length > 0 ? { wildTiles: coverSpends(cover, this.needs(context)) } : {}
    }

    /** R-4.4-H1 */
    tilePayment: TilePayment | undefined = $derived.by(() => {
        const context = this.contextOf()
        if (!context || !this.value('asks')) {
            return undefined
        }
        return {
            needs: this.needs(context),
            cover: this.value('cover') ?? [],
            stage: (cover) => {
                this.push('cover', cover)
            }
        }
    })

    /** R-3.10.2 */
    get paidPlay(): FlowPlay | undefined {
        return this.tilePayment ? this.shovelsPlay : undefined
    }

    /** R-4.4.1 */
    pressWrit(writId: WritId): WritPress {
        const context = this.contextOf()
        const offer = context && keepWritsOffer(context.state, context.playerId)
        if (!context || !offer || !offer.drawn.includes(writId)) {
            return undefined
        }
        const shovels = offer.shovelsAndSwords !== undefined
        if (this.entry('keep')?.source === 'auto') {
            return shovels ? undefined : 'send'
        }
        const keep = this.value('keep') ?? []
        if (keep.includes(writId)) {
            this.push(
                'keep',
                keep.filter((id) => id !== writId)
            )
            return 'staged'
        }
        if (keep.length >= offer.keep) {
            return undefined
        }
        const after = [...keep, writId]
        this.push('keep', after)
        return after.length === offer.keep && !shovels ? 'send' : 'staged'
    }

    /** R-3.10.2, R-4.4-H1 */
    pressShovels(): WritPress {
        if (!this.fan?.shovels) {
            return undefined
        }
        if (this.shovelsPlay) {
            return 'send'
        }
        if (this.value('asks')) {
            this.clearFrom('asks')
        } else {
            this.set('asks', true)
        }
        return 'staged'
    }

    fan: WritFanView | undefined = $derived.by(() => {
        const context = this.contextOf()
        const offer = context && keepWritsOffer(context.state, context.playerId)
        if (!context || !offer) {
            return undefined
        }
        const keep = this.value('keep') ?? []
        const owed = this.needs(context).length > (this.value('cover') ?? []).length
        const { played } = context.state.getPlayerState(context.playerId)
        const shovels = offer.shovelsAndSwords
        const full = keep.length >= offer.keep
        const card = played.at(-1)?.kind
        // The press that sends, and a keep with nothing to choose, leave their writs over the map.
        const manual = this.entry('keep')?.source === 'manual'
        const put = manual ? (full && !shovels ? keep.slice(0, -1) : keep) : []
        const rest = manual && full && shovels ? 'card' : 'over'
        return {
            ...(card ? { card } : {}),
            keep: offer.keep,
            writs: offer.drawn.map((writId) => ({
                writId,
                label: writName(writId),
                picked: keep.includes(writId),
                at: put.includes(writId) ? 'kept' : rest
            })),
            ...(shovels && full
                ? {
                      shovels: {
                          label: `Keep, then Shovels & Swords · 1 iron${owed ? ', short' : ''} · draw ${shovels.draw} more`,
                          art: [{ kind: 'good', good: 'iron' }],
                          ...(owed ? { short: true } : {}),
                          ...(owed && this.value('asks') ? { asks: true } : {})
                      }
                  }
                : {})
        }
    })
}
