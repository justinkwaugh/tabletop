import type { Point } from '@tabletop/common'
import { type DrawnEffect, FLY_TIME, fx, TEMPO, together } from '@tabletop/card-territory-ui'
import { suitOf } from '@tabletop/zark-city'
import { PIP_PATHS, SUIT_INKS } from '$lib/model/suits.js'
import { drawingAt } from './outlines.js'

// A card built: a block of the city goes up behind it, and its suit is thrown out all round.

const { easeIn, easeOut, kit, polygon, round, spring, swell, through } = fx

const box = (x: number, y: number, w: number, h: number) =>
    `M${round(x)} ${round(y)}h${round(w)}v${round(h)}h${round(-w)}Z`

type Building = { x: number; w: number; h: number; roof: 'flat' | 'spire' | 'gable' | 'step' }
// A skyline a card wide: where each building stands, across from the middle in shares of the
// card's width, those of the back row first.
const BACK: readonly Building[] = [
    { x: -0.4, w: 0.15, h: 37.72, roof: 'step' },
    { x: -0.19, w: 0.14, h: 47, roof: 'spire' },
    { x: 0.07, w: 0.17, h: 45, roof: 'flat' },
    { x: 0.32, w: 0.14, h: 53, roof: 'step' }
]
const FRONT: readonly Building[] = [
    { x: -0.3, w: 0.16, h: 27.88, roof: 'gable' },
    { x: -0.07, w: 0.17, h: 39.36, roof: 'step' },
    { x: 0.17, w: 0.14, h: 32.8, roof: 'spire' },
    { x: 0.41, w: 0.14, h: 24.6, roof: 'flat' }
]

// One building on `foot`, `up` of the way out of the ground, and its lit windows.
function building({ x, w, h, roof }: Building, foot: Point, wide: number, up: number) {
    const width = w * wide
    const high = h * up
    const left = foot.x + x * wide - width / 2
    const top = foot.y - high
    let wall = box(left, top, width, high)
    const share = Math.min(1, up)
    if (roof === 'gable')
        wall += polygon([
            { x: left, y: top + 0.5 },
            { x: left + width / 2, y: top - 9 * share },
            { x: left + width, y: top + 0.5 }
        ])
    if (roof === 'step') wall += box(left + width * 0.2, top - 6 * share, width * 0.6, 6.5 * share)
    if (roof === 'spire') {
        wall += box(left + width * 0.25, top - 5 * share, width * 0.5, 5.5 * share)
        wall += box(left + width / 2 - 1, top - 17 * share, 2, 14 * share)
    }
    let windows = ''
    for (let row = 0; 6 + row * 9 + 5 < high; row++)
        for (let column = 0; column < 2; column++)
            if (((row * 2 + column + Math.round(x * 50)) * 7) % 5 !== 0)
                windows += box(
                    left + width * (0.2 + column * 0.36),
                    top + 6 + row * 9,
                    width * 0.22,
                    5
                )
    return { wall, windows }
}

// A card laid: its middle, how large it lies, and which it is.
type Laid = { at: Point; side: number; cardId: number }

// A block of the city goes up behind the card, in its suit's colour, and down again.
function skyline({ at, side, cardId }: Laid): DrawnEffect {
    const ink = SUIT_INKS.light[suitOf(cardId)]
    const { inks, at: part } = kit({
        back: { fill: ink.deep, beneath: true },
        backLit: { fill: ink.tint, beneath: true },
        front: { fill: ink.main, stroke: ink.deep, width: 0.82, beneath: true },
        frontLit: { fill: '#fffdf0', beneath: true }
    })
    const UP = 0.34 * TEMPO
    const HOLD = 0.62 * TEMPO
    const DOWN = 0.24 * TEMPO
    return {
        kind: 'drawn',
        length: FLY_TIME + HOLD + DOWN + 0.2 * TEMPO,
        inks,
        draw(t, pen, view) {
            const after = t - FLY_TIME
            const foot = { x: at.x, y: at.y - (side / 2) * view.tilt }
            const rise = (order: number) => {
                const up = spring(through(after, order * 0.028 * TEMPO, UP))
                return up * (1 - easeIn(through(after, HOLD + order * 0.018 * TEMPO, DOWN)))
            }
            const row = (buildings: readonly Building[], first: number) => {
                let wall = ''
                let windows = ''
                buildings.forEach((each, index) => {
                    const up = rise((index * 3 + first) % 8)
                    if (up <= 0.02) return
                    const drawn = building(each, foot, side, up)
                    wall += drawn.wall
                    windows += drawn.windows
                })
                return { wall, windows }
            }
            const [back, front] = [row(BACK, 1), row(FRONT, 0)]
            pen(part('back'), back.wall)
            pen(part('backLit'), back.windows)
            pen(part('front'), front.wall)
            pen(part('frontLit'), front.windows)
        }
    }
}

// The card's own suit thrown out from under it as it comes down.
function scattered({ at, side, cardId }: Laid): DrawnEffect {
    const suit = suitOf(cardId)
    const ink = SUIT_INKS.light[suit]
    const { inks, at: part } = kit({
        ring: { stroke: ink.main, width: 4.1, beneath: true },
        pale: { fill: ink.tint, beneath: true },
        pips: { fill: ink.main, beneath: true }
    })
    const LENGTH = 0.8 * TEMPO
    const COUNT = 14
    return {
        kind: 'drawn',
        length: FLY_TIME + LENGTH + 0.1 * TEMPO,
        inks,
        draw(t, pen, view) {
            const after = t - FLY_TIME
            const outline = { kind: 'card', width: side, height: side, turn: 0 } as const
            const landed = through(after, 0, 0.45 * TEMPO)
            pen(
                part('ring'),
                landed > 0 && landed < 1 ? fx.loop(at, outline, view, 26 * easeOut(landed)) : '',
                1 - landed
            )
            let [pips, pale] = ['', '']
            fx.rim(at, outline, view, 3, COUNT).forEach((from, index) => {
                const u = through(after, (index % 3) * 0.03 * TEMPO, LENGTH)
                if (u <= 0 || u >= 1) return
                const away = { x: from.x - at.x, y: from.y - at.y }
                const far = Math.hypot(away.x, away.y) || 1
                const out = (34 + 14 * (index % 3)) * easeOut(Math.min(1, u * 1.35))
                const place = {
                    x: from.x + (away.x / far) * out,
                    y: from.y + (away.y / far) * out * view.tilt - 15 * swell(u)
                }
                const size =
                    (22 + 5 * (index % 3)) *
                    Math.min(1, u * 6) *
                    (1 - easeIn(through(u, 0.55, 0.45)))
                const drawn = drawingAt(
                    PIP_PATHS[suit],
                    place,
                    size,
                    (index % 2 ? 1 : -1) * 0.5 * (1 - u)
                )
                if (index % 3 === 1) pale += drawn
                else pips += drawn
            })
            pen(part('pips'), pips)
            pen(part('pale'), pale)
        }
    }
}

export function built(laid: Laid): DrawnEffect {
    return together([scattered(laid), skyline(laid)])
}
