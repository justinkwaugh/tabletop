import type { GameProgress, GameProgression } from '@tabletop/common'
import { TOPPLES } from '../components/cards.js'
import { deckSize } from '../components/setup.js'
import { REGIME_NAMES } from '../components/modes.js'
import { isExpanded, type PaxProjectedState } from '../model/gameState.js'
import { topplesGone } from '../model/topple.js'

// Any Topple may end the game, so the deck run through is the best measure of how far it has come.
export class PaxProgression implements GameProgression<PaxProjectedState> {
    progress(state: PaxProjectedState): GameProgress {
        const total = deckSize(state.players.length, isExpanded(state)) + TOPPLES.length
        const fraction = state.result !== undefined ? 1 : 1 - state.deck.remaining / total
        const left = TOPPLES.length - topplesGone(state)
        const topples = left === 1 ? 'Last Topple' : `${left} Topples left`
        return {
            fraction,
            label: `${REGIME_NAMES[state.regime]} · ${topples}`,
            ...(left === 1 ? { final: true } : {})
        }
    }
}
