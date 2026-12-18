import type { Point } from '@tabletop/common'
import { cellKey } from '@tabletop/food-chain-magnate'

export type RouteMark = { source: string; wanted: boolean }

// The drinks pressed, oldest first, and the route in hand.
export type RoutePlan = { marks: RouteMark[]; key?: string }

type RouteChoice = { key: string; sources: { cell: Point }[] }

const PLAN_MARK = '|'
const MARKS_MARK = ' '
const WANTED = '+'
const LEFT_OUT = '-'

export function planSite(plan: RoutePlan): string {
    const marks = plan.marks.map((mark) => `${mark.wanted ? WANTED : LEFT_OUT}${mark.source}`)
    return `${plan.key ?? ''}${PLAN_MARK}${marks.join(MARKS_MARK)}`
}

export function sitePlan(site: string | undefined): RoutePlan {
    if (site === undefined) return { marks: [] }
    const [key, marks = ''] = site.split(PLAN_MARK)
    return {
        marks: marks
            .split(MARKS_MARK)
            .filter((mark) => mark !== '')
            .map((mark) => ({ source: mark.slice(1), wanted: mark.startsWith(WANTED) })),
        key: key || undefined
    }
}

function passes(option: RouteChoice, source: string): boolean {
    return option.sources.some((candidate) => cellKey(candidate.cell) === source)
}

function fits(option: RouteChoice, mark: RouteMark): boolean {
    return passes(option, mark.source) === mark.wanted
}

// Drinks that no route separates go together: two sources on one map tile under a zeppelin, or
// two beside the same dead-end road. A press on any of them stands for them all.
function standIn(options: RouteChoice[], source: string): string {
    const routesPast = (candidate: string) =>
        options
            .filter((option) => passes(option, candidate))
            .map((option) => option.key)
            .join(PLAN_MARK)
    const mine = routesPast(source)
    const sources = options.flatMap((option) => option.sources.map((had) => cellKey(had.cell)))
    return [...new Set(sources)].sort().find((other) => routesPast(other) === mine) ?? source
}

// Routes are given fullest first. Earlier presses are kept where a route can still take them in,
// the latest winning where they cannot all be had.
export function planAfterPress(
    options: RouteChoice[],
    plan: RoutePlan,
    pressed: Point
): RoutePlan | undefined {
    const source = standIn(options, cellKey(pressed))
    const inHand = options.find((option) => option.key === plan.key)
    const latest = { source, wanted: !(inHand && passes(inHand, source)) }
    const earlier = plan.marks.filter((mark) => mark.source !== source)
    const held = latest.wanted ? [] : earlier.filter((mark) => mark.wanted)
    let candidates = options.filter(
        (option) => fits(option, latest) && held.every((mark) => fits(option, mark))
    )
    if (candidates.length === 0) return undefined

    const kept: RouteMark[] = []
    for (const mark of [...earlier].reverse()) {
        const narrowed = candidates.filter((option) => fits(option, mark))
        if (narrowed.length === 0) continue
        candidates = narrowed
        kept.unshift(mark)
    }

    const shared = (option: RouteChoice) =>
        (inHand?.sources ?? []).filter((had) => passes(option, cellKey(had.cell))).length
    const added = (option: RouteChoice) => option.sources.length - shared(option)
    const [closest] = [...candidates].sort(
        (a, b) => shared(b) - shared(a) || (latest.wanted ? 0 : added(a) - added(b))
    )
    if (!latest.wanted && shared(closest) === 0) return { marks: [] }
    return { marks: [...kept, latest], key: closest.key }
}
