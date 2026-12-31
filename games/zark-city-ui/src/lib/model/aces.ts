import type { Point } from '@tabletop/common'
import type { ZarkSuit } from '@tabletop/zark-city'
import type { CourtShape } from './courts.js'
import { PIP_PATHS } from './suits.js'

// The aces, winged as the cards they fly are: the suit's pip between two wings on their upstroke.
// Drawn about the card's middle, on a card ACE_CARD wide.

export const ACE_CARD = 140

const PIP = { y: 23, size: 58, ring: 5 }
const GAP = 1.9
const FEATHERS_WIDE = 10.5
const CURL = 0.24
// Where the wings stand on the card, clear of its corners.
const DOWN = 17

const SHOULDER = { x: 12, y: 8 }
const WRIST = { x: 31, y: -27 }
// How the feathers lie, in degrees down from straight out to the side: those fanned from the wrist from
// the wing's tip to its foot, and those hanging from the arm from the shoulder to the wrist.
const FAN = { tip: -66, foot: 30, long: 47, count: 6 }
const ARM = { shoulder: 62, wrist: 38, long: 35, count: 4 }
const COVERTS = 6

const between = (from: number, to: number, share: number) => from + (to - from) * share

// A feather from its root, its tip curling up.
function feather(root: Point, degrees: number, long: number, wide: number): string {
    const angle = (degrees * Math.PI) / 180
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    const at = (along: number, across: number) => {
        const x = along * long
        const y = across * wide - CURL * long * along * along
        return `${(root.x + x * cos - y * sin).toFixed(2)},${(root.y + x * sin + y * cos).toFixed(2)}`
    }
    return (
        `M${at(-0.04, -0.3)}C${at(0.3, -0.5)} ${at(0.66, -0.52)} ${at(0.86, -0.42)}` +
        `C${at(1, -0.33)} ${at(1.04, 0.02)} ${at(0.96, 0.24)}` +
        `C${at(0.88, 0.46)} ${at(0.36, 0.5)} ${at(-0.04, 0.3)}Z`
    )
}

function alongArm(share: number): Point {
    return {
        x: between(SHOULDER.x, WRIST.x, share),
        y: between(SHOULDER.y, WRIST.y, share) - 5 * Math.sin(Math.PI * share)
    }
}

// Shares from 1 down to 0, for drawing a row of feathers with the wing's leading ones on top.
function shares(count: number): number[] {
    return Array.from({ length: count }, (_, index) => 1 - index / (count - 1))
}

// The right wing: short feathers along the arm, long ones fanned from the wrist, and small ones over
// the roots of both.
function wing(): CourtShape[] {
    // The one at the shoulder itself would only show as a loose tip under the pip.
    const arm = shares(ARM.count)
        .slice(0, -1)
        .map((share) =>
            feather(
                alongArm(share * 0.8),
                between(ARM.shoulder, ARM.wrist, share),
                between(ARM.long * 0.62, ARM.long, share),
                FEATHERS_WIDE
            )
        )
    const fan = shares(FAN.count).map((share) =>
        feather(
            { x: WRIST.x - share * 3, y: WRIST.y + share * 5 },
            between(FAN.tip, FAN.foot, share),
            FAN.long * (1 - 0.42 * share ** 1.3) * (share === 0 ? 0.93 : 1),
            FEATHERS_WIDE * (1 - 0.08 * share * (FAN.count - 1))
        )
    )
    const coverts = shares(COVERTS).map((share) =>
        feather(
            alongArm(1 - share * 0.86),
            between(between(FAN.tip, FAN.foot, 0.35), ARM.shoulder, share),
            between(FAN.long * 0.46, ARM.long * 0.42, share),
            FEATHERS_WIDE * 0.86
        )
    )
    return [
        ...[...arm, ...fan].map((d): CourtShape => ({
            d,
            fill: 'main',
            stroke: 'card',
            strokeWidth: GAP
        })),
        ...coverts.map((d): CourtShape => ({
            d,
            fill: 'deep',
            stroke: 'card',
            strokeWidth: GAP * 0.85
        }))
    ]
}

const WINGS: readonly CourtShape[] = ['', ' scale(-1 1)'].flatMap((side) =>
    wing().map((shape) => ({ ...shape, transform: `translate(0 ${DOWN})${side}` }))
)

export function aceShapes(suit: ZarkSuit): CourtShape[] {
    const pip = { d: PIP_PATHS[suit], transform: `translate(0 ${PIP.y}) scale(${PIP.size})` }
    return [
        ...WINGS,
        { ...pip, stroke: 'card', strokeWidth: (2 * PIP.ring) / PIP.size },
        { ...pip, fill: 'main' }
    ]
}
