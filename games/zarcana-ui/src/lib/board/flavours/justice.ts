import type { Point } from '@tabletop/common'
import {
    type DrawnEffect,
    fx,
    type Outline,
    plasticColor,
    type PyramidColor,
    type Shade,
    TEMPO
} from '@tabletop/card-territory-ui'

const {
    dot,
    eased,
    easeOut,
    kit,
    loop,
    polygon,
    polyline,
    round,
    swell,
    through,
    GOLD,
    GOLD_BAR,
    GOLD_EDGE
} = fx

// Justice: her sword stands point up over the minion and her scales hang from it, a pan enamelled in
// each player's colour with their hand in it, its cards edged alike. They tip; the hands cross over,
// each into the other's pan; and they come level.
export function justice(
    at: Point,
    base: Point,
    outline: Outline,
    colors: readonly [PyramidColor, PyramidColor]
): DrawnEffect {
    const length = 1.6 * TEMPO
    const ARM = 74
    const DROP = 56
    const PAN = 34
    const RIM = 8.5
    const CARD = 27
    const LEAVES = [-1, 0, 1]
    const enamel = (color: PyramidColor): Shade => ({
        angle: 90,
        stops: [
            [0, plasticColor(color, 'pale')],
            [0.24, plasticColor(color, 'lit')],
            [0.6, plasticColor(color, 'body')],
            [1, plasticColor(color, 'deep')]
        ]
    })
    const hollow = (color: PyramidColor): Shade => ({
        angle: 90,
        stops: [
            [0, plasticColor(color, 'deep')],
            [1, plasticColor(color, 'body')]
        ]
    })
    const [mine, theirs] = colors
    const STEEL = '#2f3850'
    const { inks, at: part } = kit({
        wash: { fill: '#fff3c9', under: true },
        ring: { stroke: '#fff2c4', width: 2.5, under: true },
        hollowLeft: { fill: hollow(mine), stroke: GOLD_EDGE, width: 1.4 },
        hollowRight: { fill: hollow(theirs), stroke: GOLD_EDGE, width: 1.4 },
        chains: { stroke: '#7a4d0c', width: 1.2 },
        links: { fill: '#f2c544', stroke: '#6b410a', width: 0.7 },
        blade: {
            fill: {
                angle: 0,
                stops: [
                    [0, '#ffffff'],
                    [1, '#c4d1e8']
                ]
            },
            stroke: STEEL,
            width: 1.5
        },
        bevel: {
            fill: {
                angle: 0,
                stops: [
                    [0, '#7f93b8'],
                    [1, '#b9c7de']
                ]
            }
        },
        fuller: { stroke: '#5d6f94', width: 1.3 },
        guard: { fill: GOLD, stroke: GOLD_EDGE, width: 1.5 },
        grip: {
            fill: {
                angle: 0,
                stops: [
                    [0, '#8f2f2a'],
                    [0.45, '#c9564a'],
                    [1, '#54130f']
                ]
            },
            stroke: '#3d0c0a',
            width: 1.2
        },
        beam: { fill: GOLD_BAR, stroke: GOLD_EDGE, width: 1.6 },
        boss: { fill: GOLD, stroke: GOLD_EDGE, width: 1.5 },
        jewel: {
            fill: {
                angle: 55,
                stops: [
                    [0, '#ffffff'],
                    [0.35, '#bfe6ff'],
                    [1, '#2f78b8']
                ]
            },
            stroke: '#1c3f63',
            width: 1
        },
        gemLeft: { fill: enamel(mine), stroke: GOLD_EDGE, width: 1.3 },
        gemRight: { fill: enamel(theirs), stroke: GOLD_EDGE, width: 1.3 },
        bowlLeft: { fill: enamel(mine), stroke: GOLD_EDGE, width: 1.5 },
        bowlRight: { fill: enamel(theirs), stroke: GOLD_EDGE, width: 1.5 },
        rims: { fill: GOLD_BAR, stroke: GOLD_EDGE, width: 1.1 },
        gleam: { fill: '#ffffff' }
    })
    return {
        kind: 'drawn',
        length,
        backs: colors.flatMap((color) => LEAVES.map(() => ({ edge: plasticColor(color, 'body') }))),
        backsAt: part('bowlLeft'),
        inks,
        draw(t, pen, view, lay) {
            const up = easeOut(through(t, 0, 0.26 * TEMPO))
            const gone = through(t, length - 0.24 * TEMPO, 0.24 * TEMPO)
            const shown = 1 - gone
            const settle = through(t, 0.12 * TEMPO, 1.1 * TEMPO)
            const tip = 0.34 * Math.cos(settle * Math.PI * 3.5) * (1 - settle) ** 0.8
            const visible = up > 0.05 && gone < 1
            const ink = (name: Parameters<typeof part>[0], d: string, opacity = 1) =>
                pen(part(name), visible ? d : '', opacity * shown)

            const foot = { x: at.x, y: at.y + 6 }
            const place = (x: number, y: number) => ({ x: foot.x + x * up, y: foot.y - y * up })
            const pivot = place(0, 118)
            const spot = ({ x, y }: Point, r: number) => dot(x, y, r * up)

            // The sword: its blade's two faces, its guard curling up at the ends, a bound grip.
            ink(
                'blade',
                polygon([
                    place(-7, 30),
                    place(-5.5, 142),
                    place(0, 160),
                    place(5.5, 142),
                    place(7, 30)
                ])
            )
            ink('bevel', polygon([place(0, 30), place(0, 158), place(4.6, 141.5), place(6, 30)]))
            ink('fuller', polyline([place(0, 34), place(0, 132)]), 0.8)
            const guard = [
                [-27, 35],
                [-25, 28],
                [-15, 25.5],
                [-6, 23],
                [6, 23],
                [15, 25.5],
                [25, 28],
                [27, 35],
                [21, 33.5],
                [12, 32],
                [0, 34],
                [-12, 32],
                [-21, 33.5]
            ] as const
            ink('guard', polygon(guard.map(([x, y]) => place(x, y))) + spot(place(0, 1), 6))
            ink(
                'grip',
                polygon([
                    place(-3.6, 24),
                    place(-4.4, 14),
                    place(-3.6, 5),
                    place(3.6, 5),
                    place(4.4, 14),
                    place(3.6, 24)
                ])
            )

            // The beam, swelling at its middle, its ends curling up to where the chains hang.
            const along = (x: number, y: number) => ({
                x: pivot.x + (x * Math.cos(tip) - y * Math.sin(tip)) * up,
                y: pivot.y + (x * Math.sin(tip) + y * Math.cos(tip)) * up
            })
            const STEPS = 20
            const edge = (sign: number) =>
                Array.from({ length: STEPS + 1 }, (_, step) => {
                    const x = -ARM + (step / STEPS) * ARM * 2
                    const share = Math.abs(x) / ARM
                    const thick =
                        2.3 + 4.6 * (1 - share) ** 2 + 1.5 * Math.sin(share * Math.PI * 3) ** 2
                    return along(x, -9 * share ** 3 + sign * thick)
                })
            ink('beam', polygon([...edge(-1), ...edge(1).reverse()]))
            ink('boss', spot(pivot, 11))
            ink('jewel', spot(pivot, 6.3))
            const ends = [along(-ARM, -9), along(ARM, -9)] as const
            const [leftEnd, rightEnd] = ends
            ink('gemLeft', spot(leftEnd, 6))
            ink('gemRight', spot(rightEnd, 6))

            // The pans hang plumb however the beam tips.
            const pans = [
                { x: leftEnd.x, y: leftEnd.y + DROP * up },
                { x: rightEnd.x, y: rightEnd.y + DROP * up }
            ] as const
            const [left, right] = pans
            const r = PAN * up
            const rim = RIM * up
            const mouth = ({ x, y }: Point) =>
                `M${round(x - r)} ${round(y)}A${round(r)} ${round(rim)} 0 1 1 ${round(x + r)} ${round(y)}A${round(r)} ${round(rim)} 0 1 1 ${round(x - r)} ${round(y)}Z`
            const bowl = ({ x, y }: Point) =>
                `M${round(x - r)} ${round(y)}A${round(r)} ${round(rim)} 0 0 0 ${round(x + r)} ${round(y)}` +
                `C${round(x + r * 0.82)} ${round(y + 27 * up)} ${round(x - r * 0.82)} ${round(y + 27 * up)} ${round(x - r)} ${round(y)}Z`
            const lip = ({ x, y }: Point) =>
                `M${round(x - r - 1.5)} ${round(y - 1)}A${round(r + 1.5)} ${round(rim)} 0 0 0 ${round(x + r + 1.5)} ${round(y - 1)}` +
                `L${round(x + r + 1.5)} ${round(y + 3.4 * up)}A${round(r + 1.5)} ${round(rim)} 0 0 1 ${round(x - r - 1.5)} ${round(y + 3.4 * up)}Z`
            const shine = ({ x, y }: Point) =>
                `M${round(x - r * 0.66)} ${round(y + 12.5 * up)}Q${round(x - r * 0.42)} ${round(y + 18.5 * up)} ${round(x - r * 0.05)} ${round(y + 20 * up)}` +
                `Q${round(x - r * 0.38)} ${round(y + 14.5 * up)} ${round(x - r * 0.66)} ${round(y + 12.5 * up)}Z`
            ink('hollowLeft', mouth(left))
            ink('hollowRight', mouth(right))
            ink('bowlLeft', bowl(left))
            ink('bowlRight', bowl(right))
            ink('rims', lip(left) + lip(right))
            ink('gleam', shine(left) + shine(right), 0.6)
            const chains = ends.flatMap((end, index) => {
                const pan = pans[index === 0 ? 0 : 1]
                return [-0.97, 0, 0.97].map((share) => ({
                    end,
                    to: { x: pan.x + share * r, y: pan.y - (share === 0 ? rim : 0) }
                }))
            })
            ink('chains', chains.map(({ end, to }) => polyline([end, to])).join(''))
            const LINKS = 7
            ink(
                'links',
                chains
                    .flatMap(({ end, to }) =>
                        Array.from({ length: LINKS }, (_, link) => {
                            const share = (link + 1) / (LINKS + 0.6)
                            return dot(
                                end.x + (to.x - end.x) * share,
                                end.y + (to.y - end.y) * share,
                                1.7 * up
                            )
                        })
                    )
                    .join('')
            )

            // The hands cross, one over the other, closing up as they go.
            const cross = through(t, 0.44 * TEMPO, 0.52 * TEMPO)
            const v = eased(cross)
            colors.forEach((_, hand) => {
                const from = pans[hand === 0 ? 0 : 1]
                const to = pans[hand === 0 ? 1 : 0]
                const lift = hand === 0 ? 74 : 16
                LEAVES.forEach((leaf, index) => {
                    const back = hand * LEAVES.length + index
                    if (!visible) {
                        lay(back)
                        return
                    }
                    const spread = 1 - 0.7 * swell(v)
                    lay(back, {
                        x: from.x + (to.x - from.x) * v + leaf * 12 * spread * up,
                        y:
                            from.y +
                            (to.y - from.y) * v -
                            (17 - Math.abs(leaf) * 2.5 + lift * swell(v)) * up,
                        width: CARD * up,
                        turn: leaf * 17 * spread,
                        opacity: shown
                    })
                })
            })
            const level = through(t, 1.05 * TEMPO, 0.4 * TEMPO)
            const lit = level > 0 && level < 1
            pen(
                part('ring'),
                lit ? loop(base, outline, view, 4 + 36 * easeOut(level)) : '',
                1 - level
            )
            pen(part('wash'), lit ? loop(base, outline, view, 14) : '', 0.5 * swell(level))
        }
    }
}
