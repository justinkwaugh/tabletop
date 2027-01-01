import { tick } from 'svelte'
import { prefersReducedMotion } from 'svelte/motion'
import type { Point } from '@tabletop/common'
import { AnimationContext } from '@tabletop/frontend-components'
import type { BoardOffer, BoardTarget } from '$lib/model/boardOffer.js'
import type { WalkedPiece } from '$lib/model/dawnView.js'
import { drawnMiddleAt } from '$lib/utils/boardGeometry.js'
import { marksBetween, pointAlong } from '$lib/utils/pointAlong.js'
import type { MotionElement, MotionSurface } from './boardAnimator.svelte.js'

/** With the frame that shows it landed, inside the 200 ms an Undo may take. */
export const StepBackSeconds = 0.18

export interface RunLeg {
    readonly path: readonly Point[]
    readonly at: number
    readonly duration: number
    /** R-4.2.2 */
    readonly rides?: boolean
    /**
     * R-4.2.2 The board as this step plays, where its piece rides otherwise than on the last one.
     */
    readonly offer?: BoardOffer
}

interface LegWalked {
    readonly t: number
    readonly along: number
    readonly passed: readonly Point[]
}

export interface StepRun {
    readonly way: 'on' | 'back'
    readonly piece: BoardTarget
    readonly legs: readonly RunLeg[]
    readonly drawnAt: Point
    readonly offer: BoardOffer
    readonly stands: () => boolean
    readonly goesBy?: (walk: Omit<WalkedPiece, 'piece'>) => void
}

export class StepRunAnimator {
    private run: StepRun | undefined = $state.raw(undefined)
    private leg: RunLeg | undefined = $state.raw(undefined)
    private surface: MotionSurface | undefined
    private moved: MotionElement | undefined
    private timeline: AnimationContext['actionTimeline'] | undefined

    constructor(private readonly reduced: () => boolean = () => prefersReducedMotion.current) {}

    readonly attach = (surface: MotionSurface) => {
        this.surface = surface
        return {
            destroy: () => {
                if (this.surface === surface) {
                    this.settle()
                    this.surface = undefined
                }
            }
        }
    }

    get running(): StepRun | undefined {
        return this.run?.stands() ? this.run : undefined
    }

    get offer(): BoardOffer | undefined {
        const { running } = this
        return running && (this.leg?.offer ?? running.offer)
    }

    get walks(): boolean {
        return this.running?.way === 'on'
    }

    play(run: StepRun) {
        this.settle()
        const { surface } = this
        if (!surface || this.reduced()) {
            return
        }
        this.run = run
        this.leg = run.legs[0]
        const context = new AnimationContext()
        const timeline = context.actionTimeline
        this.timeline = timeline
        const seconds = Math.max(...run.legs.map(({ at, duration }) => at + duration))
        for (const leg of run.legs) {
            const { at, duration } = leg
            const clock = { t: 0 }
            let walked = 0
            timeline.call(
                () => {
                    this.leg = leg
                },
                undefined,
                at
            )
            timeline.to(
                clock,
                {
                    t: 1,
                    duration,
                    ease: 'power1.inOut',
                    onUpdate: () => {
                        const passed = marksBetween(leg.path, walked, clock.t)
                        walked = clock.t
                        const along = (at + duration * clock.t) / seconds
                        this.draw(surface, run, leg, { t: clock.t, along, passed })
                    }
                },
                at
            )
        }
        timeline.call(() => this.settle(), undefined, seconds)
        if (run.way === 'on') {
            // The board draws the piece at its end from the next flush: it is back at its start
            // with it.
            void tick().then(() => {
                if (this.run === run) {
                    this.draw(surface, run, run.legs[0], { t: 0, along: 0, passed: [] })
                }
            })
        }
        void context.play()
    }

    /** One synchronous stroke, so no frame paints the piece away from where the draft has it. */
    settle() {
        this.timeline?.kill()
        this.timeline = undefined
        this.moved?.removeAttribute('transform')
        this.moved = undefined
        if (this.run) {
            this.run = undefined
            this.leg = undefined
        }
    }

    private draw(
        surface: MotionSurface,
        run: StepRun,
        { path, rides }: RunLeg,
        { t, along, passed }: LegWalked
    ) {
        if (this.run !== run || !run.stands()) {
            this.settle()
            return
        }
        this.moved ??= surface.querySelector(`[data-motion="${run.piece}"]`) ?? undefined
        const at = pointAlong(path, t)
        const { drawnAt } = run
        this.moved?.setAttribute(
            'transform',
            `translate(${(at.x - drawnAt.x).toFixed(2)} ${(at.y - drawnAt.y).toFixed(2)})`
        )
        run.goesBy?.({
            at: drawnMiddleAt(at, rides),
            along,
            rides,
            passed: passed.map((mark) => drawnMiddleAt(mark, rides))
        })
    }
}
