import {
    DiscardAnyTime,
    DiscardWrit,
    discardWritOffers,
    reasonDiscardWritRefused,
    type HydratedFeudumGameState,
    type WritId
} from '@tabletop/feudum'
import type { FlowPlay } from './cardFlows.js'
import { DeciderDraft, playUnless } from './deciderDraft.svelte.js'
import { writName } from './writLabels.js'
import type { MatView } from './writMat.js'

export type OffTurnDiscardValues = {
    seat: string
    /** R-4.4.4 */
    writ: WritId
}

export const OffTurnDiscardStageOrder: readonly (keyof OffTurnDiscardValues)[] = ['seat', 'writ']

export interface OffTurnDiscardContext {
    readonly state: HydratedFeudumGameState
    readonly seats: readonly string[]
    readonly nameOf: (playerId: string) => string
}

/** R-4.4-H5 */
export interface WritsPress {
    readonly open: boolean
    readonly label: string
    readonly press: () => void
}

/** R-4.4-H5 At any time, so on a shared screen another seat's writs open from its panel. */
export class OffTurnDiscardDraft extends DeciderDraft<OffTurnDiscardValues, OffTurnDiscardContext> {
    constructor(
        contextOf: () => OffTurnDiscardContext | undefined,
        decisionOf?: () => string | undefined
    ) {
        super(OffTurnDiscardStageOrder, contextOf, decisionOf)
    }

    openSeat: string | undefined = $derived.by(() => {
        const seat = this.value('seat')
        return seat && this.contextOf()?.seats.includes(seat) ? seat : undefined
    })

    sendsNow: FlowPlay | undefined = $derived.by(() => {
        const context = this.contextOf()
        const seat = this.openSeat
        const writId = this.value('writ')
        return context && seat && writId
            ? playUnless(reasonDiscardWritRefused(context.state, seat, writId), (maker) => ({
                  ...maker.createPlayerAction(DiscardWrit, { writId, ...DiscardAnyTime }),
                  playerId: seat
              }))
            : undefined
    })

    writs: MatView | undefined = $derived.by(() => {
        const context = this.contextOf()
        const seat = this.openSeat
        if (!context || !seat) {
            return undefined
        }
        return {
            playerId: seat,
            whose: context.nameOf(seat),
            writs: discardWritOffers(context.state, seat).map((writId) => ({
                writId,
                label: writName(writId),
                raised: false,
                discard: () => {
                    this.set('writ', writId)
                }
            }))
        }
    })

    pressOf(seat: string): WritsPress | undefined {
        const context = this.contextOf()
        if (!context?.seats.includes(seat)) {
            return undefined
        }
        const open = this.openSeat === seat
        return {
            open,
            label: `${context.nameOf(seat)}'s writs`,
            press: () => {
                this.close()
                if (!open) {
                    this.set('seat', seat)
                }
            }
        }
    }

    sent() {
        this.clearFrom('writ')
    }

    close() {
        this.clearFrom('seat')
    }
}
