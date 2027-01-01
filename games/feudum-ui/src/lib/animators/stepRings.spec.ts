import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnimationContext } from '@tabletop/frontend-components'
import type { StepRing } from './boardPlan.js'
import { StepRings } from './stepRings.svelte.js'

const ring = (x: number, at: number, seconds: number, lasts = false): StepRing => ({
    look: 'landed',
    box: { x, y: 0, width: 10, height: 10 },
    stroke: 2,
    at,
    seconds,
    lasts
})

function step(rings: StepRings, drawn: readonly StepRing[], startsAt = 0) {
    const { actionTimeline } = new AnimationContext()
    rings.play(actionTimeline, drawn, startsAt)
    return actionTimeline.pause()
}

const at = (rings: StepRings) => rings.shown.map(({ box }) => box.x)

beforeEach(() => {
    vi.useFakeTimers()
})

afterEach(() => {
    vi.useRealTimers()
})

describe('Contract, Animation plan: the rings of a dawn', () => {
    it('show together and go together, each at its own time in the step', () => {
        const rings = new StepRings()
        const timeline = step(rings, [
            ring(1, 0.3, 0.6),
            ring(2, 0.3, 0.6),
            ring(3, 1.2, 0.6, true)
        ])
        timeline.time(0.4)
        expect(at(rings)).toEqual([1, 2])
        timeline.time(1)
        expect(at(rings)).toEqual([])
        timeline.time(1.3)
        expect(at(rings)).toEqual([3])
    })

    it('of the step before stay till the next step’s first motion, however late a timer runs', () => {
        const rings = new StepRings()
        step(rings, [ring(1, 0.3, 1, true), ring(2, 0.3, 1, true)]).time(0.3)
        const next = step(rings, [ring(3, 1.3, 1, true)], 1)
        const seen: (readonly number[])[] = []
        next.call(() => seen.push(at(rings)), undefined, 1)
        vi.advanceTimersByTime(5000)
        next.time(0.9)
        expect(at(rings)).toEqual([1, 2])
        next.time(1)
        expect(seen).toEqual([[]])
        next.time(1.4)
        expect(at(rings)).toEqual([3])
    })

    it('are what the hand coming back leaves in view only once the state shows, till their time is up', () => {
        const rings = new StepRings()
        step(rings, [ring(1, 0.3, 1, true)]).time(0.3)
        expect(rings.lasting).toEqual([])
        vi.advanceTimersByTime(400)
        rings.settle()
        expect(rings.lasting).toEqual([ring(1, 0, 0).box])
        vi.advanceTimersByTime(599)
        expect(at(rings)).toEqual([1])
        vi.advanceTimersByTime(2)
        expect(at(rings)).toEqual([])
        expect(rings.lasting).toEqual([])
    })

    it('go as the state shows where their time is up by then', () => {
        const rings = new StepRings()
        step(rings, [ring(1, 0.3, 1, true)]).time(0.3)
        vi.advanceTimersByTime(1000)
        rings.settle()
        expect(at(rings)).toEqual([])
        expect(rings.lasting).toEqual([])
    })

    it('a dawn that starts while the last one’s are still up is not cut short by them', () => {
        const rings = new StepRings()
        step(rings, [ring(1, 0.3, 1, true)]).time(0.3)
        rings.settle()
        const next = step(rings, [ring(2, 0.5, 1, true)])
        vi.advanceTimersByTime(5000)
        next.time(0.6)
        expect(at(rings)).toEqual([2])
    })
})
