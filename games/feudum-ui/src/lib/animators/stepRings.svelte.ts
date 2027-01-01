import type { BoundingBox } from '@tabletop/common'
import type { AnimationContext } from '@tabletop/frontend-components'
import type { StepRing } from './boardPlan.js'

interface ShownRing extends StepRing {
    readonly id: number
}

export class StepRings {
    shown: readonly ShownRing[] = $state.raw([])
    private over = $state.raw(false)
    lasting: readonly BoundingBox[] = $derived(this.over ? this.shown.map(({ box }) => box) : [])

    private made = 0
    private round = 0
    private lastsUntil = 0
    private timer: ReturnType<typeof setTimeout> | undefined

    get secondsLeft(): number {
        return Math.max(0, this.lastsUntil - performance.now()) / 1000
    }

    play(timeline: AnimationContext['actionTimeline'], rings: readonly StepRing[], startsAt = 0) {
        clearTimeout(this.timer)
        this.over = false
        const { round } = this
        const inTurn = (at: number, change: () => void) =>
            timeline.call(
                () => {
                    if (round === this.round) {
                        change()
                    }
                },
                undefined,
                at
            )
        const before = this.shown
        if (before.length > 0) {
            inTurn(startsAt, () => this.hide(before))
        }
        for (const at of new Set(rings.map((ring) => ring.at))) {
            const together = rings
                .filter((ring) => ring.at === at)
                .map((ring) => ({ ...ring, id: (this.made += 1) }))
            inTurn(at, () => {
                this.shown = [...this.shown, ...together]
                const lasts = together.filter((ring) => ring.lasts).map(({ seconds }) => seconds)
                if (lasts.length > 0) {
                    this.lastsUntil = performance.now() + Math.max(...lasts) * 1000
                }
            })
            for (const ring of together.filter(({ lasts }) => !lasts)) {
                inTurn(at + ring.seconds, () => this.hide([ring]))
            }
        }
    }

    settle() {
        const { secondsLeft } = this
        this.end(secondsLeft > 0 ? this.shown.filter(({ lasts }) => lasts) : [])
        if (this.shown.length > 0) {
            this.over = true
            this.timer = setTimeout(() => this.clear(), secondsLeft * 1000)
        }
    }

    clear() {
        this.end([])
        this.lastsUntil = 0
    }

    private end(stay: readonly ShownRing[]) {
        this.round += 1
        clearTimeout(this.timer)
        this.over = false
        if (stay.length < this.shown.length) {
            this.shown = stay
        }
    }

    private hide(gone: readonly ShownRing[]) {
        const stay = this.shown.filter(({ id }) => !gone.some((ring) => ring.id === id))
        if (stay.length < this.shown.length) {
            this.shown = stay
        }
    }
}
