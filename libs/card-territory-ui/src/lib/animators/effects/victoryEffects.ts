import type { Point } from '@tabletop/common'
import { sameSpace, type Space } from '@tabletop/card-territory'
import { spaceKey } from '../../board/placement.js'
import { plasticColor, type PyramidColor } from '../../board/pyramid.js'
import type { PowerScene } from '../powerScene.js'
import { TEMPO } from '../tempo.js'
import { together, type DrawnEffect, type Ink } from './drawnEffect.js'
import { numberPath } from './figures.js'
import {
    dot,
    easeIn,
    easeOut,
    eased,
    kit,
    loop,
    type Outline,
    sparkle,
    spring,
    swell,
    through
} from './shapes.js'
import { GOLD_EDGE } from './tones.js'

// The end of a game won by the territories a colour holds: each of them lit in its colour, one
// after another, while the rest of the board darkens.

// A territory that won it: where it lies, what it is worth, and the top of the tallest pyramid on
// it.
type Prize = { at: Point; outline: Outline; value: number; top: Point }
type Triumph = { color: PyramidColor; prizes: readonly Prize[] }
type Lying = { at: Point; outline: Outline }

// How a title marks the count: on each territory as it lights, if at all, and on the total, `r`
// across from its middle, from when it is struck until it goes; under its coin or over it.
export type Ending = {
    lights?: (at: Point, begins: number) => DrawnEffect
    behind: (at: Point, color: PyramidColor, r: number, struck: number, gone: number) => DrawnEffect
    over?: (at: Point, color: PyramidColor, r: number, struck: number, gone: number) => DrawnEffect
}

// A winner's colour, and the territories it won by, with what each is worth.
export type Winner = {
    color: PyramidColor
    held: readonly { space: Space; value: number }[]
}

// The territories that won, by space, each in its winner's colour, for the board to mark.
export function spacesWon(winners: readonly Winner[]): ReadonlyMap<string, PyramidColor> {
    return new Map(
        winners.flatMap(({ color, held }) =>
            held.map(({ space }) => [spaceKey(space), color] as const)
        )
    )
}

// The winners' territories and what each is worth, of all those on the board (`spaces`), as they lie
// in `scene`; nothing if they hold none.
export function victory<U>(
    scene: PowerScene<U>,
    spaces: readonly Space[],
    winners: readonly Winner[],
    ending: Ending
): DrawnEffect | undefined {
    const lying = (space: Space): Lying[] => {
        const territory = scene.territoryAt(scene.to, space)
        return territory ? [{ at: scene.centreOf(space), outline: scene.card(territory) }] : []
    }
    const topAt = (space: Space, at: Point): Point =>
        [...scene.after.values()]
            .filter(({ pyramid }) => sameSpace(pyramid, space))
            .map(scene.tip)
            .reduce((best, tip) => (tip.y < best.y ? tip : best), at)
    const triumphs = winners
        .map(({ color, held }) => ({
            color,
            prizes: held
                .flatMap(({ space, value }) =>
                    lying(space).map(({ at, outline }) => ({
                        at,
                        outline,
                        value,
                        top: topAt(space, at)
                    }))
                )
                .toSorted((a, b) => a.value - b.value)
        }))
        .filter(({ prizes }) => prizes.length > 0)
    if (triumphs.length === 0) return undefined
    const won = winners.flatMap(({ held }) => held.map(({ space }) => space))
    const rest = spaces.filter((space) => !won.some((each) => sameSpace(each, space)))
    const shown = triumphs.map((triumph) => tally(triumph, ending))
    const length = Math.max(...shown.map((each) => each.length))
    return together([darkened(rest.flatMap(lying), length), ...shown])
}

// A beat for the eye to come back to the board from the panel.
const START = 0.25 * TEMPO
const STEP = 0.3 * TEMPO
const HOLD = 1.8 * TEMPO
const FADE = 0.45 * TEMPO
export const VICTORY_FADE = FADE

// The rest of the board in shadow while the winners' shines.
function darkened(rest: readonly Lying[], length: number): DrawnEffect {
    return {
        kind: 'drawn',
        length,
        inks: [{ fill: '#060b09', under: true }],
        draw(t, pen, view) {
            const shade = Math.min(through(t, 0, 0.4 * TEMPO), through(length - t, 0, FADE))
            pen(0, rest.map(({ at, outline }) => loop(at, outline, view, 1)).join(''), 0.6 * shade)
        }
    }
}

// A card lit in the winner's colour, under what stands on it.
function lightInks(color: PyramidColor) {
    return {
        wash: { fill: plasticColor(color, 'pale'), under: true },
        halo: { stroke: plasticColor(color, 'body'), width: 13, under: true },
        edge: { stroke: plasticColor(color, 'body'), width: 6, under: true },
        shine: { stroke: plasticColor(color, 'pale'), width: 2, under: true }
    } as const satisfies Record<string, Ink>
}

function lightCards(
    prizes: readonly Prize[],
    t: number,
    start: number,
    gone: number,
    pen: (part: 'wash' | 'halo' | 'edge' | 'shine', d: string, opacity: number) => void,
    view: Parameters<DrawnEffect['draw']>[2]
) {
    let rings = ''
    let flash = 0
    let flashed = ''
    prizes.forEach(({ at, outline }, index) => {
        const lit = through(t, start + index * STEP, 0.32 * TEMPO)
        if (lit <= 0) return
        rings += loop(at, outline, view, 2 + 20 * (1 - easeOut(lit)))
        const bright = 1 - through(t, start + (index + 0.5) * STEP, STEP)
        if (bright > 0) [flash, flashed] = [bright, loop(at, outline, view, 0)]
    })
    // It pulses in steps too small to see, not every frame, as the halo reaches over most of the
    // board, which is painted again with it.
    const pulse = Math.round(3 + 3 * Math.sin((t - start) * 5)) / 6
    pen('wash', flashed, 0.75 * flash)
    pen('halo', rings, (0.35 + 0.3 * pulse) * (1 - gone))
    pen('edge', rings, 1 - gone)
    pen('shine', rings, 1 - gone)
}

const TOTAL = 42

// The points that won, counted: a gold piece with each territory's worth rises off it, and they come
// together over the dearest into one with the total, which the title marks in its own way.
export function tally({ color, prizes }: Triumph, ending: Ending): DrawnEffect {
    const { inks, at: part } = kit({
        rim: { fill: plasticColor(color, 'body'), stroke: '#1b120a', width: 1.6 },
        rimLit: { stroke: plasticColor(color, 'pale'), width: 1.2 },
        gold: { fill: '#eab02a', stroke: GOLD_EDGE, width: 1.2 },
        goldLit: { fill: '#ffe48a' },
        figures: { fill: '#2b1606' },
        glints: { fill: '#fffbe8', stroke: '#a87608', width: 0.8 }
    })
    const RISE = 0.42 * TEMPO
    const GATHER = 0.5 * TEMPO
    const risen = START + STEP * (prizes.length - 1) + RISE + 0.3 * TEMPO
    const met = risen + GATHER
    const end = met + HOLD
    const total = prizes.reduce((sum, { value }) => sum + value, 0)
    // They gather over the one worth most.
    const last = prizes.at(-1)
    const middle = last ? { x: last.at.x, y: last.at.y - 14 } : { x: 0, y: 0 }
    const count: DrawnEffect = {
        kind: 'drawn',
        length: end + FADE,
        inks,
        draw(t, pen) {
            const gone = through(t, end, FADE)
            const coin = { rim: '', rimLit: '', gold: '', goldLit: '', figures: '' }
            const strike = (at: Point, r: number, value: number) => {
                coin.rim += dot(at.x, at.y, r)
                coin.rimLit += dot(at.x, at.y, r * 0.92)
                coin.gold += dot(at.x, at.y, r * 0.78)
                coin.goldLit += dot(at.x - r * 0.08, at.y - r * 0.1, r * 0.6)
                const size = r * (value > 9 ? 1.18 : 1.4)
                coin.figures += numberPath(value, at, size)
            }
            const gather = through(t, risen, GATHER)
            let glints = ''
            if (gather < 1) {
                prizes.forEach(({ at, top, value }, index) => {
                    const v = through(t, START + index * STEP + 0.08 * TEMPO, RISE)
                    if (v <= 0) return
                    const over = { x: at.x, y: Math.min(at.y - 34, top.y - 24) }
                    const up = spring(v)
                    const from = { x: at.x, y: at.y + (over.y - at.y) * up }
                    const along = eased(gather)
                    strike(
                        {
                            x: from.x + (middle.x - from.x) * along,
                            y: from.y + (middle.y - from.y) * along - 30 * swell(along)
                        },
                        19 * Math.min(1, up),
                        value
                    )
                    for (let glint = 0; glint < 5; glint++) {
                        const w = through(t, START + index * STEP + glint * 0.04, 0.5 * TEMPO)
                        const angle = glint * 2.4 + index
                        glints += sparkle(
                            over.x + Math.cos(angle) * 30 * easeOut(w),
                            over.y + Math.sin(angle) * 24 * easeOut(w),
                            9 * swell(w)
                        )
                    }
                })
            } else {
                const up = spring(through(t, met, 0.34 * TEMPO))
                strike(middle, (20 + (TOTAL - 20) * up) * (1 - 0.6 * easeIn(gone)), total)
                for (let glint = 0; glint < 12; glint++) {
                    const w = through(t, met + (glint % 4) * 0.05, 0.75 * TEMPO)
                    const angle = (glint / 12) * Math.PI * 2 + 0.2
                    const r = 44 + 46 * easeOut(w)
                    glints += sparkle(
                        middle.x + Math.cos(angle) * r,
                        middle.y + Math.sin(angle) * r * 0.8,
                        (glint % 2 ? 9 : 13) * swell(w)
                    )
                }
            }
            for (const name of ['rim', 'rimLit', 'gold', 'goldLit', 'figures'] as const)
                pen(part(name), coin[name], 1 - gone)
            pen(part('glints'), glints)
        }
    }
    const lit = kit(lightInks(color))
    const lights: DrawnEffect = {
        kind: 'drawn',
        length: end + FADE,
        inks: lit.inks,
        draw(t, pen, view) {
            const gone = through(t, end, FADE)
            lightCards(prizes, t, START, gone, (name, d, o) => pen(lit.at(name), d, o), view)
        }
    }
    return together([
        lights,
        ending.behind(middle, color, TOTAL, met, end),
        count,
        ...prizes.flatMap(({ at }, index) => ending.lights?.(at, START + index * STEP) ?? []),
        ...(ending.over ? [ending.over(middle, color, TOTAL, met, end)] : [])
    ])
}
