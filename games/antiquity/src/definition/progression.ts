import type { GameProgress, GameProgression } from '@tabletop/common'
import { SAINT_NAMES } from '../components/saints.js'
import { HydratedAntiquityGameState, type AntiquityProjectedState } from '../model/gameState.js'
import { saintProgress } from '../model/victory.js'

export class AntiquityProgression implements GameProgression<AntiquityProjectedState> {
    progress(state: AntiquityProjectedState): GameProgress {
        const hydrated = new HydratedAntiquityGameState(state)
        for (const player of hydrated.players) player.plan = undefined
        const round = Math.max(1, hydrated.round())
        const closest = hydrated
            .contenders()
            .flatMap((player) => {
                const saint = player.estate.saint()
                if (!saint) return []
                const { have, need } = saintProgress(hydrated, player, saint)
                return [{ saint, fraction: need === 0 ? 1 : have / need }]
            })
            .toSorted((a, b) => b.fraction - a.fraction)[0]
        const label = `Round ${round}`
        if (state.result !== undefined) return { fraction: 1, label }
        if (!closest) return { fraction: Math.min(0.5, round / 24), label }
        return {
            fraction: Math.min(0.95, 0.5 + closest.fraction * 0.45),
            label: `${label} · closest: ${SAINT_NAMES[closest.saint]}`
        }
    }
}
