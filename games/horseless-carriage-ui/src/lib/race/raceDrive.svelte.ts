import { gsap } from 'gsap'
import { untrack } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import type { HorselessGameSession } from '$lib/model/session.svelte.js'
import { driveOf } from './drive.js'

const LINE_UP = 0.4
const RATTLE = 0.07

// The cars drive from the start to where their owners' money takes them, once for each race.
export class RaceDrive {
    /** Whether cars are still on their way, and who wins is not to be told yet. */
    isUnderway: boolean = $state(false)

    private driven: number | undefined

    constructor(private readonly session: HorselessGameSession) {}

    readonly attach: Attachment<HTMLElement> = (road) => untrack(() => this.start(road))

    private start(road: HTMLElement): (() => void) | undefined {
        const { isViewingHistory, gameState } = this.session
        if (isViewingHistory || this.driven === gameState.actionCount) return undefined
        this.driven = gameState.actionCount

        const cars = [...road.querySelectorAll<HTMLElement>('[data-share]')].map((runner) => ({
            runner,
            share: Number(runner.dataset.share)
        }))
        if (cars.every(({ share }) => share <= 0)) return undefined

        this.isUnderway = true
        const timeline = gsap.timeline({ onComplete: () => (this.isUnderway = false) })
        for (const { runner, share } of cars) {
            const { duration, ease } = driveOf(share)
            const car = runner.querySelector('[data-car]')
            const wealth = runner.querySelector('[data-wealth]')
            timeline.fromTo(
                car,
                { '--to-go': 1 },
                { '--to-go': 0, duration, ease, clearProps: 'all' },
                LINE_UP
            )
            timeline.fromTo(
                runner.querySelector('svg'),
                { y: 0 },
                {
                    y: -1.6,
                    duration: RATTLE,
                    ease: 'sine.inOut',
                    yoyo: true,
                    // An odd number of repeats ends where it began.
                    repeat: Math.floor(duration / RATTLE / 2) * 2 + 1,
                    clearProps: 'all'
                },
                LINE_UP
            )
            timeline.fromTo(
                wealth,
                { opacity: 0, x: -8 },
                { opacity: 1, x: 0, duration: 0.25, ease: 'power2.out', clearProps: 'all' },
                LINE_UP + duration
            )
        }
        return () => {
            timeline.kill()
            this.isUnderway = false
        }
    }
}
