import type { Point } from '@tabletop/common'
import { FULL_COIN, settling } from './wildCoin.js'
import { easeIn, easeOut, loopOf, round, sparkle, starPath } from './effects/shapes.js'

// The coins of two cards played together leave their cards, crash into each other where the
// cards overlap, and what comes out of the flash is one coin, spinning to rest: the power the pair
// is discarded for.

// Seconds: the coins rise off their cards, drawing back; rush together; crush against each other;
// and the new coin spins.
const RISE = 0.17
const RUSH = 0.19
const HIT = RISE + RUSH
const CRUSH = 0.09
const BURST = HIT + CRUSH * 0.6
const FLASH = 0.24
const RING = 0.36
const SPARKS = 0.42
const SPIN = 0.52
export const COLLISION = BURST + SPIN
// The new coin's radius, in units of a card 140 wide.
export const JOINED_COIN = 40

// How far the coins draw back before they rush, and how much they grow as they rise and meet.
const DRAW_BACK = 9
const LIFTED = 1.22
const MET = 1.5

// A coin of one of the cards: where it lies on its card, turned as the card leans, and which side
// it comes from.
export type FlyingCoin = { at: Point; turn: number; side: -1 | 1; row: number; r: number }

export type CollisionParts = {
    coins: readonly SVGGElement[]
    flash: SVGPathElement
    ring: SVGPathElement
    sparks: SVGPathElement
    glints: SVGPathElement
    // The coin they become, a drawing of its own laid at `centre`.
    joined: HTMLElement
}

// Draws the collision `t` seconds in, in the units of a card 140 wide. At its end, and past it,
// only the new coin shows, at rest: where it `opens`, grown on to a wild coin's full size, which it
// is then drawn at.
export function drawCollision(
    parts: CollisionParts,
    coins: readonly FlyingCoin[],
    centre: Point,
    opens: boolean,
    t: number
) {
    parts.coins.forEach((node, index) => {
        const coin = coins[index]
        if (coin) drawCoin(node, coin, centre, t)
    })
    const after = t - BURST
    drawFlash(parts, centre, after)
    drawJoined(parts.joined, opens, after)
}

function drawCoin(node: SVGGElement, coin: FlyingCoin, centre: Point, t: number) {
    const crush = (t - HIT) / CRUSH
    if (crush >= 1) {
        node.setAttribute('opacity', '0')
        return
    }
    const back = { x: coin.at.x + coin.side * DRAW_BACK, y: coin.at.y - DRAW_BACK * 0.6 }
    // Rim to rim as they meet.
    const met = { x: centre.x + coin.side * coin.r * MET * 0.96, y: centre.y + coin.row }
    const rise = easeOut(Math.min(1, Math.max(0, t / RISE)))
    const rush = easeIn(Math.min(1, Math.max(0, (t - RISE) / RUSH)))
    const arc = Math.sin(Math.PI * rush) * 7
    let x = coin.at.x + (back.x - coin.at.x) * rise
    let y = coin.at.y + (back.y - coin.at.y) * rise
    x += (met.x - x) * rush
    y += (met.y - y) * rush - arc
    let wide = 1 + (LIFTED - 1) * rise + (MET - LIFTED) * rush
    let tall = wide
    if (crush > 0) {
        x += (centre.x + coin.side * coin.r * 0.75 - x) * crush
        wide *= 1 - 0.45 * crush
        tall *= 1 + 0.16 * crush
    }
    const turn = coin.turn * (1 - rush)
    node.setAttribute('opacity', (crush < 0.7 ? 1 : (1 - crush) / 0.3).toFixed(2))
    node.setAttribute(
        'transform',
        `translate(${round(x)} ${round(y)}) rotate(${round(turn)}) scale(${wide.toFixed(3)} ${tall.toFixed(3)})`
    )
}

function drawFlash(parts: CollisionParts, centre: Point, after: number) {
    const set = (part: SVGPathElement, d: string, opacity: number) => {
        part.setAttribute('d', d)
        part.setAttribute('opacity', Math.max(0, Math.min(1, opacity)).toFixed(2))
    }
    const flash = after / FLASH
    const reach = 34 + 46 * easeOut(Math.max(0, Math.min(1, flash)))
    set(
        parts.flash,
        flash > 0 && flash < 1 ? starPath(centre, reach, reach * 0.42, 9, 0.2 + flash * 0.3) : '',
        1 - flash ** 2
    )
    const ring = after / RING
    set(
        parts.ring,
        ring > 0 && ring < 1 ? loopOf(centre, 36 + 40 * easeOut(ring)) : '',
        0.95 * (1 - ring)
    )
    parts.ring.setAttribute('stroke-width', String(round(6 * (1 - ring) + 0.8)))
    const spark = after / SPARKS
    let lines = ''
    let glints = ''
    if (spark > 0 && spark < 1) {
        for (let index = 0; index < 14; index++) {
            const angle = ((index + 0.4 * (index % 3)) / 14) * Math.PI * 2
            const far = 38 + (38 + 12 * (index % 4)) * easeOut(spark)
            const near = far - 15 * (1 - spark)
            const point = (distance: number) =>
                `${round(centre.x + distance * Math.cos(angle))} ${round(
                    centre.y + distance * Math.sin(angle) + 22 * spark * spark
                )}`
            if (index % 3 === 2) {
                glints += sparkle(
                    centre.x + far * Math.cos(angle),
                    centre.y + far * Math.sin(angle) + 14 * spark * spark,
                    9 * Math.sin(Math.PI * spark)
                )
            } else lines += `M${point(near)}L${point(far)}`
        }
    }
    set(parts.sparks, lines, 1 - spark)
    set(parts.glints, glints, 1)
}

// The new coin bursts out larger than it is, spinning on its edge, and drops flat.
function drawJoined(node: HTMLElement, opens: boolean, after: number) {
    const spin = after / SPIN
    if (spin <= 0) {
        node.style.opacity = '0'
        return
    }
    node.style.opacity = ''
    if (spin >= 1) {
        node.style.transform = ''
        return
    }
    const size = opens ? JOINED_COIN / FULL_COIN : 1
    const out = size * (0.6 + 0.78 * easeOut(Math.min(1, spin / 0.34)))
    const rested = spin < 0.34 ? 0 : opens ? settling((spin - 0.34) / 0.66, 1.2) : fall(spin)
    const grown = out + (1 - out) * rested
    const facing = Math.abs(Math.cos((1 - easeOut(spin)) * Math.PI * 2.5))
    node.style.transform = `scale(${(grown * Math.max(0.08, facing)).toFixed(3)}, ${grown.toFixed(3)})`
}

// From its height at 0.34 of the spin down to the cards, with a small bounce.
function fall(spin: number): number {
    const u = (spin - 0.34) / 0.66
    if (u < 0.72) return easeIn(u / 0.72)
    const bounce = (u - 0.72) / 0.28
    return 1 - 0.16 * Math.sin(Math.PI * bounce)
}
