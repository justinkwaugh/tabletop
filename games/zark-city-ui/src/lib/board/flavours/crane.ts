import type { Point } from '@tabletop/common'
import {
    type BoardView,
    type Departure,
    type DrawnEffect,
    fx,
    TEMPO
} from '@tabletop/card-territory-ui'
import { DAWN } from '$lib/model/badgeInks.js'
import { type Body, tallOf } from './body.js'
import { blockInks, blocksOf, DUST_INKS, dustOf } from './rubble.js'

// A pyramid demolished: a crane goes up behind its card, as the city does behind one laid, and swings
// its ball through it from the attacker's side. The larger the pyramid, the heavier the ball.

const { dot, eased, easeIn, easeOut, kit, polygon, polyline, round, spring, swell, through } = fx

const RISES = 0.24 * TEMPO
const WINDS_AT = RISES * 0.4
const LETS_GO = 0.3 * TEMPO
const HITS = LETS_GO + 0.26 * TEMPO
const RUBBLE = 0.66 * TEMPO
const SWINGS = 0.46 * TEMPO
const HAULED_AT = HITS + 0.34 * TEMPO
const SINKS_AT = HAULED_AT + 0.16 * TEMPO
const SINKING = 0.24 * TEMPO
const LENGTH = Math.max(HITS + RUBBLE, SINKS_AT + SINKING)

const WOUND_BACK = 0.98
const SWINGS_OUT = 0.74
const ARM_OVER_CARD = 40
const PUSH = 240
const IRON = '#4a2405'

// The ball's angle from hanging straight, before the pyramid positive: wound back, dropped, and swung
// on until it is hauled up.
function angleAt(t: number): number {
    if (t < LETS_GO) return WOUND_BACK * eased(through(t, WINDS_AT, LETS_GO - WINDS_AT))
    if (t < HITS) {
        const dropped = easeOut(through(t, LETS_GO, HITS - LETS_GO)) ** 1.15
        return WOUND_BACK * Math.cos((Math.PI / 2) * dropped)
    }
    const since = t - HITS
    const stills = 1 - eased(through(t, HAULED_AT, 0.2 * TEMPO))
    return -SWINGS_OUT * Math.sin((Math.PI * since) / SWINGS) * Math.exp(-0.7 * since) * stills
}

// How far the ball is let down from the arm.
const letDown = (t: number) =>
    eased(through(t, WINDS_AT, LETS_GO - WINDS_AT)) *
    (1 - eased(through(t, HAULED_AT, 0.18 * TEMPO)))

export function wrecked(
    body: Body,
    attacker: Point | undefined,
    view: BoardView
): { effect: DrawnEffect; leaves: Departure } {
    const way = attacker && attacker.x > body.at.x + 5 ? -1 : 1
    const radius = 9 + 2.7 * body.size
    // The card's far edge, behind which the crane goes up: what is below it is out of sight.
    const ground = body.card.y - (body.side / 2) * view.tilt
    const arm = ground - ARM_OVER_CARD
    const mast = body.card.x + way * body.side * 0.4
    const struck = body.at.y - tallOf(body) * 0.36 * body.scale * view.rise
    const armReach = Math.abs(mast - body.at.x) + 20
    const along = (far: number) => mast - way * far
    const seen = (y: number) => Math.min(y, ground)
    const bar = (a: Point, b: Point) =>
        a.y >= ground && b.y >= ground
            ? ''
            : polyline([
                  { x: a.x, y: seen(a.y) },
                  { x: b.x, y: seen(b.y) }
              ])
    const slab = (x: number, y: number, width: number, height: number) =>
        y >= ground
            ? ''
            : polygon([
                  { x, y },
                  { x: x + width, y },
                  { x: x + width, y: seen(y + height) },
                  { x, y: seen(y + height) }
              ])
    // The ball, cut off by the card's edge while it hangs behind it.
    const ballAt = ({ x, y }: Point, r: number, behind: boolean) => {
        if (!behind || y + r <= ground) return dot(x, y, r)
        const cut = ground - y
        if (cut <= -r) return ''
        const half = Math.sqrt(r * r - cut * cut)
        return `M${round(x - half)} ${round(ground)}A${round(r)} ${round(r)} 0 ${cut > 0 ? 1 : 0} 1 ${round(x + half)} ${round(ground)}Z`
    }

    // The tower's two rails and the arm's, braced to and fro, and a stay over the top.
    const frame = (top: number) => {
        const rails =
            bar({ x: mast - 4.5, y: ground }, { x: mast - 4.5, y: top - 3 }) +
            bar({ x: mast + 4.5, y: ground }, { x: mast + 4.5, y: top - 3 }) +
            bar({ x: along(-15), y: top }, { x: along(armReach), y: top }) +
            bar({ x: along(-15), y: top - 6 }, { x: along(armReach - 6), y: top - 6 }) +
            bar({ x: along(armReach - 6), y: top - 6 }, { x: along(armReach), y: top })
        let braces =
            bar({ x: along(-14), y: top - 6 }, { x: mast, y: top - 14 }) +
            bar({ x: mast, y: top - 14 }, { x: along(armReach * 0.62), y: top - 6 })
        for (let y = ground, side = -4; y - 8 > top; y -= 8, side = -side)
            braces += bar({ x: mast + side, y }, { x: mast - side, y: y - 8 })
        for (let far = 6, low = true; far < armReach - 8; far += 7, low = !low)
            braces += bar(
                { x: along(far), y: low ? top : top - 6 },
                { x: along(far + 7), y: low ? top - 6 : top }
            )
        return { rails, braces }
    }

    const { inks, at: part } = kit({
        frameEdge: { stroke: IRON, width: 4.6, under: true },
        cabEdge: { fill: IRON, stroke: IRON, width: 2.4, under: true },
        braces: { stroke: DAWN.glow, width: 1.4, under: true },
        rails: { stroke: DAWN.ring, width: 2.6, under: true },
        cab: { fill: DAWN.light, under: true },
        window: { fill: '#bfe4f5', under: true },
        weight: { fill: '#8f99b3', under: true },
        ...blockInks(body.color),
        ...DUST_INKS,
        blur: { fill: 'rgba(30, 38, 66, 0.13)' },
        chainEdge: { stroke: '#11162c', width: 4 },
        chain: { stroke: '#d5dae6', width: 1.7 },
        ballEdge: { fill: '#0c1022' },
        ball: {
            fill: {
                round: { x: 0.34, y: 0.28, r: 0.8 },
                stops: [
                    [0, '#a9b4d3'],
                    [0.35, '#515c86'],
                    [1, '#1b2140']
                ]
            }
        },
        shackle: { fill: DAWN.light, stroke: IRON, width: 1 },
        flash: { fill: fx.halo('255, 236, 170', 0.95) },
        burst: { fill: '#fff3b8', stroke: DAWN.ring, width: 1.2 }
    })
    const broken = blocksOf(body, view, {
        low: 0,
        high: tallOf(body),
        push: way * PUSH,
        seed: 5
    })

    const effect: DrawnEffect = {
        kind: 'drawn',
        length: LENGTH,
        inks,
        draw(t, pen) {
            const up = spring(through(t, 0, RISES)) * (1 - easeIn(through(t, SINKS_AT, SINKING)))
            const top = arm + (1 - up) * (ground - arm + 18)
            const { rails, braces } = frame(top)
            const cab = slab(mast - 7, top - 1, 14, 12)
            const weight = slab(along(-15) - 5, top - 3, 10, 11)
            pen(part('frameEdge'), rails + braces)
            pen(part('cabEdge'), cab + weight)
            pen(part('rails'), rails)
            pen(part('braces'), braces)
            pen(part('cab'), cab)
            pen(part('window'), slab(mast - 4.5, top + 1.5, 9, 4.5))
            pen(part('weight'), weight)

            const pivot = { x: body.at.x, y: top + 1 }
            const [angle, out] = [angleAt(t), letDown(t)]
            const behind = out < 0.35
            const short = radius + 7
            const long = short + (struck - (arm + 1) - short) * out
            const hung = (far: number, turned = angle): Point => ({
                x: pivot.x - Math.sin(turned) * way * far,
                y: pivot.y + Math.cos(turned) * far
            })
            const ball = hung(long)
            const link = hung(long - radius - 1)
            const chain =
                pivot.y >= ground ? '' : behind ? bar(pivot, link) : polyline([pivot, link])
            const across = { x: Math.cos(angle), y: Math.sin(angle) * way }
            const [neck, collar] = [hung(long - radius - 4), hung(long - radius + 2)]
            const shackle = [
                { at: neck, off: -2.16 },
                { at: neck, off: 2.16 },
                { at: collar, off: 3.6 },
                { at: collar, off: -3.6 }
            ].map(({ at, off }) => ({ x: at.x + across.x * off, y: at.y + across.y * off }))
            const dropping = t > LETS_GO && t < HITS + 0.05
            pen(
                part('blur'),
                dropping
                    ? [0.09, 0.18, 0.27]
                          .map((lag) => {
                              const { x, y } = hung(long, angle + lag)
                              return dot(x, y, radius * (1 - lag))
                          })
                          .join('')
                    : ''
            )
            pen(part('chainEdge'), chain)
            pen(part('chain'), chain)
            pen(part('ballEdge'), ballAt(ball, radius + 1.1, behind))
            pen(part('ball'), ballAt(ball, radius - 0.2, behind))
            pen(
                part('shackle'),
                behind && link.y >= ground
                    ? ''
                    : polygon(shackle.map(({ x, y }) => ({ x, y: behind ? seen(y) : y })))
            )

            const since = t - HITS
            const blocks = broken(since, RUBBLE)
            pen(part('blockUnder'), blocks.under)
            pen(part('blockShade'), blocks.shade)
            pen(part('blockLit'), blocks.lit)
            const dust = dustOf(body.at, view, through(since, 0.03 * TEMPO, 0.52 * TEMPO), {
                reach: body.reach * 0.9,
                count: 8,
                seed: 3
            })
            pen(part('dust'), dust.dark)
            pen(part('dustLit'), dust.lit)
            const flash = through(since, -0.01, 0.17 * TEMPO)
            const lit = flash > 0 && flash < 1
            const hit = { x: body.at.x - way * 6, y: struck }
            pen(part('flash'), lit ? dot(hit.x, hit.y, 22 + 28.6 * flash) : '', 0.8)
            pen(
                part('burst'),
                lit ? fx.starPath(hit, 30 * swell(0.3 + 0.7 * flash), 9 * (1 - flash), 9, 0.3) : ''
            )
        }
    }
    return {
        effect,
        leaves: {
            pieceId: body.pieceId,
            length: HITS + 0.02,
            pose: (t) => ({ up: 0, scale: 1, opacity: t < HITS ? 1 : 0 })
        }
    }
}
