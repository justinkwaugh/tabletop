import type { DecisionView } from '$lib/model/session.svelte.js'

// A Decision's accessible name: its name and its place on its track, the box its marker stands
// on, counted from 1, of the boxes before End; or at End.
export function decisionLabel(view: DecisionView): string {
    const place = view.available ? `${view.marker + 1} of ${view.end}` : 'at End'
    return `${view.decision}, ${place}`
}
