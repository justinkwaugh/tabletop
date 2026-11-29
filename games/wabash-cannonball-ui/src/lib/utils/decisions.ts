import type { DecisionView } from '$lib/model/session.svelte.js'

// Where a Decision's marker would go if it were taken now.
export function decisionStep(view: DecisionView): string {
    if (!view.available) {
        return 'At End'
    }
    const next = view.marker + 1
    return next === view.end ? '→ End' : `→ ${next} of ${view.end}`
}
