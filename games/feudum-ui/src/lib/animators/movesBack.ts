import type { GameAction, Point } from '@tabletop/common'
import { isMove, type VesselType } from '@tabletop/feudum'
import { RideDrop, Rider, spaceGeometry, vesselTokenAt } from '$lib/utils/boardGeometry.js'
import {
    keyOfRef,
    pathLength,
    placedPieces,
    planDirect,
    routeWalk,
    shifted,
    waysOf,
    type BoardChange,
    type BoardMotion,
    type BoardPlan,
    type GuildsApart,
    type MotionTarget,
    type MotionToken,
    type MoveWay
} from './boardPlan.js'
import { StepBackSeconds } from './stepRunAnimator.svelte.js'

interface Run {
    readonly key: string
    readonly path: readonly Point[]
    readonly at: number
    readonly duration: number
}

interface StepBack {
    readonly way: MoveWay
    readonly run: Run
    readonly starts: number
    readonly ends: number
}

/** R-4.2.2 */
interface Ride {
    readonly vessel: VesselType
    readonly steps: readonly StepBack[]
}

function easedTimeAt(share: number): number {
    return share < 0.5 ? Math.sqrt(share / 2) : 1 - Math.sqrt((1 - share) / 2)
}

function stepsBack({ from, to }: BoardChange, ways: readonly MoveWay[]): readonly StepBack[] {
    const now = placedPieces(from)
    const then = placedPieces(to)
    const back = ways.toReversed()
    const legs = back.map((way, index) => {
        const key = keyOfRef(way.piece)
        const isFirst = !back.slice(0, index).some(({ piece }) => keyOfRef(piece) === key)
        const isLast = !back.slice(index + 1).some(({ piece }) => keyOfRef(piece) === key)
        const start = isFirst ? now.get(key)?.point : undefined
        const end = isLast ? then.get(key)?.point : undefined
        const path = [
            start ?? spaceGeometry(way.to).centre,
            ...routeWalk(way.routeId, way.from).toReversed(),
            end ?? spaceGeometry(way.from).centre
        ]
        return { key, way, path, length: pathLength(path) }
    })
    const whole = legs.reduce((sum, { length }) => sum + length, 0)
    const steps: StepBack[] = []
    let passed = 0
    for (let index = 0; index < legs.length;) {
        const { key } = legs[index]
        const next = legs.findIndex((leg, at) => at > index && leg.key !== key)
        const own = legs.slice(index, next < 0 ? undefined : next)
        const length = own.reduce((sum, leg) => sum + leg.length, 0)
        const run: Run = {
            key,
            path: own.flatMap(({ path }) => path),
            at: (passed / whole) * StepBackSeconds,
            duration: (length / whole) * StepBackSeconds
        }
        let gone = 0
        const timeAt = (along: number) => run.at + run.duration * easedTimeAt(along / length)
        for (const leg of own) {
            const starts = timeAt(gone)
            gone += leg.length
            steps.push({ way: leg.way, run, starts, ends: timeAt(Math.min(gone, length)) })
        }
        passed += length
        index += own.length
    }
    return steps
}

function ridesBack(steps: readonly StepBack[]): readonly Ride[] {
    return steps.reduce<readonly Ride[]>((rides, step, index) => {
        const { vessel } = step.way
        if (!vessel) {
            return rides
        }
        const open = rides.at(-1)
        return open?.vessel === vessel && open.steps.at(-1) === steps[index - 1]
            ? [...rides.slice(0, -1), { vessel, steps: [...open.steps, step] }]
            : [...rides, { vessel, steps: [step] }]
    }, [])
}

class BackPlan implements BoardPlan {
    readonly tokens: MotionToken[] = []
    readonly motions: BoardMotion[] = []

    token(face: MotionToken['face'], place: Point): MotionTarget {
        const id = `back-${this.tokens.length}`
        this.tokens.push({ id, face, place, layer: 'under' })
        return { token: id }
    }

    follow(target: MotionTarget, { path, at, duration }: Run, below = 0) {
        this.motions.push({
            row: 'pieces',
            target,
            at,
            duration,
            path: shifted(path, 0, below)
        })
    }

    show(target: MotionTarget, at: number, opacity: 0 | 1) {
        this.motions.push({ row: 'pieces', target, at, duration: 0, opacity })
    }
}

/** R-4.2.2 */
function rideBack(plan: BackPlan, { from }: BoardChange, key: string, steps: readonly StepBack[]) {
    const now = placedPieces(from).get(key)?.piece
    const under = now?.kind === 'pawn' ? now.vessel : undefined
    for (const { vessel, steps: ridden } of ridesBack(steps)) {
        const [first] = ridden
        const last = ridden[ridden.length - 1]
        const before = steps.slice(0, steps.indexOf(first)).at(-1)
        const isDrawn = first === steps[0] && under === vessel
        const runs = [...new Set(ridden.map(({ run }) => run))]
        let rider: MotionTarget = { piece: key, part: 'rides' }
        if (!isDrawn) {
            const [place] = shifted([first.run.path[0]], 0, RideDrop)
            rider = plan.token({ kind: 'vessel', vessel, size: Rider.vesselSize }, place)
            for (const run of runs) {
                plan.follow(rider, run, RideDrop)
            }
            plan.show(rider, first.starts, 1)
            // R-4.2.2 It was left where this ride ends: it is taken up from there.
            if (before?.way.left === vessel) {
                const { from: space } = before.way
                if (from.spaces[space].vessels[vessel] === 1) {
                    plan.show({ piece: `vessel:${space}:${vessel}` }, first.starts, 0)
                }
            }
        }
        if (last.way.boards || last.way.places) {
            plan.show(rider, last.ends, 0)
        }
        if (last.way.boards) {
            const left = plan.token(
                { kind: 'vessel', vessel },
                vesselTokenAt(last.way.from, vessel)
            )
            plan.show(left, last.ends, 1)
        }
    }
}

export function planMoveBack(
    change: BoardChange,
    undone: GameAction | undefined,
    apart: GuildsApart = []
): BoardPlan {
    const direct = planDirect(change, apart)
    const steps = isMove(undone) ? stepsBack(change, waysOf(undone)) : []
    if (steps.length === 0) {
        return direct
    }
    const plan = new BackPlan()
    const moved = new Set(steps.map(({ run }) => run.key))
    for (const run of new Set(steps.map((step) => step.run))) {
        plan.follow({ piece: run.key }, run)
    }
    for (const { way, run, starts, ends } of steps) {
        if (way.ferry) {
            const ferry = plan.token({ kind: 'ferry' }, run.path[0])
            plan.follow(ferry, run)
            plan.show(ferry, starts, 1)
            plan.show(ferry, ends, 0)
        }
    }
    for (const key of moved) {
        rideBack(
            plan,
            change,
            key,
            steps.filter(({ run }) => run.key === key)
        )
    }
    return {
        tokens: [...direct.tokens, ...plan.tokens],
        motions: [
            ...direct.motions.filter(
                ({ target }) => !('piece' in target && moved.has(target.piece))
            ),
            ...plan.motions
        ]
    }
}
