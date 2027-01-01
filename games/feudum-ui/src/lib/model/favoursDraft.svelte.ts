import {
    ChooseFavours,
    chooseFavoursOffer,
    goodCountsOf,
    reasonChooseFavoursRefused
} from '@tabletop/feudum'
import { spaceTarget } from './boardOffer.js'
import type { FlowPlay, FlowPopup } from './cardFlows.js'
import type { TurnContext } from './cardModes.js'
import { DeciderDraft, playUnless } from './deciderDraft.svelte.js'
import { favoursCost, favoursDealt, type DealtGood } from './harvestDeal.js'

export type FavoursValues = {
    /** R-3.11.3 */
    goods: readonly DealtGood[]
    /** R-4.10.2 */
    barrel: number
}

export const FavoursStageOrder: readonly (keyof FavoursValues)[] = ['goods', 'barrel']

/** R-3.11.3 */
export class FavoursDraft extends DeciderDraft<FavoursValues> {
    constructor(contextOf: () => TurnContext | undefined, decisionOf?: () => string | undefined) {
        super(FavoursStageOrder, contextOf, decisionOf)
    }

    play: FlowPlay | undefined = $derived.by(() => {
        const context = this.contextOf()
        if (!context) {
            return undefined
        }
        const favours = goodCountsOf((this.value('goods') ?? []).map(({ good }) => good))
        const barrel = this.value('barrel') ?? 0
        return playUnless(
            reasonChooseFavoursRefused(context.state, context.playerId, favours, barrel),
            (maker) =>
                maker.createPlayerAction(ChooseFavours, {
                    favours,
                    ...(barrel > 0 ? { sulfurToBarrel: barrel } : {})
                })
        )
    })

    /** R-3.11.3 Nothing is taken for the seat, however few ways there are. */
    goodsPopup: FlowPopup | undefined = $derived.by(() => {
        const context = this.contextOf()
        const offer = context && chooseFavoursOffer(context.state, context.playerId)
        const picks = this.value('goods') ?? []
        return (
            offer &&
            favoursDealt(context.state, context.playerId, offer, picks, (dealt) => {
                const others = picks.filter(({ row }) => row !== dealt.row)
                if (others.length < picks.length || picks.length < offer.favours) {
                    this.push('goods', others.length < picks.length ? others : [...picks, dealt])
                }
            })
        )
    })

    /** R-4.10.2 */
    popup: FlowPopup | undefined = $derived.by(() => {
        const context = this.contextOf()
        const offer = context && chooseFavoursOffer(context.state, context.playerId)
        if (!offer) {
            return undefined
        }
        const picks = this.value('goods') ?? []
        const barrelRoom = this.barrelRoom(picks, offer.favours, offer.sulfurToBarrel)
        if (barrelRoom === 0) {
            return this.goodsPopup
        }
        const barrel = this.value('barrel')
        return {
            anchor: spaceTarget(offer.spaceId),
            cost: favoursCost(context.state, context.playerId, offer, picks.length),
            choices: Array.from({ length: barrelRoom + 1 }, (_, count) => ({
                label: count === 0 ? 'Keep it all' : `${count} into the barrel`,
                picked: barrel === count,
                press: () => {
                    this.set('barrel', count)
                }
            }))
        }
    })

    /** R-3.11-H1 All or none. */
    get declinable(): boolean {
        return (this.value('goods') ?? []).length === 0
    }

    /** R-3.11.3 */
    sendsNow: FlowPlay | undefined = $derived.by(() => {
        const context = this.contextOf()
        const offer = context && chooseFavoursOffer(context.state, context.playerId)
        if (!offer || !this.allManual) {
            return undefined
        }
        const picks = this.value('goods') ?? []
        const asks = this.barrelRoom(picks, offer.favours, offer.sulfurToBarrel) > 0
        return picks.length === offer.favours && (!asks || this.value('barrel') !== undefined)
            ? this.play
            : undefined
    })

    /** R-4.10.2 */
    private barrelRoom(picks: readonly DealtGood[], favours: number, most: number): number {
        if (picks.length < favours) {
            return 0
        }
        return Math.min(picks.filter(({ good }) => good === 'sulfur').length, most)
    }
}
