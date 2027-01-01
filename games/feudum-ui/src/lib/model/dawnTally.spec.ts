import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnimationContext } from '@tabletop/frontend-components'
import type { ScorePlan } from '$lib/animators/scorePlan.js'
import { scoresIn, type DawnRecord } from './dawnScores.js'
import { DawnTally } from './dawnTally.svelte.js'

const Record: DawnRecord = {
    epoch: 'track.epoch.iii',
    fills: [],
    sheet: [
        {
            playerId: 'ana',
            ranks: [{ guild: 'farmer', rank: 'master', vp: 5 }],
            landscapes: { empty: 0, filled: 0, vp: 0, spaces: [] },
            activeRegions: { regions: ['forest'], vp: 1 },
            disloyaltyVp: 0,
            total: 6
        }
    ]
}

const stop = (step: 'ranks' | 'regions', at: number) => ({
    step,
    at,
    showsAt: at + 0.2,
    seconds: 1,
    tabs: [],
    scores: scoresIn(Record, step),
    last: true
})

const Plan: ScorePlan = {
    record: Record,
    opensAt: 0,
    stops: [stop('ranks', 0), stop('regions', 1)],
    endsAt: 2
}

beforeEach(() => {
    vi.useFakeTimers()
})

afterEach(() => {
    vi.useRealTimers()
})

function playing() {
    const tally = new DawnTally()
    const context = new AnimationContext()
    context.actionTimeline.pause()
    tally.begin('track.epoch.iii')
    tally.play(context.actionTimeline, Plan)
    const cells = () => tally.table?.rows[0]
    return { tally, cells, to: (seconds: number) => context.actionTimeline.time(seconds) }
}

describe('R-4.12 Contract, Round end: the dawn’s table while its steps play', () => {
    it('R-4.12.1 counts each column with its step, and the total up', () => {
        const { tally, cells, to } = playing()
        expect(tally.plays).toBe(3)
        expect(tally.table).toBeUndefined()
        to(0.1)
        expect(tally.table?.now).toBe('ranks')
        expect(cells()).toMatchObject({ total: 0 })
        expect(cells()?.points.every((point) => point === undefined)).toBe(true)
        to(0.5)
        expect(tally.table?.now).toBe('ranks')
        expect(cells()).toEqual({
            playerId: 'ana',
            points: [5, undefined, undefined, undefined],
            total: 5
        })
        to(1.1)
        expect(tally.table?.now).toBe('regions')
        expect(cells()?.total).toBe(5)
        to(1.5)
        expect(cells()).toEqual({ playerId: 'ana', points: [5, 0, 1, undefined], total: 6 })
        to(2)
        expect(cells()?.points).toEqual([5, 0, 1, 0])
    })

    it('stands full for two seconds after the last score, though the state shows sooner', () => {
        const { tally, to } = playing()
        to(2)
        vi.advanceTimersByTime(500)
        tally.settle()
        expect(tally.plays).toBeUndefined()
        expect(tally.secondsLeft).toBeCloseTo(1.5, 1)
        vi.advanceTimersByTime(1400)
        expect(tally.table).toBeDefined()
        vi.advanceTimersByTime(200)
        expect(tally.table).toBeUndefined()
    })

    it('stands on till the hand can be back, where more of the dawn plays after it', () => {
        const { tally, to } = playing()
        to(2)
        vi.advanceTimersByTime(3000)
        expect(tally.table).toBeDefined()
        tally.settle()
        expect(tally.table).toBeUndefined()
    })

    it('a press before its scores came shows it full; one more puts it away, its place kept', () => {
        const tally = new DawnTally()
        tally.begin('track.epoch.iii')
        tally.showWhole(Record)
        expect(tally.table?.rows[0].total).toBe(6)
        tally.close()
        expect(tally.table).toBeUndefined()
        expect(tally.placed).toBe(true)
        tally.settle()
        expect(tally.placed).toBe(false)
    })

    it('is only just gone for half a second, from the state, or from its table after a press', () => {
        const { tally, to } = playing()
        to(2)
        tally.settle()
        expect(tally.justGone).toBe(true)
        vi.advanceTimersByTime(499)
        expect(tally.justGone).toBe(true)
        vi.advanceTimersByTime(1)
        expect(tally.justGone).toBe(false)
        vi.advanceTimersByTime(2000)
        expect(tally.table).toBeUndefined()
        expect(tally.justGone).toBe(false)

        tally.begin('track.epoch.iii')
        tally.isSkipped = true
        tally.showWhole(Record)
        tally.settle()
        expect(tally.justGone).toBe(false)
        vi.advanceTimersByTime(2000)
        expect(tally.table).toBeUndefined()
        expect(tally.justGone).toBe(true)
        vi.advanceTimersByTime(500)
        expect(tally.justGone).toBe(false)
    })

    it('a dawn left behind is not just gone', () => {
        const { tally, to } = playing()
        to(2)
        tally.settle()
        tally.clear()
        expect(tally.justGone).toBe(false)
        vi.advanceTimersByTime(500)
        expect(tally.justGone).toBe(false)
    })

    it('what an earlier dawn’s steps still call changes nothing', () => {
        const { tally, to } = playing()
        tally.clear()
        to(2)
        expect(tally.table).toBeUndefined()
        expect(tally.plays).toBeUndefined()
    })
})
