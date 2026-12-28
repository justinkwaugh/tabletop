import * as Type from 'typebox'
import { ARTWORK_POINTS, WEALTH } from '../components/setup.js'
import { isArtwork } from '../components/goods.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import { wonderScores } from './wonder.js'

type State = HydratedRoadsAndBoatsGameState

export type Wealth = Type.Static<typeof Wealth>
export const Wealth = Type.Object({
    goods: Type.Integer(),
    wonder: Type.Integer(),
    art: Type.Integer(),
    debt: Type.Integer(),
    total: Type.Integer()
})

export function wealthOf(state: State, playerId: string): Wealth {
    const cargo = state.transportersOf(playerId).flatMap((transporter) => transporter.cargo)
    const goods = cargo.reduce((sum, { good, count }) => sum + (WEALTH[good] ?? 0) * count, 0)
    const works = cargo.reduce((sum, { good, count }) => sum + (isArtwork(good) ? count : 0), 0)
    const shows = state.shows.filter((show) => show.playerId === playerId).length
    const art = works * ARTWORK_POINTS * (shows + 1)
    const wonder = wonderScores(state).reduce((sum, { points }) => sum + points[playerId], 0)
    const { debt } = state.getPlayerState(playerId)
    return { goods, wonder, art, debt, total: goods + wonder + art - debt }
}
