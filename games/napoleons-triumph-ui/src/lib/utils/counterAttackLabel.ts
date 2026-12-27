import type { CounterStage } from '$lib/model/battleStage.js'

export function counterAttackLabel(stage: CounterStage): string {
    if (stage.pickableIds.length === 0) {
        return 'Continue'
    }
    return stage.counterAttackers.length === 0 ? 'No counter-attack' : 'Counter-attack'
}
