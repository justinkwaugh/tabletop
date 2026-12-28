import type { GameProgress, GameProgression } from '@tabletop/common'
import { LAST_BRICK, SOLO_TURNS } from '../components/wonder.js'
import { lastNeutralBrickOn, type RoadsAndBoatsProjectedState } from '../model/gameState.js'

export class RoadsAndBoatsProgression implements GameProgression<RoadsAndBoatsProjectedState> {
    progress(state: RoadsAndBoatsProjectedState): GameProgress {
        const label = `Turn ${Math.max(1, state.turn)}`
        if (state.result !== undefined) return { fraction: 1, label }
        const turnsDone = Math.max(0, state.turn - 1)
        if (state.players.length === 1) return { fraction: turnsDone / SOLO_TURNS, label }
        const byWonder = state.wonder.length / LAST_BRICK[state.players.length]
        const byTurns = turnsDone / lastNeutralBrickOn(state.map)
        return { fraction: Math.min(0.95, Math.max(byWonder, byTurns)), label }
    }
}
