import type { Point } from '@tabletop/common'
import { type DrawnEffect, fx, plasticColor, TEMPO, together } from '@tabletop/card-territory-ui'
import { rankOf, suitOf } from '@tabletop/zark-city'
import { DAWN, NIGHT } from '$lib/model/badgeInks.js'
import { INDEX_FIGURES } from '$lib/model/indexFigures.js'
import { PIP_PATHS, rankLabel, SUIT_INKS } from '$lib/model/suits.js'
import {
    bulbsAt,
    GATHER_LAG,
    GATHERED,
    GATHERS,
    NUMBER_POPS,
    NUMBER_STEP,
    NUMBERS_START,
    RESTS,
    shuttingAt,
    SIGN_OPENS
} from './marqueeTimes.js'
import { drawingAt, rounded } from './outlines.js'
import type { Won } from './won.js'

// The marquee's sign, in the middle of the three cards, where the table's edges never cut it off: a
// board in the winner's colour, the badge's sun rising over it, and the cards' numbers on it.

const { dot, eased, easeIn, easeOut, kit, polygon, round, spring, swell, through } = fx

// The board's middle, half its width and height, and the step in at each of its shoulders.
const HALF = { x: 98, y: 37 }
const SHOULDER = { x: 16, y: 13 }

export function signOver(won: Won): DrawnEffect {
    const middleOf = (ways: readonly number[]) => (Math.min(...ways) + Math.max(...ways)) / 2
    const middle = {
        x: middleOf(won.cards.map(({ at }) => at.x)),
        y: middleOf(won.cards.map(({ at }) => at.y)) + 8
    }
    return together([sunrise(middle), board(middle, won), numbers(middle, won)])
}

// How far the sign is open: across first, then down, and shut both at once.
function openAt(t: number): { across: number; down: number; shut: number } {
    const shut = 1 - easeIn(through(shuttingAt(t), 0, 0.8))
    const down = 0.12 + 0.88 * spring(through(t, SIGN_OPENS + 0.14 * TEMPO, 0.32 * TEMPO))
    return {
        across: spring(through(t, SIGN_OPENS - 0.05 * TEMPO, 0.3 * TEMPO)) * shut,
        down: down * shut,
        shut
    }
}

const SUNRISE = kit({
    dome: { fill: NIGHT.sky, stroke: NIGHT.edge, width: 7 },
    beams: { fill: DAWN.light },
    beamsBetween: { fill: DAWN.ring },
    domeEdge: { stroke: NIGHT.edge, width: 6.4 },
    domeRim: { stroke: DAWN.light, width: 3.4 },
    sunRing: { fill: DAWN.ring, stroke: NIGHT.edge, width: 1.6 },
    sunSky: { fill: NIGHT.sky },
    sun: { fill: DAWN.light },
    sunHeart: { fill: DAWN.glow }
})
const SUN = 28
// How far past the sun the dome of sky behind it reaches, as a share of the sun.
const SKY = 1.1
const BEAMS = 9

// The badge's sun, its night sky opening behind it and its beams running out to the sky's gold rim.
function sunrise(middle: Point): DrawnEffect {
    return {
        kind: 'drawn',
        length: RESTS,
        inks: SUNRISE.inks,
        draw(t, pen) {
            const { down, shut } = openAt(t)
            const risen = spring(through(t, GATHERED - 0.1 * TEMPO, 0.4 * TEMPO)) * shut
            const sun = SUN * risen
            const horizon = middle.y - (HALF.y + SHOULDER.y) * down - 3
            const arc = (r: number) =>
                `M${round(middle.x - r)} ${round(horizon)}A${round(r)} ${round(r)} 0 0 1 ${round(middle.x + r)} ${round(horizon)}`
            const half = (r: number) => (risen > 0.05 ? `${arc(r * risen)}Z` : '')
            // How far out a beam is, by how far from the middle it stands: -1 on the left to 1.
            const opened = (from: number) =>
                spring(
                    through(t, GATHERED + (0.12 + 0.12 * Math.abs(from)) * TEMPO, 0.34 * TEMPO)
                ) * shut
            const sky = opened(0)
            const far = sun * (1 + SKY * sky)
            const shown = sun >= 1 && sky > 0.03
            pen(SUNRISE.at('dome'), shown ? `${arc(far)}Z` : '')
            pen(SUNRISE.at('domeEdge'), shown ? arc(far) : '')
            pen(SUNRISE.at('domeRim'), shown ? arc(far) : '')

            const spot = (angle: number, reach: number) => ({
                x: middle.x + Math.cos(angle) * reach,
                y: Math.min(horizon, horizon + Math.sin(angle) * reach)
            })
            const beams = { beams: '', beamsBetween: '' }
            for (let beam = 0; shown && beam < BEAMS; beam++) {
                const from = (2 * beam) / (BEAMS - 1) - 1
                const out = opened(from)
                if (out <= 0.03) continue
                const angle = -Math.PI / 2 + from * (Math.PI / 2) * 0.89
                const reach = Math.min(far, sun * (1 + SKY * out))
                const long = beam % 2 === 0
                const end = long ? reach : sun + (reach - sun) * 0.62
                const wide = long ? 0.1 : 0.055
                beams[long ? 'beams' : 'beamsBetween'] += polygon([
                    spot(angle - wide * 0.45, sun * 0.85),
                    spot(angle - wide, end),
                    spot(angle, end * 1.004),
                    spot(angle + wide, end),
                    spot(angle + wide * 0.45, sun * 0.85)
                ])
            }
            pen(SUNRISE.at('beams'), beams.beams)
            pen(SUNRISE.at('beamsBetween'), beams.beamsBetween)
            pen(SUNRISE.at('sunRing'), half(SUN))
            pen(SUNRISE.at('sunSky'), half(21.5))
            pen(SUNRISE.at('sun'), half(17))
            pen(SUNRISE.at('sunHeart'), half(10.5))
        }
    }
}

// The board, stepped in at its shoulders, with bulbs along its top and down its sides.
function board(middle: Point, { color }: Won): DrawnEffect {
    const { inks, at: part } = kit({
        edge: { fill: NIGHT.edge, stroke: NIGHT.edge, width: 11 },
        rim: { fill: DAWN.ring, stroke: DAWN.ring, width: 8 },
        rimLight: { fill: DAWN.light, stroke: DAWN.light, width: 3 },
        face: {
            fill: {
                angle: 90,
                stops: [
                    [0, plasticColor(color, 'body')],
                    [1, plasticColor(color, 'deep')]
                ]
            }
        },
        out: { fill: '#7a5230' },
        warm: { fill: '#ffcf4a' },
        hot: { fill: '#fffdf0' }
    })
    return {
        kind: 'drawn',
        length: RESTS,
        inks,
        draw(t, pen) {
            const { across, down } = openAt(t)
            const spot = (x: number, y: number) => ({
                x: middle.x + x * across,
                y: middle.y + y * down
            })
            const shoulder = HALF.x - SHOULDER.x
            const plaque = [
                spot(-shoulder, -HALF.y - SHOULDER.y),
                spot(shoulder, -HALF.y - SHOULDER.y),
                spot(shoulder, -HALF.y),
                spot(HALF.x, -HALF.y),
                spot(HALF.x, HALF.y),
                spot(-HALF.x, HALF.y),
                spot(-HALF.x, -HALF.y),
                spot(-shoulder, -HALF.y)
            ]
            const face = across > 0.05 ? rounded(plaque, 5 * Math.min(across, down)) : ''
            for (const name of ['edge', 'rim', 'rimLight', 'face'] as const) pen(part(name), face)

            const side = (x: number) => [-29, -14.5, 0, 14.5, 29].map((y) => spot(x, y))
            const top = Array.from({ length: 9 }, (_, index) =>
                spot((index - 4) * 18, -HALF.y - 4.5)
            )
            const bulbs = across > 0.05 && down > 0.5 ? [...top, ...side(89), ...side(-89)] : []
            const { lit } = bulbsAt(t)
            const row = (r: number, which: (index: number) => boolean) =>
                bulbs.map(({ x, y }, index) => (which(index) ? dot(x, y, r) : '')).join('')
            pen(
                part('out'),
                row(3.2, (index) => !lit(index))
            )
            pen(part('warm'), row(3.9, lit))
            pen(part('hot'), row(2.1, lit))
        }
    }
}

const TILE = { fill: '#fffdf7', stroke: NIGHT.deep, width: 1.4 }
const NAMES = ['first', 'second', 'third'] as const

// Each card's number and suit comes up off it on a tile, in order, and flies to its place on the sign.
function numbers(middle: Point, won: Won): DrawnEffect {
    const cards = won.cards.toSorted((a, b) => rankOf(a.cardId) - rankOf(b.cardId))
    const ink = (index: number) => ({
        fill: SUIT_INKS.light[suitOf(cards[index]?.cardId ?? 0)].main
    })
    // Each number over its own tile, so that one crossing another covers it.
    const { inks, at: part } = kit({
        thirdTile: TILE,
        third: ink(2),
        secondTile: TILE,
        second: ink(1),
        firstTile: TILE,
        first: ink(0),
        flash: { stroke: '#fff3b8', width: 4 }
    })
    const tile = (spot: (x: number, y: number) => Point) => [
        spot(-24, -27),
        spot(24, -27),
        spot(24, 27),
        spot(-24, 27)
    ]
    return {
        kind: 'drawn',
        length: RESTS,
        inks,
        draw(t, pen) {
            const { shut } = openAt(t)
            let flashes = ''
            let flash = 0
            NAMES.forEach((name, index) => {
                const card = cards[index]
                if (!card) return
                const { at, cardId } = card
                const up = spring(through(t, NUMBERS_START + index * NUMBER_STEP, NUMBER_POPS))
                const gathers = SIGN_OPENS + index * GATHER_LAG
                const along = eased(through(t, gathers, GATHERS))
                const over = { x: at.x, y: at.y - 40 * up }
                const place = {
                    x: middle.x + (index - 1) * 54 * shut,
                    y: middle.y + 5 * shut
                }
                // Each jumps in turn once all are up on the sign.
                const jump = through(t, GATHERED + (0.12 + index * 0.11) * TEMPO, 0.3 * TEMPO)
                const here = {
                    x: over.x + (place.x - over.x) * along,
                    y: over.y + (place.y - over.y) * along - 34 * swell(along) - 9 * swell(jump)
                }
                // Larger in the air than on the card or the sign, and shutting with the sign.
                const size = up * (1 + 0.28 * swell(along)) * shut
                const lean = 0.16 * swell(along) * Math.sign(place.x - over.x)
                const spot = fx.placer(here, lean, size)
                const shown = size > 0.05
                pen(part(`${name}Tile`), shown ? rounded(tile(spot), 5 * size) : '')
                const figure = INDEX_FIGURES[rankLabel(rankOf(cardId))] ?? ''
                pen(
                    part(name),
                    shown
                        ? drawingAt(figure, spot(0, -22), 27 * size, lean) +
                              drawingAt(PIP_PATHS[suitOf(cardId)], spot(0, 15.5), 16 * size, lean)
                        : ''
                )
                // A ring of light as it comes up, and again as it lands on the sign.
                for (const { from, began } of [
                    {
                        from: { x: at.x, y: at.y - 40 },
                        began: NUMBERS_START + index * NUMBER_STEP + NUMBER_POPS * 0.35
                    },
                    { from: place, began: gathers + GATHERS * 0.92 }
                ]) {
                    const spread = through(t, began, 0.26 * TEMPO)
                    if (spread <= 0 || spread >= 1) continue
                    flashes += rounded(tile(fx.placer(from, 0, 1 + 0.42 * easeOut(spread))), 7)
                    flash = Math.max(flash, 1 - spread)
                }
            })
            pen(part('flash'), flashes, flash)
        }
    }
}
