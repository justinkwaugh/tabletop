import type { Point } from '@tabletop/common'
import { easeIn } from './effects/shapes.js'

// A wild card's coin leaves its corner for the middle of the card in play and grows, its four
// suits large enough to tap; once one is chosen it turns over to that suit's coin on its way back.

// The coin's radius at its full size, in units of a card 140 wide, and how far down a card's place
// its middle lies.
export const FULL_COIN = 63
export const COIN_DOWN = 0.46

// Seconds from the corner to the middle, back again, and to turn over in the corner.
export const OPENING = 0.68
export const CLOSING = 0.42
export const TURNING_OVER = 0.26

// How a coin is drawn: its centre from its place in the middle, in units of a card 140 wide, its
// size as a share of its full size, and how far round it has rolled, in degrees.
export type CoinPose = { at: Point; wide: number; tall: number; turn: number }
// Where it rests once its suit is chosen, and its size there as a share of its full size.
export type CoinHome = { at: Point; size: number }

export const OPEN: CoinPose = { at: { x: 0, y: 0 }, wide: 1, tall: 1, turn: 0 }

const mix = (from: number, to: number, share: number) => from + (to - from) * share
const easeInOut = (u: number) => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2)
// Past the end by a little, and back.
export const settling = (u: number, past: number) =>
    1 + (past + 1) * (u - 1) ** 3 + past * (u - 1) ** 2
// A coin seen edge on still shows its edge.
const turned = (u: number) => Math.max(0.07, Math.abs(Math.cos(Math.PI * u)))

// Rolls once round to the middle, and rocks upright. It grows only as fast as it leaves the corner,
// so it never reaches further past the card's edge, which may lie along the screen's.
export function openingPose(home: CoinHome, u: number): CoinPose {
    const rolled = easeInOut(Math.min(1, u / 0.78))
    const swell = u > 0.7 ? 0.05 * Math.sin((Math.PI * (u - 0.7)) / 0.3) : 0
    const size = mix(home.size, 1, rolled) + swell
    return {
        at: { x: home.at.x * (1 - rolled), y: home.at.y * (1 - rolled) },
        wide: size,
        tall: size,
        turn: 360 * (settling(u, 0.8) - 1)
    }
}

// Back to where it rests, turning over halfway.
export function closingPose(home: CoinHome, u: number): CoinPose {
    const gone = easeInOut(u)
    const size = mix(1, home.size, easeIn(u))
    return {
        at: { x: home.at.x * gone, y: home.at.y * gone },
        wide: size * turned(u),
        tall: size,
        turn: 0
    }
}

export function turningOverPose(home: CoinHome, u: number): CoinPose {
    return { at: home.at, wide: home.size * turned(u), tall: home.size, turn: 0 }
}
