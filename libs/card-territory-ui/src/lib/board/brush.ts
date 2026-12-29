import type { Point } from '@tabletop/common'

// A stroke of an ink brush from `from` to `to`: a body that swells from a pointed start to its
// fullest past the middle and tapers again, its edges rough where the bristles drag, roughest
// towards its ends, which fray; and spatter thrown off beside it. Drawn the same every time for
// the same seed. For depth, as wet ink stands on the page: the whole body, for a darker
// underside; the core, the body drawn in from its shaded edge; and a sheen, a narrow streak along
// the lit edge. Lit from above.
export type BrushStroke = {
    body: string
    core: string
    sheen: string
    spatter: (Point & { r: number })[]
}

// A small seeded generator (mulberry32), so a stroke keeps its shape from one draw to the next.
function seeded(seed: number): () => number {
    let state = seed >>> 0
    return () => {
        state = (state + 0x6d2b79f5) >>> 0
        let t = state
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

const STEPS = 26

export function brushStroke(from: Point, to: Point, width: number, seed: number): BrushStroke {
    const random = seeded(seed)
    const dx = to.x - from.x
    const dy = to.y - from.y
    const length = Math.hypot(dx, dy) || 1
    const along = { x: dx / length, y: dy / length }
    const across = { x: -along.y, y: along.x }
    const at = (t: number, side: number): Point => ({
        x: from.x + dx * t + across.x * side,
        y: from.y + dy * t + across.y * side
    })
    // Half the width at each point along it: fullest about 60% of the way, the start a little
    // blunter than the end, which trails off to a point.
    const half = (t: number) =>
        (width / 2) * Math.pow(Math.sin(Math.PI * t), 0.55) * (0.8 + 0.3 * t)
    // How ragged each edge is at each point, kept so every layer follows the same edges.
    const edges: { t: number; plus: number; minus: number }[] = []
    for (let step = 0; step <= STEPS; step++) {
        const t = step / STEPS
        // Ragged everywhere, more so towards the ends, where the brush runs dry.
        const dry = 0.35 + 0.9 * Math.abs(t - 0.55) ** 1.5
        const rough = () => 1 + (random() - 0.5) * dry
        edges.push({ t, plus: half(t) * rough(), minus: -half(t) * rough() })
    }
    // The side of the stroke facing up the screen, which the light falls on.
    const up = across.y < 0 ? 1 : -1
    const round = (value: number) => value.toFixed(2)
    // The part of the stroke between two lines along it, each a share of the way from its
    // middle to an edge: -1 the shaded edge, 1 the lit one.
    const band = (from: number, to: number) => {
        const side = (edge: (typeof edges)[number], share: number) => {
            const lit = up > 0 ? edge.plus : edge.minus
            const shaded = up > 0 ? edge.minus : edge.plus
            return share >= 0 ? lit * share : shaded * -share
        }
        const one = edges.map((edge) => at(edge.t, side(edge, to)))
        const other = edges.map((edge) => at(edge.t, side(edge, from))).toReversed()
        return (
            [...one, ...other]
                .map(
                    (point, index) =>
                        `${index === 0 ? 'M' : 'L'}${round(point.x)} ${round(point.y)}`
                )
                .join(' ') + ' Z'
        )
    }
    const body = band(-1, 1)
    const core = band(-0.55, 0.92)
    const sheen = band(0.32, 0.66)
    // Spatter: a few flecks either side, small, nearer the full part of the stroke.
    const spatter = Array.from({ length: 6 }, () => {
        const t = 0.2 + random() * 0.75
        const side = (random() < 0.5 ? -1 : 1) * (width * (0.7 + random() * 0.9))
        return { ...at(t, side), r: width * (0.05 + random() * 0.08) }
    })
    return { body, core, sheen, spatter }
}
