import type { AnimationContext } from '@tabletop/frontend-components'

type Timeline = AnimationContext['actionTimeline']

/**
 * Until the step plays, the timeline's parent is the page's own clock, which every other motion
 * runs on.
 */
export function endStep(timeline: Timeline) {
    const step = timeline.parent
    if (step?.parent) {
        step.progress(1)
    } else {
        timeline.clear()
    }
}
