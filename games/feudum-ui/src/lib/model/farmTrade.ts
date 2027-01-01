import {
    farmerTradeOffers,
    Goods,
    guildActionPreview,
    type Good,
    type GuildActionPreview,
    type GuildFunctionParams,
    type SpaceId
} from '@tabletop/feudum'
import type { BenchSeat } from './benchOffer.js'

/** R-4.6.3 */
export interface FarmPiece {
    readonly spaceId: SpaceId
    readonly sent: number
    readonly goods: readonly { readonly good: Good; readonly count: number }[]
}

/** R-4.6.3, R-1.1-H2 */
export interface RewardChoice {
    readonly takeFood: number
    readonly food: number
    readonly shillings: number
    readonly refusal?: string
}

export interface FarmTradeView {
    /** R-4.6.3 */
    readonly farms: readonly FarmPiece[]
    /** R-4.6.3 */
    readonly rewards: readonly RewardChoice[]
    readonly params?: GuildFunctionParams
    readonly preview?: GuildActionPreview
}

function previewOf({ state, playerId, input }: BenchSeat, params: GuildFunctionParams) {
    return guildActionPreview(state, playerId, {
        ...input,
        guildId: 'farmer',
        fn: 'trade',
        params
    })
}

function goodsOf(seat: BenchSeat, spaceId: SpaceId): FarmPiece['goods'] {
    const { goods } = seat.state.spaces[spaceId]
    return Goods.flatMap((good) => (goods[good] > 0 ? [{ good, count: goods[good] }] : []))
}

/** R-4.6.3, R-1.1-H2 */
export function farmTradeOf(seat: BenchSeat, farm?: SpaceId, takeFood?: number): FarmTradeView {
    const offers = farmerTradeOffers(seat.state, seat.playerId)
    const farms = offers
        .filter(({ spaceId }) => spaceId !== farm)
        .map(({ spaceId, sent }) => ({ spaceId, sent, goods: goodsOf(seat, spaceId) }))
    const offer = offers.find(({ spaceId }) => spaceId === farm)
    if (!farm || !offer) {
        return { farms, rewards: [] }
    }
    if (takeFood !== undefined) {
        const params = { farmSpaceId: farm, takeFood }
        const preview = previewOf(seat, params)
        return {
            farms,
            rewards: [],
            ...(preview && !preview.refused ? { params, preview } : {})
        }
    }
    const rewards = Array.from({ length: offer.rewards + 1 }, (_, food): RewardChoice[] => {
        const trade = previewOf(seat, { farmSpaceId: farm, takeFood: food })?.trade
        if (!trade) {
            return []
        }
        return food > offer.food
            ? [
                  {
                      takeFood: food,
                      food,
                      shillings: offer.rewards - food,
                      refusal: `The haversack holds ${offer.food} food.`
                  }
              ]
            : [{ takeFood: food, food: trade.food, shillings: trade.shillings }]
    }).flat()
    return { farms, rewards }
}
