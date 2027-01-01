import { describe, expect, it } from 'vitest'
import { AnimationContext } from '@tabletop/frontend-components'
import { EndRun, planEndRun, TurnSeconds, turnOf, type EndRecord } from './endRun.svelte.js'

const none = { sets: 0, outposts: 0, farms: 0, towns: 0, feudums: 0, vp: 0 }

/** R-6.2 Bram is ahead till the shillings; Ana wins by her charters. */
const Record: EndRecord = {
    sheet: [
        {
            playerId: 'ana',
            voyage: { vp: 5 },
            largeEmpire: none,
            shillings: { held: 7, vp: 2 },
            charters: [{ writId: 'writ.charter.sulfur-barrel', vp: 5 }],
            total: 12,
            score: 60
        },
        {
            playerId: 'bram',
            voyage: { vp: 3 },
            largeEmpire: none,
            shillings: { held: 2, vp: 0 },
            charters: [],
            total: 3,
            score: 55
        }
    ],
    winners: ['ana']
}

function playing(record = Record, startsAt = 0) {
    const run = new EndRun()
    const context = new AnimationContext()
    context.actionTimeline.pause()
    run.play(context.actionTimeline, planEndRun(record, startsAt))
    return { run, to: (seconds: number) => context.actionTimeline.time(seconds) }
}

describe('R-6.2 Contract, Game end: the final scores play stage by stage', () => {
    it('leaves out a stage that pays nobody, with no pause', () => {
        const { stops, endsAt } = planEndRun(Record, 1)
        expect(stops.map(({ stage, at }) => [stage, at])).toEqual([
            ['voyage', 1],
            ['shillings', 3],
            ['charters', 5]
        ])
        expect(endsAt).toBe(7)
    })

    it('R-6.3 counts the barrels last, where they were counted', () => {
        const tied = { ...Record, barrelTieBreak: [{ playerId: 'ana', barrel: 2 }] }
        expect(planEndRun(tied, 0).stops.map(({ stage }) => stage)).toEqual([
            'voyage',
            'shillings',
            'charters',
            'tie'
        ])
    })

    it('R-6.2 runs as long, step by step, whatever a seat still holds', () => {
        const [ana, bram] = Record.sheet
        const other = {
            ...Record,
            sheet: [
                ana,
                { ...bram, charters: [{ writId: 'writ.charter.central-kingdom', vp: 0 } as const] }
            ]
        }
        expect(planEndRun(other, 0).stops.map(({ at, landsAt }) => [at, landsAt])).toEqual(
            planEndRun(Record, 0).stops.map(({ at, landsAt }) => [at, landsAt])
        )
    })

    it('R-4.4.3 charters sealed that pay nothing turn up all the same, and send no sum', () => {
        const [ana, bram] = Record.sheet
        const nothing = { writId: 'writ.charter.central-kingdom', vp: 0 } as const
        const sheet = [{ ...ana, charters: [nothing] }, bram]
        const { stops } = planEndRun({ ...Record, sheet }, 0)
        expect(stops.map(({ stage }) => stage)).toEqual(['voyage', 'shillings', 'charters'])
        expect(stops.at(-1)?.sums).toEqual([])
        const none = { ...Record, sheet: [{ ...ana, charters: [] }, bram] }
        expect(planEndRun(none, 0).stops.map(({ stage }) => stage)).toEqual(['voyage', 'shillings'])
    })

    it('a charter lies face down till half its turn, and ends flat, face up', () => {
        expect(turnOf(0)).toEqual({ width: 1, faceUp: false })
        expect(turnOf(TurnSeconds / 2 - 0.01).faceUp).toBe(false)
        expect(turnOf(TurnSeconds / 2).width).toBeCloseTo(0)
        expect(turnOf(TurnSeconds / 2).faceUp).toBe(true)
        expect(turnOf(TurnSeconds)).toEqual({ width: 1, faceUp: true })
        expect(turnOf(9)).toEqual({ width: 1, faceUp: true })
    })

    it('R-4.4.3 the map is dark from the charters’ start till their sums have landed', () => {
        const { run, to } = playing()
        const darkAt = [3.9, 4.01, 5, 5.5, 5.7, 5.85].map((at) => {
            to(at)
            return [run.dark, run.tabs !== undefined]
        })
        expect(darkAt).toEqual([
            [false, false],
            [true, false],
            [true, true],
            [true, false],
            [true, false],
            [false, false]
        ])
    })

    it('R-6.3 the barrels’ tabs drop in once the map has slid, and stand to the end', () => {
        const barrelTieBreak = [
            { playerId: 'ana', barrel: 2 },
            { playerId: 'bram', barrel: 1 }
        ]
        const { run, to } = playing({ ...Record, barrelTieBreak })
        to(6.1)
        expect(run.tabs).toBeUndefined()
        expect(run.shows).toBe('tie')
        to(7.5)
        expect(run.tabs?.stop.stage).toBe('tie')
        expect(run.tabs?.seconds).toBeCloseTo(TurnSeconds)
        to(7.7)
        expect(run.tabs).toBeUndefined()
    })

    it('shows a stage’s numbers, the totals and the laurel only as its sums land, together', () => {
        const { run, to } = playing()
        to(0.01)
        const waits = run.moment
        expect(waits).toMatchObject({ now: 'voyage', paid: [], leading: ['bram'] })
        expect(waits?.scores).toEqual({ ana: 48, bram: 52 })
        to(1.7)
        expect(run.moment).toEqual(waits)
        to(1.81)
        expect(run.moment).toMatchObject({ now: 'voyage', paid: ['voyage'], leading: ['bram'] })
        to(1.99)
        expect(run.moment?.scores).toEqual({ ana: 53, bram: 55 })
        // The empire pays nobody.
        to(3.7)
        expect(run.moment).toMatchObject({ now: 'shillings', paid: ['voyage', 'empire'] })
        to(3.99)
        expect(run.moment?.paid).toEqual(['voyage', 'empire', 'shillings'])
        expect(run.moment?.scores).toEqual({ ana: 55, bram: 55 })
        expect(run.moment?.leading).toEqual(['ana', 'bram'])
        to(5.99)
        expect(run.moment?.scores).toEqual({ ana: 60, bram: 55 })
        expect(run.moment).toMatchObject({ leading: ['ana'], told: true })
        to(6)
        expect(run.moment).toBeUndefined()
    })

    it('a last source that pays nobody has its dots as the winner is told', () => {
        const [ana, bram] = Record.sheet
        const uncharted = { ...Record, sheet: [{ ...ana, charters: [] }, bram] }
        const { run, to } = playing(uncharted)
        to(3.7)
        expect(run.moment).toMatchObject({ paid: ['voyage', 'empire'], told: false })
        to(3.85)
        expect(run.moment).toMatchObject({
            paid: ['voyage', 'empire', 'shillings', 'charters'],
            told: true
        })
    })

    it('R-6 with every seat at 0 nobody is ahead', () => {
        const level = {
            ...Record,
            sheet: Record.sheet.map((row) => ({ ...row, score: row.total }))
        }
        const { run, to } = playing(level)
        to(0.01)
        expect(run.moment).toMatchObject({ scores: { ana: 0, bram: 0 }, leading: [] })
        to(1.99)
        expect(run.moment?.leading).toEqual(['ana'])
    })

    it('what an earlier run still calls changes nothing', () => {
        const { run, to } = playing()
        to(0.5)
        run.clear()
        to(2)
        expect(run.moment).toBeUndefined()
        expect(run.plays).toBe(false)
    })
})
