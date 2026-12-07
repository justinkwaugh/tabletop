import type { DecisionView } from '$lib/model/session.svelte.js'

// A Decision's accessible name: its name and how many of its times before End it has been taken;
// or at End.
export function decisionLabel(view: DecisionView): string {
    const place = view.available ? `${view.marker} of ${view.end}` : 'at End'
    return `${view.decision}, ${place}`
}
