import type { BoundingBox, Point } from '@tabletop/common'
import { circleD, rectD } from './veilShapes.js'

const FullTurn = 2 * Math.PI

interface Arc {
    readonly from: Point
    readonly to: Point
    readonly large: boolean
}

function openArcs(centre: Point, others: readonly Point[], radius: number): readonly Arc[] {
    const covered = others
        .flatMap(({ x, y }) => {
            const apart = Math.hypot(x - centre.x, y - centre.y)
            if (apart >= 2 * radius) {
                return []
            }
            const half = Math.acos(apart / (2 * radius))
            const from = (Math.atan2(y - centre.y, x - centre.x) - half + 2 * FullTurn) % FullTurn
            return [{ from, to: from + 2 * half }]
        })
        .toSorted((one, other) => one.from - other.from)
    if (covered.length === 0) {
        return []
    }
    const at = (angle: number): Point => ({
        x: centre.x + radius * Math.cos(angle),
        y: centre.y + radius * Math.sin(angle)
    })
    const [first] = covered
    const arcs: Arc[] = []
    // One that begins late in the turn may reach over its start.
    let reach = Math.max(...covered.map(({ to }) => to - FullTurn), first.from)
    for (const { from, to } of [...covered, { from: first.from + FullTurn, to: 0 }]) {
        if (from > reach) {
            arcs.push({ from: at(reach), to: at(from), large: from - reach > Math.PI })
        }
        reach = Math.max(reach, to)
    }
    return arcs
}

function outlinesOf(arcs: readonly Arc[], radius: number): readonly string[] {
    const waiting = [...arcs]
    const outlines: string[] = []
    const apart = (one: Point, other: Point) => Math.hypot(one.x - other.x, one.y - other.y)
    for (let start = waiting.shift(); start; start = waiting.shift()) {
        const parts = [`M${start.from.x} ${start.from.y}`]
        for (let arc: Arc | undefined = start; arc;) {
            const { to, large }: Arc = arc
            parts.push(`A${radius} ${radius} 0 ${large ? 1 : 0} 1 ${to.x} ${to.y}`)
            const next = waiting.findIndex(({ from }) => apart(from, to) < 0.01)
            arc = next < 0 ? undefined : waiting.splice(next, 1)[0]
        }
        outlines.push(`${parts.join(' ')} Z`)
    }
    return outlines
}

/** Read by the even-odd rule. */
export function litVeil(view: BoundingBox, lit: readonly Point[], radius: number): string {
    const arcs = lit.map((centre) =>
        openArcs(
            centre,
            lit.filter((other) => other !== centre),
            radius
        )
    )
    const alone = lit.filter((_, index) => arcs[index].length === 0)
    return [
        rectD(view),
        ...alone.map(({ x, y }) => circleD(x, y, radius)),
        ...outlinesOf(arcs.flat(), radius)
    ].join(' ')
}
