import type { GameProgress, GameProgression } from '@tabletop/common'
import { ERAS, ERA_DEFINITIONS } from '../components/eras.js'
import type { UrGameState } from '../model/gameState.js'

const TOTAL_CARDS = ERAS.reduce((total, era) => total + (ERA_DEFINITIONS[era].cards ?? 0), 0)

// The game has no fixed length; the cards sold from the technology stacks measure how far
// the land has come.
export class UrProgression implements GameProgression<UrGameState> {
    progress(state: UrGameState): GameProgress {
        const round = state.rounds.series.length
        if (round === 0) return { fraction: 0, label: 'Dividing the nations' }
        const left = Object.values(state.cardsLeft).reduce((total, cards) => total + cards, 0)
        const sold = TOTAL_CARDS - left
        const era = ERA_DEFINITIONS[state.era].name
        return {
            fraction: Math.min(0.95, sold / TOTAL_CARDS),
            label: `Round ${round} · Era ${era}`,
            ...(state.revolutions.length > 0 ? { final: true } : {})
        }
    }
}
