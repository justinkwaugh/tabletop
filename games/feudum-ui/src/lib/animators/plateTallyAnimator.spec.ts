import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnimationContext } from '@tabletop/frontend-components'
import { landscapeCell, type PlateTally } from './plateTallies.js'
import {
    PlateRestSeconds,
    PlateTallyAnimator,
    TagFadeMs,
    TagRestMs
} from './plateTallyAnimator.svelte.js'

const Coins: PlateTally = { playerId: 'p1', cell: 'shillings', count: 11, change: 4, at: 0.97 }
const Iron: PlateTally = { playerId: 'p1', cell: 'good:iron', count: 0, change: -1, at: 0 }

const SeaTile = {
    tileId: 'tile.sea.i',
    art: { kind: 'tile', name: 'Sea I', epoch: 1, region: 'sea' },
    place: 0
} as const

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
})

afterEach(() => {
    vi.useRealTimers()
})

function step(
    animator: PlateTallyAnimator,
    tallies: readonly PlateTally[],
    {
        passes = false,
        startsAt = 0,
        after = [],
        arriving = [],
        undoes = false
    }: {
        passes?: boolean
        undoes?: boolean
        arriving?: readonly PlateTally[]
        startsAt?: number
        after?: readonly (readonly [string, number])[]
    } = {}
) {
    const animationContext = new AnimationContext()
    animationContext.actionTimeline.pause()
    animator.onGameStateChange({
        tallies,
        arriving,
        after: new Map([...after, ...tallies.map(({ cell, count }) => [cell, count] as const)]),
        animationContext,
        startsAt,
        passes,
        undoes
    })
    return animationContext.actionTimeline
}

describe('Contract, The own plate: the counts as the pieces land', () => {
    it('a count and its tag change at the last landing, never before', () => {
        const animator = new PlateTallyAnimator(() => false)
        const timeline = step(animator, [Coins], { startsAt: 0.2 })
        timeline.time(1.16)
        expect(animator.counts.get('shillings')).toBeUndefined()
        expect(animator.tags).toEqual([])
        timeline.time(1.18)
        expect(animator.counts.get('shillings')).toBe(11)
        expect(animator.tagOf('p1', 'shillings')?.change).toBe(4)
        expect(animator.tagOf('p2', 'shillings')).toBeUndefined()
    })

    it('a tag rests, then fades by itself, and nothing on the timeline waits for it', () => {
        const animator = new PlateTallyAnimator(() => false)
        const timeline = step(animator, [Iron, Coins])
        expect(timeline.duration()).toBeCloseTo(0.97)
        timeline.progress(1)
        animator.settle({ played: true })
        expect(animator.counts.size).toBe(0)
        vi.advanceTimersByTime(TagRestMs + TagFadeMs - 1)
        expect(animator.tags).toHaveLength(2)
        vi.advanceTimersByTime(1)
        expect(animator.tags).toEqual([])
    })

    it('S15 R-4.3.1 a tile’s cell stands empty for it from the start, is its own as it lands, then the State’s, its tag the points it scored', () => {
        const animator = new PlateTallyAnimator(() => false)
        const taken: PlateTally = {
            playerId: 'p1',
            cell: `tile:${SeaTile.tileId}`,
            count: 1,
            change: 3,
            at: 0.7,
            tile: SeaTile
        }
        const timeline = step(animator, [taken])
        timeline.time(0.6)
        expect(animator.tiles).toEqual([{ ...SeaTile, coming: true }])
        expect(animator.tags).toEqual([])
        timeline.progress(1)
        expect(animator.tiles).toEqual([{ ...SeaTile, coming: false }])
        animator.settle({ played: true })
        expect(animator.tiles).toEqual([])
        expect(animator.tagOf('p1', taken.cell)?.change).toBe(3)
    })

    it('R-4.3-H1 a tile that scores nothing has no tag', () => {
        const animator = new PlateTallyAnimator(() => false)
        step(animator, [
            {
                playerId: 'p1',
                cell: `tile:${SeaTile.tileId}`,
                count: 1,
                change: 0,
                at: 0.7,
                tile: SeaTile
            }
        ]).progress(1)
        expect(animator.tiles).toEqual([{ ...SeaTile, coming: false }])
        expect(animator.tags).toEqual([])
    })

    it('S17 R-3.9.3 a tended landscape’s points are told at its space, whoever tends it', () => {
        const animator = new PlateTallyAnimator(() => false)
        const tended: PlateTally = {
            playerId: 'p2',
            cell: landscapeCell('space.forest.2'),
            spaceId: 'space.forest.2',
            count: 2,
            change: 2,
            at: 1.4
        }
        const timeline = step(animator, [tended])
        timeline.time(1.3)
        expect(animator.landscapeTag).toBeUndefined()
        timeline.progress(1)
        expect(animator.landscapeTag).toMatchObject({
            spaceId: 'space.forest.2',
            tag: { change: 2 }
        })
        expect(animator.counts.size).toBe(0)
    })

    it('the plate passes to another seat half a second after the last landing', () => {
        const animator = new PlateTallyAnimator(() => false)
        expect(step(animator, [Coins], { passes: true }).duration()).toBeCloseTo(
            0.97 + PlateRestSeconds
        )
    })

    it('the next seat’s plate never shows the tag, not even as it fades', () => {
        const animator = new PlateTallyAnimator(() => false)
        step(animator, [Coins], { passes: true }).progress(1)
        expect(animator.tags).toHaveLength(1)
        animator.settle({ played: true })
        expect(animator.tags).toEqual([])
    })

    it('an Undo that brings the plate back to a seat shows its tags once the plate is that seat’s', () => {
        const animator = new PlateTallyAnimator(() => false)
        const back: PlateTally = { ...Coins, playerId: 'p2', change: -4, at: 0 }
        step(animator, [], { passes: true, arriving: [back] }).progress(1)
        expect(animator.tags).toEqual([])
        animator.settle({ played: true })
        expect(animator.tagOf('p2', 'shillings')?.change).toBe(-4)
        vi.advanceTimersByTime(TagRestMs + TagFadeMs)
        expect(animator.tags).toEqual([])

        step(animator, [], { passes: true, arriving: [back] })
        animator.settle({ played: false })
        expect(animator.tags).toEqual([])
    })

    it('an Undo that passes the plate back waits for no number', () => {
        const animator = new PlateTallyAnimator(() => false)
        expect(step(animator, [Iron], { passes: true, undoes: true }).duration()).toBe(0)
    })

    it('a later Action of the same run that passes the plate waits for the number too', () => {
        const animator = new PlateTallyAnimator(() => false)
        step(animator, [Coins]).progress(1)
        expect(step(animator, [], { passes: true }).duration()).toBeCloseTo(PlateRestSeconds)
    })

    it('a number waits once: the Actions after the one that passed the plate wait for nothing', () => {
        const animator = new PlateTallyAnimator(() => false)
        step(animator, [Coins], { passes: true }).progress(1)
        expect(step(animator, [], { passes: true }).duration()).toBe(0)
        expect(step(animator, [Iron], { passes: true }).duration()).toBeCloseTo(PlateRestSeconds)
    })

    it('an Action that changes a count with no flight, after one that flew, shows its own count', () => {
        const animator = new PlateTallyAnimator(() => false)
        step(animator, [Coins, Iron]).progress(1)
        step(animator, [], {
            after: [
                ['shillings', 9],
                ['good:iron', 0],
                ['good:wood', 2]
            ]
        })
        expect(animator.counts).toEqual(
            new Map([
                ['shillings', 9],
                ['good:iron', 0]
            ])
        )
    })

    it('R-4.6-H4 a ship bought after the last one sailed reads 1, in the same run or its own', () => {
        const Ship = 'vessel:ship'
        const sails: PlateTally = { playerId: 'p1', cell: Ship, count: 0, change: -1, at: 0 }
        const bought: PlateTally = { ...sails, count: 1, change: 1, at: 0.5 }
        const animator = new PlateTallyAnimator(() => false)
        step(animator, [sails]).progress(1)
        expect(animator.counts.get(Ship)).toBe(0)
        step(animator, [bought]).progress(1)
        expect(animator.counts.get(Ship)).toBe(1)
        expect(animator.tagOf('p1', Ship)?.change).toBe(1)

        const undrawn = new PlateTallyAnimator(() => false)
        step(undrawn, [sails]).progress(1)
        step(undrawn, [], { after: [[Ship, 1]] }).progress(1)
        expect(undrawn.counts.get(Ship)).toBe(1)

        const settled = new PlateTallyAnimator(() => false)
        step(settled, [sails]).progress(1)
        settled.settle({ played: true })
        expect(settled.counts.get(Ship)).toBeUndefined()
        step(settled, [bought]).progress(1)
        expect(settled.counts.get(Ship)).toBe(1)
    })

    it('a plate that passes with no number changed waits for nothing', () => {
        const animator = new PlateTallyAnimator(() => false)
        expect(step(animator, [], { passes: true }).duration()).toBe(0)
        step(animator, [Coins]).progress(1)
        animator.settle({ played: true })
        expect(step(animator, [], { passes: true }).duration()).toBe(0)
    })

    it('S66 a change that cuts the flights short leaves no tag and no count, nor does a late tween', () => {
        const animator = new PlateTallyAnimator(() => false)
        const timeline = step(animator, [Iron, Coins])
        timeline.time(0.3)
        expect(animator.tags).toHaveLength(1)
        animator.settle({ played: true })
        expect(animator.tags).toEqual([])
        expect(animator.counts.size).toBe(0)
        timeline.progress(1)
        expect(animator.tags).toEqual([])
        expect(animator.counts.size).toBe(0)
    })

    it('the next change takes a standing tag away at once, with no fade', () => {
        const animator = new PlateTallyAnimator(() => false)
        step(animator, [Coins]).progress(1)
        animator.settle({ played: true })
        expect(animator.tags).toHaveLength(1)
        step(animator, [])
        expect(animator.tags).toEqual([])
    })

    it('an Undo or a view switch leaves no tag', () => {
        const animator = new PlateTallyAnimator(() => false)
        step(animator, [Coins]).progress(1)
        animator.settle({ played: false })
        expect(animator.tags).toEqual([])
    })

    it('S65 reduced motion: the count and the tag at once, gone with no fade', () => {
        const animator = new PlateTallyAnimator(() => true)
        const timeline = step(animator, [Coins])
        expect(timeline.duration()).toBe(0)
        timeline.progress(1)
        expect(animator.counts.get('shillings')).toBe(11)
        animator.settle({ played: true })
        vi.advanceTimersByTime(TagRestMs + TagFadeMs - 1)
        expect(animator.tags).toHaveLength(1)
        vi.advanceTimersByTime(1)
        expect(animator.tags).toEqual([])
    })
})
