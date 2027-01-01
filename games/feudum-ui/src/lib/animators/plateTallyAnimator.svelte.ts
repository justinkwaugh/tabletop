import type { SpaceId } from '@tabletop/feudum'
import { prefersReducedMotion } from 'svelte/motion'
import { ensureDuration, type AnimationContext } from '@tabletop/frontend-components'
import type { JoiningTile } from '$lib/model/ownPlate.js'
import type { PlateTally } from './plateTallies.js'

export const TagRestMs = 600
export const TagFadeMs = 300
export const PlateRestSeconds = 0.5

export interface PlateTag {
    readonly id: number
    readonly playerId: string
    readonly cell: string
    readonly change: number
    /** R-3.9.3 */
    readonly spaceId?: SpaceId
}

export interface LandscapeTag {
    readonly spaceId: SpaceId
    readonly tag: PlateTag
}

export interface PlateTallyChange {
    readonly tallies: readonly PlateTally[]
    readonly arriving?: readonly PlateTally[]
    readonly after: ReadonlyMap<string, number>
    readonly animationContext: AnimationContext
    readonly startsAt: number
    /** R-3.11.2 Seconds a Harvest's split stands before them, with reduced motion too. */
    readonly stands?: number
    readonly passes: boolean
    readonly undoes?: boolean
}

export class PlateTallyAnimator {
    counts: ReadonlyMap<string, number> = $state.raw(new Map())
    tags: readonly PlateTag[] = $state.raw([])
    /** R-4.3.1 */
    tiles: readonly JoiningTile[] = $state.raw([])

    private generation = 0
    private made = 0
    private waiting = 0
    private running = false
    private tallied = false
    private passing = false
    private arriving: readonly PlateTally[] = []
    private readonly timers = new Set<ReturnType<typeof setTimeout>>()

    constructor(private readonly reduced: () => boolean = () => prefersReducedMotion.current) {}

    onGameStateChange({
        tallies,
        arriving = [],
        after,
        animationContext,
        startsAt,
        stands = 0,
        passes,
        undoes = false
    }: PlateTallyChange) {
        this.arriving = arriving
        if (!this.running) {
            this.clearTags()
            this.running = true
        }
        const timeline = animationContext.actionTimeline
        const generation = this.generation
        const changesAt = ({ at }: PlateTally) => (this.reduced() ? stands : startsAt + at)
        // Several Actions may play as one run: a count this one changes with no piece flying shows
        // at once.
        const flown = new Set(tallies.map(({ cell }) => cell))
        this.counts = new Map(
            [...this.counts].map(([cell, count]) => [
                cell,
                flown.has(cell) ? count : (after.get(cell) ?? count)
            ])
        )
        this.waiting += tallies.length
        const joining = tallies.flatMap(({ tile }) => (tile ? [{ ...tile, coming: true }] : []))
        if (joining.length > 0) {
            this.tiles = [...this.tiles, ...joining]
        }
        for (const tally of tallies) {
            timeline.call(() => this.change(tally, generation), [], changesAt(tally))
        }
        this.tallied ||= tallies.length > 0
        this.passing = passes
        if (passes && this.tallied && !undoes) {
            const last = Math.max(0, ...tallies.map(changesAt))
            ensureDuration(timeline, last + PlateRestSeconds)
            this.tallied = false
        }
    }

    tagOf(playerId: string, cell: string): PlateTag | undefined {
        return this.tags.find((tag) => tag.playerId === playerId && tag.cell === cell)
    }

    tagged(playerId: string): ReadonlySet<string> {
        return new Set(this.tags.flatMap((tag) => (tag.playerId === playerId ? [tag.cell] : [])))
    }

    landscapeTag: LandscapeTag | undefined = $derived(
        this.tags.flatMap((tag) => (tag.spaceId ? [{ spaceId: tag.spaceId, tag }] : [])).at(0)
    )

    settle({ played }: { readonly played: boolean }) {
        if (!played || this.passing || this.waiting > 0) {
            this.clearTags()
        }
        this.generation += 1
        this.waiting = 0
        this.running = false
        this.tallied = false
        this.passing = false
        if (this.counts.size > 0) {
            this.counts = new Map()
        }
        if (this.tiles.length > 0) {
            this.tiles = []
        }
        const arriving = played ? this.arriving : []
        this.arriving = []
        for (const tally of arriving) {
            this.raise(tally)
        }
    }

    tell(tally: PlateTally) {
        this.raise(tally)
    }

    private change(tally: PlateTally, generation: number) {
        if (generation !== this.generation) {
            return
        }
        this.waiting -= 1
        const { tile } = tally
        if (!tally.spaceId) {
            this.counts = new Map([...this.counts, [tally.cell, tally.count]])
        }
        if (tile) {
            this.tiles = this.tiles.map((one) =>
                one.tileId === tile.tileId ? { ...one, coming: false } : one
            )
        }
        if (tally.change !== 0) {
            this.raise(tally)
        }
    }

    private raise({ playerId, cell, change, spaceId }: PlateTally) {
        const tag: PlateTag = {
            id: (this.made += 1),
            playerId,
            cell,
            change,
            ...(spaceId ? { spaceId } : {})
        }
        this.tags = [...this.tags.filter((one) => one.cell !== cell), tag]
        const timer = setTimeout(() => {
            this.timers.delete(timer)
            this.tags = this.tags.filter(({ id }) => id !== tag.id)
        }, TagRestMs + TagFadeMs)
        this.timers.add(timer)
    }

    private clearTags() {
        for (const timer of this.timers) {
            clearTimeout(timer)
        }
        this.timers.clear()
        if (this.tags.length > 0) {
            this.tags = []
        }
    }
}
