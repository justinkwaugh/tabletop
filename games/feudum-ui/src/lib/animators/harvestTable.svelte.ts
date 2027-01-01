import type { GameAction } from '@tabletop/common'
import type { TransitionKind } from '@tabletop/frontend-components'
import { isChooseFavours, isHarvest } from '@tabletop/feudum'
import type { FlowPopup } from '$lib/model/cardFlows.js'
import {
    dealtOutOf,
    harvestShown,
    type DealtGoods,
    type HarvestChange,
    type HarvestedFarm
} from '$lib/model/harvestDeal.js'

export const SplitStandsSeconds = 0.5

export class HarvestTable {
    popup: FlowPopup | undefined = $state.raw()
    /** R-3.11 */
    farm: HarvestedFarm | undefined = $state.raw()

    stands: boolean = $derived(this.farm !== undefined && this.popup !== undefined)

    sent(action: GameAction, popup: FlowPopup | undefined): () => void {
        if (isHarvest(action)) {
            this.farm = { spaceId: action.spaceId, deciderId: action.playerId }
        }
        const held =
            popup && (isHarvest(action) || isChooseFavours(action))
                ? this.withoutAnswers(popup)
                : undefined
        this.popup = held
        const { farm } = this
        return () => {
            if (this.popup === held) {
                this.popup = undefined
            }
            if (this.farm === farm) {
                this.farm = undefined
            }
        }
    }

    show(change: HarvestChange & { readonly kind: TransitionKind }): DealtGoods | undefined {
        const { action, viewerId, kind } = change
        if (isChooseFavours(action) && action.playerId === viewerId && this.popup?.goods) {
            return dealtOutOf(this.popup)
        }
        const shown = harvestShown(change)
        const played = kind === 'own-action' || kind === 'other-action'
        // A step through the history asks nothing.
        if (!shown || (shown.dealt.kind === 'into' && !played)) {
            return undefined
        }
        this.farm = shown.farm
        this.popup = shown.popup
        return shown.dealt
    }

    goodsLeave() {
        this.farm = undefined
    }

    settle() {
        this.popup = undefined
        this.farm = undefined
    }

    private withoutAnswers(popup: FlowPopup): FlowPopup {
        const { decline: _decline, send: _send, close: _close, ...rest } = popup
        return rest
    }
}
