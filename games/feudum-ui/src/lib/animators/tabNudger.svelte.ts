import { cubicOut } from 'svelte/easing'
import { prefersReducedMotion, Tween } from 'svelte/motion'
import type { BoardTarget } from '$lib/model/boardOffer.js'
import { tabNudges, type CostTabPlace } from '$lib/model/tabNudge.js'
import { followTable } from '$lib/utils/tableView.js'

export const NudgeSeconds = 0.18

class TabNudge {
    private nudge = $state(0)
    private readonly taken: Tween<number>

    constructor(private nudged: boolean) {
        this.taken = new Tween(nudged ? 1 : 0, { easing: cubicOut })
    }

    to(nudge: number | undefined, seconds: number) {
        if (nudge !== undefined) {
            this.nudge = nudge
        }
        const nudged = nudge !== undefined
        if (nudged !== this.nudged) {
            this.nudged = nudged
            void this.taken.set(nudged ? 1 : 0, { duration: seconds * 1000 })
        }
    }

    get drawn(): number {
        return this.nudge * this.taken.current
    }
}

export class TabNudger {
    private tabs: ReadonlyMap<BoardTarget, TabNudge> = $state.raw(new Map())

    constructor(private readonly reduced: () => boolean = () => prefersReducedMotion.current) {}

    place(targets: readonly BoardTarget[], nudges: ReadonlyMap<BoardTarget, number>) {
        if (targets.length !== this.tabs.size || targets.some((target) => !this.tabs.has(target))) {
            this.tabs = new Map(
                targets.map((target) => [
                    target,
                    this.tabs.get(target) ?? new TabNudge(nudges.has(target))
                ])
            )
        }
        const seconds = this.reduced() ? 0 : NudgeSeconds
        for (const [target, tab] of this.tabs) {
            tab.to(nudges.get(target), seconds)
        }
    }

    follow(viewport: Element | undefined, tabs: readonly CostTabPlace[]): (() => void) | undefined {
        if (tabs.length === 0 || !viewport) {
            this.place([], new Map())
            return undefined
        }
        const targets = tabs.map(({ target }) => target)
        return followTable(viewport, (view) => this.place(targets, tabNudges(tabs, view)))
    }

    of(target: BoardTarget): number {
        return this.tabs.get(target)?.drawn ?? 0
    }
}
