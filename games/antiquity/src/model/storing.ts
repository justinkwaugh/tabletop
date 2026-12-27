import * as Type from 'typebox'
import { GOODS, GoodCounts, holdsGoods, noGoods, totalGoods } from '../components/goods.js'
import type { HydratedAntiquityGameState } from './gameState.js'
import type { HydratedAntiquityPlayerState } from './playerState.js'

export type StoredGoods = Type.Static<typeof StoredGoods>
export const StoredGoods = Type.Object({
    playerId: Type.String(),
    kept: GoodCounts,
    lost: GoodCounts
})

export type SpoilReport = Type.Static<typeof SpoilReport>
export const SpoilReport = Type.Object({ players: Type.Array(StoredGoods) })

// Every good stands on its own square, so there is a choice only between different goods.
export function mustChooseStores(player: HydratedAntiquityPlayerState): boolean {
    const { goods } = player.estate
    const room = player.estate.storageRoom()
    if (room === 0 || totalGoods(goods) <= room) return false
    return GOODS.filter((good) => goods[good] > 0).length > 1
}

export function storeProblem(
    player: HydratedAntiquityPlayerState,
    keep: GoodCounts
): string | undefined {
    const { goods } = player.estate
    const whole = GOODS.every((good) => Number.isInteger(keep[good]) && keep[good] >= 0)
    if (!whole || !holdsGoods(goods, keep)) return 'You do not have those goods'
    const room = Math.min(player.estate.storageRoom(), totalGoods(goods))
    return totalGoods(keep) === room ? undefined : `Choose ${room} goods to keep`
}

export function storeGoods(player: HydratedAntiquityPlayerState, keep: GoodCounts): StoredGoods {
    const { goods } = player.estate
    const lost = noGoods()
    for (const good of GOODS) lost[good] = goods[good] - keep[good]
    player.estate.goods = { ...keep }
    return { playerId: player.playerId, kept: { ...keep }, lost }
}

export function spoilGoods(state: HydratedAntiquityGameState): SpoilReport {
    const players = state
        .contenders()
        .filter((player) => totalGoods(player.estate.goods) > 0 && !mustChooseStores(player))
        .map((player) => {
            const keep = noGoods()
            let room = player.estate.storageRoom()
            for (const good of GOODS) {
                keep[good] = Math.min(room, player.estate.goods[good])
                room -= keep[good]
            }
            return storeGoods(player, keep)
        })
    return { players }
}
