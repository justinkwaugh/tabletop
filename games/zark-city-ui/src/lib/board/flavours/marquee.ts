import {
    type BoardView,
    type DrawnEffect,
    fx,
    type Ink,
    type StillInk,
    stillOf,
    TEMPO,
    together,
    VICTORY_FADE
} from '@tabletop/card-territory-ui'
import { DAWN, NIGHT } from '$lib/model/badgeInks.js'
import { signOver } from './marqueeSign.js'
import { bulbsAt, FRAME_OPENS, RESTS, shuttingAt } from './marqueeTimes.js'
import { evenly, rounded } from './outlines.js'
import { around, type Won } from './won.js'

// The end of a game: a theatre's marquee goes up round the power block that won it, and its sign shows
// what makes it one, three of a kind or a run in order. The sign shuts and the frame is left, lit.

const { dot, eased, kit, loop, spring, through } = fx

export function marquee(won: Won): DrawnEffect {
    return {
        ...together([night(won), frame(won), signOver(won)]),
        // The frame the board goes on showing takes over as this one ends.
        length: RESTS + VICTORY_FADE
    }
}

// The marquee's frame left lit round the three cards.
export function marqueeAtRest(won: Won, view: BoardView): StillInk[] {
    return stillOf(frame(won), RESTS - 0.0001, view)
}

// The other cards on the board go dark.
function night({ rest, side }: Won): DrawnEffect {
    const outline = { kind: 'card', width: side, height: side, turn: 0 } as const
    return {
        kind: 'drawn',
        length: RESTS,
        inks: [{ fill: '#0c1230', under: true }],
        draw(t, pen, view) {
            const dark = 0.74 * through(t, 0, 0.4 * TEMPO) * (1 - shuttingAt(t))
            pen(0, rest.map((at) => loop(at, outline, view, 1)).join(''), dark)
        }
    }
}

// The bulbs' light on the cards: strokes one in another, each too faint to see its edge, so that it
// fades outward.
const SPILL_WIDTHS = [80, 75, 70, 65, 60, 55, 50, 45, 40]
const RIMS = [
    { stroke: NIGHT.edge, width: 31 },
    { stroke: DAWN.ring, width: 28 },
    { stroke: DAWN.light, width: 22.5 },
    { stroke: NIGHT.deep, width: 19.5 }
]
const STROKES: readonly (Ink & { width: number })[] = [
    ...SPILL_WIDTHS.map((width) => ({ stroke: 'rgba(255, 205, 90, 0.052)', width, under: true })),
    ...RIMS.map((rim) => ({ ...rim, under: true }))
]
const BULBS = kit({
    glow: { fill: 'rgba(255, 196, 60, 0.28)', under: true },
    out: { fill: '#7a5230', stroke: NIGHT.edge, width: 1, under: true },
    warm: { fill: '#ffcf4a', under: true },
    hot: { fill: '#fffdf0', under: true },
    bossRim: { fill: DAWN.ring, stroke: NIGHT.edge, width: 1.6, under: true },
    bossSky: { fill: NIGHT.deep, under: true },
    boss: { fill: DAWN.light, under: true }
})
const BULB_GAP = 19
// How far out the frame stands while the sign is up, clear of its own three cards.
const STANDS_OUT = 5
// How large it is left once the sign has shut, clear of what the cards round it show.
const RESTING = 0.48

// A rimmed frame round the three cards, a roundel of the hand tray's on each corner. Its bulbs come on
// from one corner round both ways, and it is left smaller.
function frame(won: Won): DrawnEffect {
    const bulb = (part: Parameters<typeof BULBS.at>[0]) => STROKES.length + BULBS.at(part)
    return {
        kind: 'drawn',
        length: RESTS,
        inks: [...STROKES, ...BULBS.inks],
        draw(t, pen, view) {
            const resting = eased(shuttingAt(t))
            const opens = through(t, 0, 0.3 * TEMPO)
            const shown = opens > 0 && t < RESTS
            const whole = around(won, view, STANDS_OUT)
            const way = around(won, view, STANDS_OUT * (1 - resting))
            const line = shown ? rounded(way, 9) : ''
            const thin = 1 - (1 - RESTING) * resting
            const thick = shown ? spring(opens) * thin : 0
            const { all, lit } = bulbsAt(t)
            STROKES.forEach(({ width }, index) => {
                const spills = index < SPILL_WIDTHS.length
                const drawn = spills ? all : thick > 0.02
                pen(index, drawn ? line : '', 1, width * (spills ? thin : thick))
            })

            const bulbs = evenly(way, BULB_GAP, whole)
            const reached = bulbs.length * 0.5 * through(t, 0.12 * TEMPO, FRAME_OPENS)
            const dots = (r: number, which: (index: number) => boolean, up = 0) =>
                shown && opens >= 1
                    ? bulbs
                          .map(({ x, y, corner }, index) =>
                              !corner && which(index) ? dot(x - up, y - up, r) : ''
                          )
                          .join('')
                    : ''
            const shining = (index: number) =>
                Math.min(index, bulbs.length - index) <= reached && lit(index)
            pen(bulb('glow'), dots(9 * thin, shining))
            pen(
                bulb('out'),
                dots(4.6, (index) => !shining(index))
            )
            pen(bulb('warm'), dots(5.2 * thin, shining))
            pen(bulb('hot'), dots(2.9 * thin, shining, 0.7 * thin))
            const boss = (r: number) => way.map(({ x, y }) => dot(x, y, r * thick)).join('')
            pen(bulb('bossRim'), boss(14))
            pen(bulb('bossSky'), boss(10))
            pen(bulb('boss'), boss(6))
        }
    }
}
