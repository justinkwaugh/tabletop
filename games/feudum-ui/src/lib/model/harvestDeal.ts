import type { GameAction } from '@tabletop/common'
import {
    beadValue,
    chooseFavoursOffer,
    type ChooseFavoursOffer,
    type Good,
    type GoodCounts,
    Goods,
    type HydratedFeudumGameState,
    isHarvest,
    type SpaceId,
    titled
} from '@tabletop/feudum'
import { spaceTarget } from './boardOffer.js'
import type { FlowPopup, PanelChoice } from './cardFlows.js'
import type { CostPiece } from './costTab.js'

export interface DealtGood {
    readonly row: string
    readonly good: Good
}

/** R-3.11.1, R-3.11.2 */
export interface HarvestSplit {
    readonly playerId: string
    readonly farm: readonly DealtGood[]
    readonly seat: readonly DealtGood[]
}

export type DealtGoods =
    | { readonly kind: 'into'; readonly goods: readonly DealtGood[] }
    | ({ readonly kind: 'out-of' } & Omit<HarvestSplit, 'playerId'>)

export interface HarvestedFarm {
    readonly spaceId: SpaceId
    readonly deciderId: string
}

export interface HarvestShown {
    readonly farm: HarvestedFarm
    readonly popup: FlowPopup
    readonly dealt: DealtGoods
}

export interface HarvestChange {
    readonly to: HydratedFeudumGameState
    readonly action?: GameAction
    readonly viewerId?: string
}

function goodsOf(counts: Readonly<GoodCounts>): readonly DealtGood[] {
    return Goods.flatMap((good) =>
        Array.from({ length: counts[good] }, (_, at) => ({
            row: `${titled(good)} ${at + 1}`,
            good
        }))
    )
}

/** R-3.11.3 */
export function favoursCost(
    state: HydratedFeudumGameState,
    playerId: string,
    offer: ChooseFavoursOffer,
    filled: number
): readonly CostPiece[] {
    const [bead] = state.getPlayerState(playerId).beads
    return [
        ...(offer.beads > 0 && bead !== undefined
            ? [{ kind: 'beads' as const, count: offer.beads, bead: beadValue(bead) }]
            : []),
        { kind: 'pips', filled, of: offer.favours }
    ]
}

/** R-3.11.3 */
export function favoursDealt(
    state: HydratedFeudumGameState,
    playerId: string,
    offer: ChooseFavoursOffer,
    picks: readonly DealtGood[] = [],
    press?: (good: DealtGood) => void
): FlowPopup {
    return {
        anchor: spaceTarget(offer.spaceId),
        goods: true,
        declineOutside: true,
        cost: favoursCost(state, playerId, offer, picks.length),
        choices: goodsOf(offer.drawn).map((dealt): PanelChoice => ({
            label: dealt.row,
            art: { kind: 'good', good: dealt.good },
            picked: picks.some(({ row }) => row === dealt.row),
            ...(press ? { press: () => press(dealt) } : {})
        }))
    }
}

/** R-3.11.3 */
export function dealtOutOf({ choices }: Pick<FlowPopup, 'choices'>): DealtGoods {
    const goods = (taken: boolean) =>
        choices.flatMap(({ label, art, picked }): DealtGood[] =>
            art?.kind === 'good' && picked === taken ? [{ row: label, good: art.good }] : []
        )
    return { kind: 'out-of', seat: goods(true), farm: goods(false) }
}

/**
 * docs/hidden-information.md: read off the recorded Action, so nothing of a draw shows before it
 * (R-3.11).
 */
export function harvestShown({ to, action, viewerId }: HarvestChange): HarvestShown | undefined {
    if (!isHarvest(action) || !action.metadata) {
        return undefined
    }
    const harvested = { spaceId: action.spaceId, deciderId: action.playerId }
    if (action.mode === 'inspect') {
        const offer =
            viewerId !== undefined && viewerId === action.playerId
                ? chooseFavoursOffer(to, viewerId)
                : undefined
        if (viewerId === undefined || !offer) {
            return undefined
        }
        const popup = favoursDealt(to, viewerId, offer)
        return {
            farm: harvested,
            popup: { ...popup, unseen: true },
            dealt: { kind: 'into', goods: goodsOf(offer.drawn) }
        }
    }
    const { drawn, favours } = action.metadata
    const seat = favours ? goodsOf(favours) : []
    const isOfSeat = ({ row }: DealtGood) => seat.some((one) => one.row === row)
    const farm = goodsOf(drawn).filter((dealt) => !isOfSeat(dealt))
    // R-1.1-H1 An empty haversack gives none.
    if (farm.length + seat.length === 0) {
        return undefined
    }
    return {
        farm: harvested,
        popup: {
            anchor: spaceTarget(action.spaceId),
            choices: [],
            split: { playerId: action.playerId, farm, seat }
        },
        dealt: { kind: 'out-of', seat, farm }
    }
}
