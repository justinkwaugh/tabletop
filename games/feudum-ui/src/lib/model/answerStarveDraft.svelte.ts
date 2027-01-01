import {
    AnswerStarve,
    answerStarveOffer,
    reasonAnswerStarveRefused,
    type AnswerStarveOffer,
    type Good,
    type TileId
} from '@tabletop/feudum'
import type { FlowPlay } from './cardFlows.js'
import type { TurnContext } from './cardModes.js'
import { DeciderDraft, playUnless } from './deciderDraft.svelte.js'
import { coverSpends, type TilePayment } from './tileCover.js'

export type AnswerStarveValues = {
    /** R-3.14-H3 */
    asks: true
    /** R-3.14-H3 */
    cover: readonly TileId[]
}

export const AnswerStarveStageOrder: readonly (keyof AnswerStarveValues)[] = ['asks', 'cover']

/** R-3.14.2 */
export interface StarveAnswerView {
    readonly holds: boolean
    readonly payable: boolean
    /** R-3.14-H3 */
    readonly short: boolean
}

export class AnswerStarveDraft extends DeciderDraft<AnswerStarveValues> {
    constructor(contextOf: () => TurnContext | undefined, decisionOf?: () => string | undefined) {
        super(AnswerStarveStageOrder, contextOf, decisionOf)
    }

    /** R-3.14.2 */
    playOf(royalImmunity: boolean): FlowPlay | undefined {
        const context = this.contextOf()
        const offer = context && answerStarveOffer(context.state, context.playerId)
        if (!context || !offer) {
            return undefined
        }
        const wildTiles = royalImmunity
            ? coverSpends(this.value('cover') ?? [], this.needsOf(offer))
            : []
        return playUnless(
            reasonAnswerStarveRefused(context.state, context.playerId, royalImmunity, wildTiles),
            (maker) =>
                maker.createPlayerAction(AnswerStarve, {
                    revealsInfo: true,
                    royalImmunity,
                    ...(wildTiles.length > 0 ? { wildTiles } : {})
                }),
            offer
        )
    }

    /** R-3.14.2, R-3.14-H3 */
    pressImmunity(): 'send' | 'asked' | undefined {
        if (!this.answer?.payable) {
            return undefined
        }
        if (this.playOf(true)) {
            return 'send'
        }
        if (this.value('asks')) {
            this.clearFrom('asks')
        } else {
            this.set('asks', true)
        }
        return 'asked'
    }

    /** R-3.14-H3 */
    tilePayment: TilePayment | undefined = $derived.by(() => {
        const context = this.contextOf()
        const offer = context && answerStarveOffer(context.state, context.playerId)
        if (!offer || !this.value('asks')) {
            return undefined
        }
        return {
            needs: this.needsOf(offer),
            cover: this.value('cover') ?? [],
            stage: (cover) => {
                this.push('cover', cover)
            }
        }
    })

    /** R-3.14-H3 */
    get paidPlay(): FlowPlay | undefined {
        return this.tilePayment ? this.playOf(true) : undefined
    }

    answer: StarveAnswerView | undefined = $derived.by(() => {
        const context = this.contextOf()
        const offer = context && answerStarveOffer(context.state, context.playerId)
        if (!context || !offer) {
            return undefined
        }
        const { state, playerId } = context
        const { regionTiles } = state.getPlayerState(playerId)
        const needs = this.needsOf(offer)
        const anyTile = regionTiles.slice(0, needs.length)
        const payable =
            offer.holdsDefend &&
            !reasonAnswerStarveRefused(state, playerId, true, coverSpends(anyTile, needs))
        return {
            holds: offer.holdsDefend,
            payable,
            short: payable && needs.length > (this.value('cover') ?? []).length
        }
    })

    private needsOf(offer: AnswerStarveOffer): readonly Good[] {
        return offer.holdsDefend && offer.wildTileNeeded ? ['food'] : []
    }
}
