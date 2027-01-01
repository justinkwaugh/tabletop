import type { AnimationContext } from '@tabletop/frontend-components'
import { endStep } from './endStep.js'

type Timeline = AnimationContext['actionTimeline']

export class StepSkip {
    ended = $state(false)
    private timelines: readonly Timeline[] = $state.raw([])

    get playing(): boolean {
        return this.timelines.length > 0 && !this.ended
    }

    play(timeline: Timeline) {
        this.timelines = [...this.timelines, timeline]
    }

    end() {
        if (!this.playing) {
            return
        }
        this.ended = true
        for (const timeline of this.timelines) {
            endStep(timeline)
        }
    }

    settle() {
        this.timelines = []
        this.ended = false
    }
}
