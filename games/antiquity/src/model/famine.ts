import * as Type from 'typebox'
import { BuildingType } from '../components/buildings.js'
import { GoodKind, totalGoods } from '../components/goods.js'
import { GRANARY_REDUCTION } from '../components/setup.js'
import { Square } from './estate.js'
import type { HydratedAntiquityGameState } from './gameState.js'
import { graveChoice } from './graves.js'
import type { HydratedAntiquityPlayerState } from './playerState.js'

export type FamineToll = Type.Static<typeof FamineToll>
export const FamineToll = Type.Object({
    playerId: Type.String(),
    food: Type.Integer(),
    granary: Type.Boolean(),
    graves: Type.Integer(),
    placed: Type.Array(Square),
    eliminated: Type.Boolean()
})

export type FamineReport = Type.Static<typeof FamineReport>
export const FamineReport = Type.Object({
    level: Type.Integer(),
    players: Type.Array(FamineToll)
})

export type FamineForecast = { food: number; granary: boolean; graves: number }

export function famineToll(level: number, player: HydratedAntiquityPlayerState): FamineForecast {
    const estate = player.cities
    const food = totalGoods(estate.goods, GoodKind.Food)
    const granary = estate.works(BuildingType.Granary)
    const relief = food + (granary ? GRANARY_REDUCTION : 0)
    return { food, granary, graves: Math.max(0, level - relief) }
}

export type GraveOutcome = { placed: Square[]; eliminated: boolean }

export function oweGraves(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState,
    graves: number
): GraveOutcome {
    if (graves === 0) return { placed: [], eliminated: false }
    if (graves > player.estate.gravesFit()) {
        state.eliminate(player)
        return { placed: [], eliminated: true }
    }
    const { forced, toChoose } = graveChoice(player.estate, graves)
    if (toChoose > 0) {
        player.gravesDue = graves
        return { placed: [], eliminated: false }
    }
    player.estate.bury(forced)
    return { placed: forced, eliminated: false }
}

export function sufferFamine(state: HydratedAntiquityGameState): FamineReport {
    const level = state.famine
    const players = state.contenders().map((player): FamineToll => {
        const toll = famineToll(level, player)
        return {
            playerId: player.playerId,
            ...toll,
            ...oweGraves(state, player, toll.graves)
        }
    })
    return { level, players }
}
