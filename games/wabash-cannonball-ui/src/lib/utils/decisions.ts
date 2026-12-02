import type { DecisionView } from '$lib/model/session.svelte.js'

// A Decision's place on its track: the box its marker stands on, counted from 1, of the boxes
// before End; or At End.
export function decisionStep(view: DecisionView): string {
    return view.available ? `${view.marker + 1} of ${view.end}` : 'At End'
}
