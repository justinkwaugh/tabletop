import type { Point } from '@tabletop/common'
import {
    type DrawnEffect,
    type Ending,
    fx,
    type PyramidColor,
    TEMPO,
    VICTORY_FADE
} from '@tabletop/card-territory-ui'
import { FIRE, FIRE_INKS, flame } from './tower.js'

const { easeOut, kit, loopOf, polyline, starPath, through } = fx

// The badge's bolt from its arrowhead up to the sky, a hundred or so tall.
const BOLT = [
    [0, 0],
    [25, -40],
    [82, -27],
    [68, -107],
    [105, -68],
    [118, -178]
] as const
const STRIKE = 0.12 * TEMPO
const LINGER = 0.5 * TEMPO

// The badge's lightning striking `at` as `struck` comes: down in a flash, flickering as it goes.
function lightning(at: Point, size: number, struck: number): DrawnEffect {
    const { inks, at: part } = kit({
        glow: { stroke: '#f26a17', width: 17 * size },
        bolt: { stroke: '#fccc0b', width: 9.5 * size },
        core: { stroke: '#fffbe0', width: 3.4 * size },
        flash: { fill: '#ffe48a' }
    })
    const points = BOLT.map(([x, y]) => ({ x: at.x + x * size, y: at.y + y * size })).toReversed()
    const barb = (x: number, y: number) => ({ x: at.x + x * size, y: at.y + y * size })
    const head = polyline([barb(-3, -26), barb(0, 0), barb(27, -7)])
    return {
        kind: 'drawn',
        length: struck + LINGER,
        inks,
        draw(t, pen) {
            const down = through(t, struck - STRIKE, STRIKE)
            const after = through(t, struck, LINGER)
            const flicker = [1, 1, 0.45, 1, 0.6, 0.3, 0][Math.floor(after * 6.99)] ?? 0
            const shown = down > 0 ? points.slice(0, Math.ceil(points.length * down)) : []
            const path = polyline(shown) + (down >= 1 ? head : '')
            pen(part('glow'), path, 0.8 * flicker)
            pen(part('bolt'), path, flicker)
            pen(part('core'), path, flicker)
            const lit = after > 0 && after < 1
            const flash = starPath(at, (14 + 34 * easeOut(after)) * size, 9 * size, 9, 0.3)
            pen(part('flash'), lit ? flash : '', 0.9 * (1 - after))
        }
    }
}

// The badge's burning tower: lightning strikes each territory, and the total, which burns.
export const STRUCK = {
    lights: (at: Point, begins: number) => lightning(at, 0.62, begins + 0.08 * TEMPO),
    behind(at: Point, _color: PyramidColor, r: number, struck: number, gone: number): DrawnEffect {
        const { inks, at: part } = kit({ ember: { stroke: '#ffb84a', width: 10 }, ...FIRE_INKS })
        return {
            kind: 'drawn',
            length: gone + VICTORY_FADE,
            inks,
            draw(t, pen) {
                const up = easeOut(through(t, struck, 0.35 * TEMPO))
                const left = 1 - through(t, gone, VICTORY_FADE)
                // Round the whole coin, all burning upwards, tallest at its crown.
                const flames = Array.from({ length: 13 }, (_, index) => {
                    const angle = Math.PI * (1.12 - (index / 12) * 1.24)
                    const high = Math.max(0, Math.sin(angle))
                    const flicker = 0.86 + 0.14 * Math.sin(t * 27 + index * 2.3)
                    return {
                        foot: {
                            x: at.x + Math.cos(angle) * r * 0.98,
                            y: at.y - Math.sin(angle) * r * 0.72 + 6
                        },
                        size: (34 + 30 * high + 9 * (index % 2)) * up * left * flicker,
                        sway: t * 13 + index * 1.7
                    }
                })
                pen(part('ember'), up > 0 ? loopOf(at, r + 2) : '', 0.6 * up * left)
                for (const { part: name, share, opacity } of FIRE) {
                    const fire = flames.map(({ foot, size, sway }) =>
                        flame(foot, size, share, sway)
                    )
                    pen(part(name), fire.join(''), opacity)
                }
            }
        }
    },
    over: (at: Point, _color: PyramidColor, r: number, struck: number, _gone: number) =>
        lightning({ x: at.x + r * 0.4, y: at.y - r * 0.6 }, 1.3, struck)
} satisfies Ending
