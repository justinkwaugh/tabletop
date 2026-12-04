import { assertExists, type GameProgress, type GameProgression } from '@tabletop/common'
import { dividendsPaid } from '../model/economy.js'
import { EndCondition, endConditions, endDistances } from '../model/endCheck.js'
import type { WabashGameState } from '../model/gameState.js'

const TO_GO: Record<EndCondition, [one: string, many: string]> = {
    [EndCondition.TrackBuilt]: ['track', 'track'],
    [EndCondition.SharesSold]: ['share', 'shares'],
    [EndCondition.DevelopmentCubes]: ['cube', 'cubes'],
    [EndCondition.DetroitDeveloped]: ['Detroit step', 'Detroit steps']
}

// End of the game: the General Dividends paid so far, and the end condition nearest to
// holding; once one holds, the next General Dividends end the game.
export class WabashProgression implements GameProgression<WabashGameState> {
    progress(state: WabashGameState): GameProgress {
        if (state.turnManager.series.length === 0) {
            return { fraction: 0, label: 'Opening auctions' }
        }
        const paid = `Dividends paid ${dividendsPaid(state)}`
        if (endConditions(state).length > 0) {
            return { fraction: 1, label: `${paid} · last cycle`, final: true }
        }
        const [nearest] = endDistances(state).toSorted((a, b) => b.fraction - a.fraction)
        assertExists(nearest, 'The game has end conditions')
        const [one, many] = TO_GO[nearest.condition]
        return {
            fraction: nearest.fraction,
            label: `${paid} · ${nearest.toGo} ${nearest.toGo === 1 ? one : many} to the end`
        }
    }
}
