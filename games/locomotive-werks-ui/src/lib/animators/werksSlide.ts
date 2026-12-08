import type { WerksMove } from '$lib/model/session.svelte.js'

// The werks slide: when the viewer presses past the round-end summary, each werk plaque slides
// from its column in the old Player Order to its column in the new one. It is the viewer's own
// view catching up, not a game-state transition, so it runs on its own (the Web Animations API),
// outside the session's AnimationContext: nothing waits for it, no other animator moves the
// plaques, and history steps and replays, which never press, show the state's order at once.
// With reduced motion the plaques jump.

export const WERKS_SLIDE_MS = 500
const EASING = 'cubic-bezier(0.45, 0, 0.25, 1)'

// The wrapper around each plaque that the slide moves, so the plaque's own placement is untouched.
export const WERK_SLIDE_CLASS = 'werk-slide'

export type SlidingWerk = {
    dataset: DOMStringMap
    animate(keyframes: Keyframe[], options: KeyframeAnimationOptions): Pick<Animation, 'cancel'>
}

// The board's werk wrappers, and how far apart its seat columns are drawn now, in pixels: none on
// a phone, where the werks are not in columns.
export type SlideBoard = {
    querySelectorAll(selectors: string): Iterable<SlidingWerk>
    columnStep(): number
}

export type SlideHost = {
    addWerksMoveListener(listener: (move: WerksMove) => void): void
    removeWerksMoveListener(listener: (move: WerksMove) => void): void
}

// How many columns each player's werks move, right positive; players who stay are left out.
export function columnShifts(from: string[], to: string[]): Map<string, number> {
    const shifts = new Map<string, number>()
    to.forEach((playerId, column) => {
        const was = from.indexOf(playerId)
        if (was >= 0 && was !== column) {
            shifts.set(playerId, column - was)
        }
    })
    return shifts
}

function prefersReducedMotion(): boolean {
    return (
        typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
    )
}

export class WerksSlideAnimator {
    private running: Pick<Animation, 'cancel'>[] = []
    private readonly listener = (move: WerksMove) => this.slide(move)

    constructor(
        private readonly host: SlideHost,
        private readonly board: SlideBoard,
        private readonly reducedMotion: () => boolean = prefersReducedMotion
    ) {}

    register() {
        this.host.addWerksMoveListener(this.listener)
    }

    unregister() {
        this.host.removeWerksMoveListener(this.listener)
        this.stop()
    }

    // The plaques are already drawn in their new columns; each starts where it was and slides home.
    private slide({ from, to }: WerksMove) {
        this.stop()
        const step = this.board.columnStep()
        if (this.reducedMotion() || step <= 0) {
            return
        }
        const shifts = columnShifts(from, to)
        for (const werk of this.board.querySelectorAll(`.${WERK_SLIDE_CLASS}`)) {
            const shift = shifts.get(werk.dataset.player ?? '')
            if (shift === undefined) {
                continue
            }
            this.running.push(
                werk.animate(
                    [{ transform: `translate(${-shift * step}px, 0px)` }, { transform: 'none' }],
                    { duration: WERKS_SLIDE_MS, easing: EASING }
                )
            )
        }
    }

    private stop() {
        for (const animation of this.running) {
            animation.cancel()
        }
        this.running = []
    }
}
