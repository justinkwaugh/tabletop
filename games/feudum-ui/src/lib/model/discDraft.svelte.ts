import {
    GuildById,
    PlaceDisc,
    placeDiscOffer,
    PlayerDiscRoles,
    printedSpaceNumber,
    reasonPlaceDiscRefused,
    type GuildId,
    type PlaceDiscOffer
} from '@tabletop/feudum'
import { discTarget, type BoardTarget } from './boardOffer.js'
import type { FlowPick, FlowPlay } from './cardFlows.js'
import type { TurnContext } from './cardModes.js'
import { sendsOnPress } from './confirmingSend.js'
import { reeveSpaceOf, type ReeveSpace } from './reeveSpot.js'
import { DeciderDraft, draftChoice, playUnless, type DraftChoice } from './deciderDraft.svelte.js'

export type DiscValues = {
    /** R-4.7, R-4.9-H1, R-3.7.5 Optional, since discs are shared. */
    place: boolean
}

export const DiscStageOrder: readonly (keyof DiscValues)[] = ['place']

/** R-4.7, R-4.9-H1, R-3.7.5 */
export interface DiscAsk {
    readonly line: string
    /** R-4.9.2 */
    readonly covers?: string
    readonly freeDiscs: string
    readonly keep: DraftChoice
}

/** R-3.7.5, R-4.9-H1, R-4.7 */
export interface DiscOnBoard {
    readonly onBoard: true
}

export type DiscPanel = DiscAsk | DiscOnBoard

/** R-4.7, R-3.7.5, R-4.9-H1 R-3.7-H1 The voyage is asked only for the first placement. */
export class DiscDraft extends DeciderDraft<DiscValues> {
    constructor(contextOf: () => TurnContext | undefined, decisionOf?: () => string | undefined) {
        super(DiscStageOrder, contextOf, decisionOf)
    }

    private offer: PlaceDiscOffer | undefined = $derived.by(() => {
        const context = this.contextOf()
        return context && placeDiscOffer(context.state, context.playerId)
    })

    private refusal: string | undefined = $derived.by(() => {
        const context = this.contextOf()
        return context && reasonPlaceDiscRefused(context.state, context.playerId, true)
    })

    /** R-3.7.5, R-4.9-H1, R-4.7 */
    private onBoard: boolean = $derived(this.offer !== undefined && !this.refusal)

    /** R-4.7 */
    reeve: { readonly guild: GuildId; readonly space: ReeveSpace } | undefined = $derived.by(() => {
        const context = this.contextOf()
        const offer = this.offer
        if (!context || !this.onBoard || offer?.disc !== 'reeve') {
            return undefined
        }
        const space = reeveSpaceOf(context.state, context.playerId, offer.guildId)
        return space && { guild: offer.guildId, space }
    })

    get answer(): boolean | undefined {
        return this.value('place')
    }

    play: FlowPlay | undefined = $derived.by(() => {
        const context = this.contextOf()
        const place = this.value('place')
        if (!context || place === undefined) {
            return undefined
        }
        return playUnless(
            reasonPlaceDiscRefused(context.state, context.playerId, place),
            (maker) => maker.createPlayerAction(PlaceDisc, { place }),
            place && this.offer?.revealsInfo ? { revealsInfo: true } : undefined
        )
    })

    /** R-X.2 */
    sendsNow: FlowPlay | undefined = $derived.by(() =>
        this.play && (this.onBoard ? this.allManual : sendsOnPress(this, this.play))
            ? this.play
            : undefined
    )

    private choose(place: boolean): void {
        this.set('place', place)
    }

    /** R-4.7, R-4.9.1, R-3.7.5 */
    pickOf(target: BoardTarget): FlowPick | undefined {
        const context = this.contextOf()
        const offer = this.offer
        if (
            !context ||
            !offer ||
            this.refusal ||
            discTarget(context.state, context.playerId, offer) !== target
        ) {
            return undefined
        }
        return {
            target,
            press: () => {
                this.choose(true)
            },
            ...(this.onBoard
                ? {
                      decline: () => {
                          this.choose(false)
                      }
                  }
                : {})
        }
    }

    panel: DiscPanel | undefined = $derived.by(() => {
        const context = this.contextOf()
        const offer = this.offer
        if (!context || !offer) {
            return undefined
        }
        if (this.onBoard) {
            return { onBoard: true }
        }
        const free = context.state.freeDiscs(context.playerId)
        return {
            line: DiscDraft.questionOf(offer),
            ...(offer.disc === 'military'
                ? {
                      covers: `Space ${printedSpaceNumber(offer.space)} · covers −${Math.abs(offer.penalty)}`
                  }
                : {}),
            freeDiscs: `${free}/${PlayerDiscRoles.shared} discs free`,
            keep: {
                ...draftChoice('Keep the disc', false, () => {
                    this.choose(false)
                }),
                shown: 'Keep'
            }
        }
    })

    /**
     * R-4.4-H1, R-4.7 An at-will mandate made while placing may leave a reeve's seat with no rank a
     * reeve stands on there.
     */
    private static questionOf(offer: PlaceDiscOffer): string {
        switch (offer.disc) {
            case 'reeve': {
                return `Reeve in ${GuildById[offer.guildId].name}?`
            }
            case 'military': {
                return 'Service disc?'
            }
            case 'voyage': {
                return `Voyage space ${printedSpaceNumber(offer.space)}?`
            }
        }
    }
}
