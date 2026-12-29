import type { GameProgress, GameProgression } from '@tabletop/common'
import { LAST_YEAR, startingClocks } from '../components/board.js'
import type { HorselessProjectedState } from '../model/gameState.js'

export class HorselessProgression implements GameProgression<HorselessProjectedState> {
    progress(state: HorselessProjectedState): GameProgress {
        const { year, timecard, players, result } = state
        const label = year === 0 ? 'Setup' : `Year ${year}`
        if (result !== undefined) return { fraction: 1, label }
        const byClock = 1 - timecard.clocks / startingClocks(players.length)
        const byYear = Math.max(0, year - 1) / LAST_YEAR
        return {
            fraction: Math.min(0.97, Math.max(byClock, byYear)),
            label: timecard.flipped ? `${label} · last year` : label
        }
    }
}
