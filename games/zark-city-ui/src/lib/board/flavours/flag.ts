import type { Point } from '@tabletop/common'
import { PYRAMID_SIZES } from '@tabletop/card-territory'
import {
    type BoardView,
    type DrawnEffect,
    type Exchange,
    fx,
    plasticColor,
    PYRAMID_HEIGHT,
    TEMPO
} from '@tabletop/card-territory-ui'
import { DAWN } from '$lib/model/badgeInks.js'
import { above, between, type Body, edgeColor, sectionOf, tallOf } from './body.js'
import { blockInks, blocksOf, DUST_INKS, dustOf } from './rubble.js'

// A pyramid converted: the attacker's flag is planted on its tip, and it is theirs a storey at a time
// from the top down. The storeys a smaller one has no use for then crumble from the lowest up, what
// stands on each dropping onto the next; at the end the flag is furled and goes down into it.

const { dot, eased, easeIn, easeOut, kit, loop, polygon, polyline, spring, swell, through } = fx

const LANDS = 0.13 * TEMPO
const TAKES_AT = 0.24 * TEMPO
const TAKES = 0.16 * TEMPO
const CRUMBLES = 0.19 * TEMPO
// How long what stood on a storey hangs once it has gone from under it, and how long it then falls.
const HANGS = 0.05 * TEMPO
const FALLS = CRUMBLES - HANGS - 0.03 * TEMPO
const FLIES_ON = 0.24 * TEMPO
const FURLING = 0.14 * TEMPO
const PUSHED_AFTER = 0.13 * TEMPO
const FURLED = 0.27 * TEMPO

const POLE = 36
const CLOTH = { long: 37, high: 22 }
const STRIPS = 20
// Where the swallowtail's notch reaches along the cloth.
const NOTCH = 0.8
const CROWN = [
    [-10, 7],
    [-12, -6],
    [-5.6, 0],
    [0, -10],
    [5.6, 0],
    [12, -6],
    [10, 7]
] as const

// The cloth hung from `from`, `open` of the way out from the pole, rippling more the further from it:
// its outline, where it turns from the light and to it, and its crown.
function clothAt(from: Point, open: number, t: number) {
    const phase = (t / TEMPO) * 13
    const held = Math.min(1, open)
    const spot = (u: number, v: number): Point => {
        const ripple = u * 6.4 - phase
        return {
            x: from.x + 1 + CLOTH.long * open * (u - 0.05 * u * Math.sin(ripple + 1)),
            y:
                from.y +
                1 +
                CLOTH.high * v * (0.92 + 0.08 * held) +
                3.3 * u ** 0.8 * Math.sin(ripple) * Math.min(1, open + 0.3) +
                (1 - held) * 9 * u
        }
    }
    const steps = Array.from({ length: STRIPS + 1 }, (_, step) => step / STRIPS)
    const outline =
        open > 0.04
            ? polygon([
                  ...steps.map((u) => spot(u, 0)),
                  spot(NOTCH, 0.5),
                  ...steps.toReversed().map((u) => spot(u, 1))
              ])
            : ''
    // How far down from the cloth's edges it reaches past the notch.
    const depth = (u: number) => Math.min(0.5, 0.5 - (u - NOTCH) / (2 * (1 - NOTCH)))
    const strip = (a: number, b: number) =>
        polygon([spot(a, 0), spot(b, 0), spot(b, depth(b)), spot(a, depth(a))]) +
        polygon([spot(a, 1), spot(b, 1), spot(b, 1 - depth(b)), spot(a, 1 - depth(a))])
    let [folds, deepFolds, sheens] = ['', '', '']
    if (open > 0.2)
        for (let step = 0; step < STRIPS; step++) {
            const [a, b] = [step / STRIPS, (step + 1) / STRIPS]
            const slope = Math.cos(((a + b) / 2) * 6.4 - phase)
            if (slope > 0.1) folds += strip(a, b)
            if (slope > 0.7) deepFolds += strip(a, b)
            if (slope < -0.6) sheens += strip(a, b)
        }
    const crown =
        open > 0.3
            ? polygon(
                  CROWN.map(([x, y]) =>
                      spot(0.42 + (x * 0.62) / CLOTH.long, 0.5 + (y * 0.62 + 0.8) / CLOTH.high)
                  )
              )
            : ''
    return { outline, folds, deepFolds, sheens, crown }
}

export function flagged(
    was: Body,
    now: Body,
    view: BoardView
): { effect: DrawnEffect; exchange: Exchange } {
    const extra = tallOf(was) - tallOf(now)
    const footOf = (size: Body['size']) => tallOf(was) - PYRAMID_HEIGHT[size]
    // The foot of each storey taken, from the top one down, and the top of each one crumbled, from the
    // lowest up.
    const taken = PYRAMID_SIZES.filter((size) => size <= now.size).map(footOf)
    const crumbled = PYRAMID_SIZES.filter((size) => size >= now.size && size < was.size)
        .map(footOf)
        .toReversed()
    const goesAt = (index: number) =>
        TAKES_AT + TAKES * taken.length + 0.03 * TEMPO + index * CRUMBLES
    const RESTS = goesAt(crumbled.length)
    const FURLS = RESTS + FLIES_ON
    const LENGTH = FURLS + FURLED

    // How far down the old pyramid is theirs, how much of its foot is gone, how far it has dropped and
    // how it jars as it lands.
    const lineAt = (t: number) => {
        let line = tallOf(was) + 1
        taken.forEach((foot, index) => {
            const from = index === 0 ? tallOf(was) + 1 : (taken[index - 1] ?? 0)
            line += (foot - from) * easeOut(through(t, TAKES_AT + index * TAKES, TAKES * 0.5))
        })
        return line
    }
    const goneAt = (t: number) => crumbled.filter((_, index) => t >= goesAt(index)).at(-1) ?? 0
    const droppedAt = (t: number) =>
        crumbled.reduce((down, top, index) => {
            const high = top - (crumbled[index - 1] ?? 0)
            return down + high * easeIn(through(t, goesAt(index) + HANGS, FALLS))
        }, 0)
    const jarAt = (t: number) => {
        const landed = (index: number) => t - goesAt(index) - HANGS - FALLS
        const last = crumbled.findLastIndex((_, index) => landed(index) >= 0)
        if (last < 0) return 0
        return 2.1 * Math.sin(landed(last) * 75) * Math.exp(-landed(last) * 20)
    }
    const alongAt = (t: number) =>
        eased(extra > 0 ? droppedAt(t) / extra : through(t, 0, LENGTH * 0.6))

    const lift = view.rise * was.scale
    const exchange: Exchange = {
        pieceId: now.pieceId,
        length: LENGTH,
        pose(t) {
            const [line, gone, dropped] = [lineAt(t), goneAt(t), droppedAt(t)]
            const across = jarAt(t)
            return {
                along: alongAt(t),
                gone: {
                    across,
                    up: -dropped * lift,
                    scale: 1,
                    opacity: line <= gone + 0.01 ? 0 : 1,
                    clip: between(was, view, gone, line),
                    shadow: 0
                },
                placed: {
                    across,
                    up: (extra - dropped) * lift,
                    scale: 1,
                    opacity: 1,
                    clip: above(now, view, line - extra),
                    shadow: (tallOf(was) - gone) / tallOf(now)
                }
            }
        }
    }

    const crumbs = crumbled.map((high, index) => {
        const low = crumbled[index - 1] ?? 0
        return blocksOf(was, view, { low, high, push: 0, seed: 13 + index, fallen: low })
    })
    const edge = edgeColor(now.color)
    const { inks, at: part } = kit({
        pool: { fill: fx.halo('249, 203, 12', 0.6), under: true },
        ring: { stroke: DAWN.light, width: 3.2, under: true },
        storeyLit: { fill: '#fff6d8' },
        lineGlow: { stroke: 'rgba(249, 203, 12, 0.7)', width: 5 },
        line: { stroke: '#fff6d8', width: 2 },
        poleEdge: { stroke: '#4a2405', width: 4 },
        pole: { stroke: '#ffe08a', width: 1.8 },
        cloth: { fill: plasticColor(now.color, 'body'), stroke: edge, width: 1.3 },
        fold: { fill: plasticColor(now.color, 'deep') },
        deepFold: { fill: plasticColor(now.color, 'deep') },
        sheen: { fill: plasticColor(now.color, 'lit') },
        crown: { fill: DAWN.light, stroke: edge, width: 0.9 },
        knob: { fill: DAWN.light, stroke: '#4a2405', width: 1.1 },
        ...blockInks(was.color),
        ...DUST_INKS,
        spark: { fill: '#fff6c8', stroke: DAWN.ring, width: 0.9 }
    })
    const effect: DrawnEffect = {
        kind: 'drawn',
        length: LENGTH,
        inks,
        draw(t, pen) {
            const along = alongAt(t)
            const at = {
                x: was.at.x + (now.at.x - was.at.x) * along,
                y: was.at.y + (now.at.y - was.at.y) * along
            }
            const dropped = droppedAt(t)
            const tip = { x: at.x + jarAt(t), y: at.y - (tallOf(was) - dropped) * lift + 3 }

            // The pole comes down onto the tip and quivers.
            const landed = through(t, 0, LANDS)
            const since = Math.max(0, t - LANDS)
            const quiver = landed >= 1 ? 0.09 * Math.sin(since * 52) * Math.exp(-since * 13) : 0
            const pole = POLE * (1 - easeIn(through(t, FURLS + PUSHED_AFTER, PUSHED_AFTER)))
            const foot = { x: tip.x, y: tip.y - 34 * (1 - easeIn(landed)) }
            const top = {
                x: foot.x + Math.sin(quiver) * pole,
                y: foot.y - Math.cos(quiver) * pole
            }
            const shown = Math.min(1, landed * 3)
            const staff = pole > 1.5 ? polyline([foot, top]) : ''
            pen(part('poleEdge'), staff, shown)
            pen(part('pole'), staff, shown)
            pen(part('knob'), staff && dot(top.x, top.y - 1, 2.6), shown)
            const planted = through(t, LANDS, 0.16 * TEMPO)
            pen(
                part('spark'),
                planted > 0 && planted < 1
                    ? fx.starPath(
                          { x: tip.x, y: tip.y - 2 },
                          13 * swell(0.3 + 0.7 * planted),
                          4 * (1 - planted),
                          8,
                          0.2
                      )
                    : ''
            )

            const opened = Math.min(1, spring(through(t, LANDS * 0.7, 0.2 * TEMPO)) * 1.02)
            const open = opened * (1 - eased(through(t, FURLS, FURLING)))
            const cloth = clothAt({ x: top.x, y: top.y + 1 }, open, t)
            const flies = pole > CLOTH.high / 2 ? 1 : 0
            pen(part('cloth'), cloth.outline, flies)
            pen(part('fold'), cloth.folds, 0.34 * flies)
            pen(part('deepFold'), cloth.deepFolds, 0.4 * flies)
            pen(part('sheen'), cloth.sheens, 0.38 * flies)
            pen(part('crown'), cloth.crown, flies * Math.min(1, open * 2 - 0.6))

            // Each storey is alight as it is taken, a line round its foot.
            const round = (z: number, out: number): Point[] => {
                const corners = sectionOf(was, view, z, out).map(({ x, y }) => ({
                    x: at.x + x * was.scale,
                    y: at.y + (y + dropped * view.rise) * was.scale
                }))
                if (view.flat) return [...corners, ...corners.slice(0, 1)]
                const left = corners.reduce((a, b) => (b.x < a.x ? b : a))
                const right = corners.reduce((a, b) => (b.x > a.x ? b : a))
                const front = corners.reduce((a, b) => (b.y > a.y ? b : a))
                return [left, front, right]
            }
            let [lines, lineShown, storeys, alight] = ['', 0, '', 0]
            taken.forEach((bottom, index) => {
                const u = through(t, TAKES_AT + index * TAKES, TAKES * 1.15)
                if (u <= 0 || u >= 1) return
                const from = index === 0 ? tallOf(was) : (taken[index - 1] ?? 0)
                const reached = Math.max(bottom, Math.min(from, lineAt(t)))
                storeys += polygon([...round(reached, 0), ...round(from, 0).toReversed()])
                alight = Math.max(alight, 0.34 * (1 - u) ** 1.4)
                lines += polyline(round(reached, 1))
                lineShown = 1 - easeIn(u)
            })
            pen(part('storeyLit'), storeys, alight)
            pen(part('lineGlow'), lines, lineShown)
            pen(part('line'), lines, lineShown)

            const blocks = { lit: '', shade: '', under: '' }
            const dust = { dark: '', lit: '' }
            crumbs.forEach((crumb, index) => {
                const bits = crumb(t - goesAt(index), 0.5 * TEMPO)
                blocks.lit += bits.lit
                blocks.shade += bits.shade
                blocks.under += bits.under
                const lasts = (index === crumbs.length - 1 ? 0.5 : 0.36) * TEMPO
                const bank = dustOf(at, view, through(t, goesAt(index), lasts), {
                    reach: was.reach * (1 - 0.1 * index),
                    count: 8,
                    seed: 21 + index * 5,
                    size: 0.58,
                    low: true
                })
                dust.dark += bank.dark
                dust.lit += bank.lit
            })
            pen(part('blockUnder'), blocks.under)
            pen(part('blockShade'), blocks.shade)
            pen(part('blockLit'), blocks.lit)
            pen(part('dust'), dust.dark)
            pen(part('dustLit'), dust.lit)

            const spread = through(t, RESTS - 0.02 * TEMPO, 0.42 * TEMPO)
            pen(
                part('pool'),
                loop(at, { kind: 'round', reach: was.reach * 1.6 }, view, 0),
                swell(through(t, LANDS, LENGTH - LANDS)) * 0.7
            )
            pen(
                part('ring'),
                spread > 0 && spread < 1
                    ? loop(
                          at,
                          { kind: 'round', reach: now.reach * (1 + 0.95 * easeOut(spread)) },
                          view,
                          0
                      )
                    : '',
                1 - spread
            )
        }
    }
    return { effect, exchange }
}
