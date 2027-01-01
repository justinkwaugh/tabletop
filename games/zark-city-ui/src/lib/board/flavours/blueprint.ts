import type { Point } from '@tabletop/common'
import {
    type Appearance,
    type BoardView,
    type DrawnEffect,
    fx,
    plasticColor,
    project,
    PYRAMID_BASE,
    TEMPO
} from '@tabletop/card-territory-ui'
import { DAWN } from '$lib/model/badgeInks.js'
import { type Body, edgeColor, tallOf } from './body.js'

// A pyramid spawned: a blueprint unrolls across the card and the pyramid is drawn on it laid out flat,
// its square and its four sides, which lift off the sheet in its colour and close at the tip; then the
// sheet rolls itself away.

const { dot, eased, easeOut, kit, loop, polygon, polyline, sparkle, swell, through } = fx

const UNROLLS = 0.2 * TEMPO
const DRAWS_AT = 0.14 * TEMPO
const DRAWS = 0.3 * TEMPO
const FOLDS_AT = 0.47 * TEMPO
const FOLDS = 0.38 * TEMPO
const DONE = FOLDS_AT + FOLDS
const ROLLS_AT = DONE + 0.05 * TEMPO
const ROLLS = 0.24 * TEMPO
const LENGTH = ROLLS_AT + ROLLS + 0.04 * TEMPO

// How large the pyramid is drawn on the sheet, to its own size, and the sheet round the drawing.
const DRAWN_AT = 0.46
const MARGIN = 1.16
const SQUARES = 5

const SHEET_INKS = {
    sheetShade: { fill: 'rgba(8, 12, 40, 0.3)', under: true },
    sheet: { fill: '#2453b0', under: true },
    grid: { stroke: 'rgba(190, 220, 255, 0.28)', width: 0.6, under: true },
    frame: { stroke: 'rgba(225, 240, 255, 0.75)', width: 0.9, under: true },
    rollEdge: { stroke: '#0f2360', width: 7.6, under: true },
    roll: { stroke: '#3f74d6', width: 5.6, under: true },
    rollLit: { stroke: '#b9d4ff', width: 1.5, under: true }
} as const

type SheetPart = { d: string; width?: number }
type OnSheet = (x: number, y: number) => Point

// The sheet, reaching `reach` each way, `out` of the way unrolled from one side to the other.
function sheetAt(
    at: OnSheet,
    reach: number,
    out: number
): Record<keyof typeof SHEET_INKS, SheetPart> {
    const edge = -reach + 2 * reach * out
    const laid = out > 0.01
    const paper = [at(-reach, -reach), at(edge, -reach), at(edge, reach), at(-reach, reach)]
    const lines = Array.from({ length: 2 * SQUARES - 1 }, (_, index) => {
        const off = ((index + 1 - SQUARES) / SQUARES) * reach
        const down = off < edge ? polyline([at(off, -reach), at(off, reach)]) : ''
        return down + polyline([at(-reach, off), at(edge, off)])
    })
    const inset = reach * 0.92
    const shown = Math.min(edge, inset)
    const frame =
        polyline([at(shown, -inset), at(-inset, -inset), at(-inset, inset), at(shown, inset)]) +
        (edge > inset ? polyline([at(inset, -inset), at(inset, inset)]) : '')
    // What is still rolled up, thinner the less of it there is.
    const thick = laid && out < 0.995 ? 1 - 0.55 * out : 0
    const roll = (up: number, width: number): SheetPart => ({
        d: thick
            ? polyline(
                  [at(edge, -reach - 1), at(edge, reach + 1)].map(({ x, y }) => ({ x, y: y - up }))
              )
            : '',
        width: width * thick
    })
    return {
        sheetShade: {
            d: laid ? polygon(paper.map(({ x, y }) => ({ x: x + 1.6, y: y + 2.2 }))) : ''
        },
        sheet: { d: laid ? polygon(paper) : '' },
        grid: { d: laid ? lines.join('') : '' },
        frame: { d: laid && edge > -inset ? frame : '' },
        rollEdge: roll(2, SHEET_INKS.rollEdge.width),
        roll: roll(2, SHEET_INKS.roll.width),
        rollLit: roll(3.2, SHEET_INKS.rollLit.width)
    }
}

const settling = (t: number) => {
    const since = t - DONE
    return since < 0 ? 0 : 0.12 * Math.sin(since * 34) * Math.exp(-since * 14)
}

export function folded(body: Body, view: BoardView): { effect: DrawnEffect; appears: Appearance } {
    const half = PYRAMID_BASE[body.size] / 2
    const high = tallOf(body)
    const slant = Math.hypot(high, half)
    // How far round each side turns from lying flat to leaning in to the tip.
    const closed = Math.PI - Math.atan2(high, half)
    const reach = (half + slant) * DRAWN_AT * MARGIN
    const [cos, sin] = [Math.cos(body.yaw), Math.sin(body.yaw)]
    // A point of the pyramid's own space on the screen, turned as it stands.
    const at = (x: number, y: number, z = 0): Point => {
        const spot = project(view, [x * cos - y * sin, x * sin + y * cos, z])
        return { x: body.at.x + spot.x * body.scale, y: body.at.y + spot.y * body.scale }
    }
    const [deep, edge] = [plasticColor(body.color, 'deep'), edgeColor(body.color)]
    const { inks, at: part } = kit({
        ...SHEET_INKS,
        away: { fill: deep, stroke: edge, width: 0.8 },
        shaded: { fill: deep, stroke: edge, width: 0.8 },
        lit: { fill: plasticColor(body.color, 'body'), stroke: edge, width: 0.8 },
        glow: { stroke: 'rgba(120, 200, 255, 0.4)', width: 4.4 },
        lines: { stroke: '#f2f9ff', width: 1.6 },
        nib: { fill: '#ffffff', stroke: '#8fd0ff', width: 0.8 },
        ring: { stroke: DAWN.light, width: 3, under: true },
        glint: { fill: '#fff6c8', stroke: DAWN.ring, width: 0.7 }
    })
    const effect: DrawnEffect = {
        kind: 'drawn',
        length: LENGTH,
        inks,
        draw(t, pen) {
            const out = easeOut(through(t, 0, UNROLLS)) * (1 - eased(through(t, ROLLS_AT, ROLLS)))
            const sheet = sheetAt(at, reach, out)
            for (const name of [
                'sheetShade',
                'sheet',
                'grid',
                'frame',
                'rollEdge',
                'roll',
                'rollLit'
            ] as const)
                pen(part(name), sheet[name].d, 1, sheet[name].width)

            const drawing = through(t, DRAWS_AT, DRAWS)
            let [lines, nibs] = ['', '']
            const stroke = (a: Point, b: Point, from: number, to: number, nib: number) => {
                const drawn = eased(through(drawing, from, to - from))
                if (drawn <= 0) return
                const tip = { x: a.x + (b.x - a.x) * drawn, y: a.y + (b.y - a.y) * drawn }
                lines += polyline([a, tip])
                if (drawn < 1) nibs += sparkle(tip.x, tip.y, nib) + dot(tip.x, tip.y, nib * 0.27)
            }

            const folding = through(t, FOLDS_AT, FOLDS)
            const fold = eased(folding)
            const size = DRAWN_AT + (1 - DRAWN_AT) * fold
            const [foot, long, turn] = [half * size, slant * size, closed * fold]
            const faces = { away: '', shaded: '', lit: '' }
            for (let side = 0; side < 4; side++) {
                const angle = (side * Math.PI) / 2
                const outward = { x: Math.cos(angle), y: Math.sin(angle) }
                const spot = (far: number, across: number, z: number) =>
                    at(
                        outward.x * far - outward.y * across,
                        outward.y * far + outward.x * across,
                        z
                    )
                const [left, right] = [spot(foot, -foot, 0), spot(foot, foot, 0)]
                const tip = spot(foot + long * Math.cos(turn), 0, long * Math.sin(turn))
                stroke(left, right, 0.02 + side * 0.1, 0.14 + side * 0.1, 4.5)
                stroke(left, tip, 0.42 + side * 0.05, 0.78 + side * 0.05, 6)
                stroke(right, tip, 0.42 + side * 0.05, 0.78 + side * 0.05, 6)
                if (folding === 0) continue
                const faced = body.yaw + angle
                const away = !view.flat && Math.sin(faced) > 0
                faces[away ? 'away' : Math.cos(faced) < 0 ? 'lit' : 'shaded'] += polygon([
                    left,
                    right,
                    tip
                ])
            }
            const handedOver = 1 - through(t, DONE, 0.05 * TEMPO)
            const solid = Math.min(1, folding * 2.2) * 0.92 * handedOver
            for (const name of ['away', 'shaded', 'lit'] as const)
                pen(part(name), faces[name], solid)
            const inked = (1 - through(folding, 0.55, 0.45)) * handedOver
            pen(part('glow'), lines, inked)
            pen(part('lines'), lines, inked)
            pen(part('nib'), nibs)

            const spread = through(t, DONE, 0.28 * TEMPO)
            const standing = spread > 0 && spread < 1
            const tip = at(0, 0, high)
            pen(
                part('ring'),
                standing
                    ? loop(
                          body.at,
                          { kind: 'round', reach: body.reach * (1 + 0.8 * easeOut(spread)) },
                          view,
                          0
                      )
                    : '',
                1 - spread
            )
            pen(part('glint'), standing ? sparkle(tip.x, tip.y - 1, 11 * swell(spread)) : '')
        }
    }
    return {
        effect,
        appears: {
            pieceId: body.pieceId,
            length: LENGTH,
            pose: (t) => ({ up: 0, scale: 1 + settling(t), opacity: t >= DONE ? 1 : 0, shadow: 1 })
        }
    }
}
