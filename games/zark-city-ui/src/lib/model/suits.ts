import { ZarkSuit } from '@tabletop/zark-city'

// A suit's inks: its own, the deeper one its drawings are shaded with, and the pale (or, on a dark
// card, the dim) one of the discs behind its emblems.
export type SuitInks = { main: string; deep: string; tint: string }
export type CardShade = 'light' | 'dark'

export const CARD_STOCK: Record<CardShade, string> = { light: '#fffdf7', dark: '#1d2029' }

// The Stars' yellow is the Looney Labs deck's, measured from photographs of it.
export const SUIT_INKS: Record<CardShade, Record<ZarkSuit, SuitInks>> = {
    light: {
        [ZarkSuit.Stars]: { main: '#ffb500', deep: '#f49a00', tint: '#ffebbd' },
        [ZarkSuit.Spades]: { main: '#7a3db8', deep: '#5f2c94', tint: '#e2d2f3' },
        [ZarkSuit.Hearts]: { main: '#d62828', deep: '#ad1c1f', tint: '#fbd3cd' },
        [ZarkSuit.Clubs]: { main: '#1f8a3a', deep: '#166c2b', tint: '#c9e6cd' },
        [ZarkSuit.Diamonds]: { main: '#0b9cc2', deep: '#077d9d', tint: '#c5e8f1' }
    },
    dark: {
        [ZarkSuit.Stars]: { main: '#ffc23a', deep: '#e09a12', tint: '#4b3f26' },
        [ZarkSuit.Spades]: { main: '#b083ec', deep: '#8a5cc9', tint: '#3b3352' },
        [ZarkSuit.Hearts]: { main: '#f4605e', deep: '#cb4043', tint: '#4b2c35' },
        [ZarkSuit.Clubs]: { main: '#4fbd6b', deep: '#36994f', tint: '#26432f' },
        [ZarkSuit.Diamonds]: { main: '#43bfe2', deep: '#2499bc', tint: '#234351' }
    }
}

function star(): string {
    const points = Array.from({ length: 10 }, (_, index) => {
        const radius = index % 2 === 0 ? 0.52 : 0.21
        const angle = (index * Math.PI) / 5 - Math.PI / 2
        return `${(radius * Math.cos(angle)).toFixed(3)},${(radius * Math.sin(angle) + 0.04).toFixed(3)}`
    })
    return `M${points.join('L')}Z`
}

// Three leaves, what lies between them and the stem, all drawn the same way round: a part drawn
// against the others would leave a hole where they cross.
function club(): string {
    const RADIUS = 0.23
    const leaves = [
        [0, -0.27],
        [0.255, 0.08],
        [-0.255, 0.08]
    ] as const
    const circles = leaves.map(
        ([x, y]) =>
            `M${x},${(y - RADIUS).toFixed(3)}` +
            [1, -1].map((way) => `a${RADIUS},${RADIUS},0,0,1,0,${2 * RADIUS * way}`).join('') +
            'Z'
    )
    const between = `M${leaves.map((leaf) => leaf.join(',')).join('L')}Z`
    const stem = 'M-0.07,0H0.07C0.07,0.24,0.09,0.4,0.17,0.5H-0.17C-0.09,0.4,-0.07,0.24,-0.07,0Z'
    return [...circles, between, stem].join('')
}

// The suits' pips, drawn in a box one unit tall centred on 0,0.
export const PIP_PATHS: Record<ZarkSuit, string> = {
    [ZarkSuit.Stars]: star(),
    [ZarkSuit.Spades]:
        'M0,-0.5C-0.08,-0.36-0.48,-0.14-0.46,0.1C-0.45,0.3-0.22,0.36-0.06,0.22L-0.14,0.5H0.14L0.06,0.22C0.22,0.36,0.45,0.3,0.46,0.1C0.48,-0.14,0.08,-0.36,0,-0.5Z',
    [ZarkSuit.Hearts]:
        'M0,0.46C-0.1,0.32-0.5,0.08-0.48,-0.17C-0.46,-0.45-0.12,-0.5,0,-0.26C0.12,-0.5,0.46,-0.45,0.48,-0.17C0.5,0.08,0.1,0.32,0,0.46Z',
    [ZarkSuit.Clubs]: club(),
    [ZarkSuit.Diamonds]: 'M0,-0.5L0.37,0L0,0.5L-0.37,0Z'
}

type Place = readonly [x: number, y: number]

// A column of pips `gap` apart, its middle level with the card's.
function column(x: number, count: number, gap: number): Place[] {
    return Array.from({ length: count }, (_, index) => [x, (index - (count - 1) / 2) * gap])
}

const SIDE = 0.18
const RING = 0.2
const SQUARE: readonly Place[] = [...column(-SIDE, 2, 2 * SIDE), ...column(SIDE, 2, 2 * SIDE)]

// Where each number card's pips stand, as shares of a square card's side from its centre: as the
// Looney Labs deck's do, close together in the middle, the two and three on a slant and the seven
// in a ring.
export const PIP_LAYOUTS: Record<number, readonly Place[]> = {
    2: [
        [SIDE, -SIDE],
        [-SIDE, SIDE]
    ],
    3: [
        [SIDE, -SIDE],
        [0, 0],
        [-SIDE, SIDE]
    ],
    4: SQUARE,
    5: [...SQUARE, [0, 0]],
    6: [...column(-SIDE, 3, 0.17), ...column(SIDE, 3, 0.17)],
    7: [
        [0, 0],
        ...Array.from({ length: 6 }, (_, index): Place => {
            const angle = ((index - 1.5) * Math.PI) / 3
            return [RING * Math.cos(angle), RING * Math.sin(angle)]
        })
    ],
    8: [...column(-SIDE, 3, 0.17), ...column(0, 2, 0.17), ...column(SIDE, 3, 0.17)],
    9: [...column(-SIDE, 3, 0.17), ...column(0, 3, 0.17), ...column(SIDE, 3, 0.17)],
    10: [...column(-SIDE, 3, 0.15), ...column(0, 4, 0.15), ...column(SIDE, 3, 0.15)]
}

// Whether a pip stands upside down: those below the middle, and in a nine, as in the Looney Labs
// deck, the two either side of its middle one, for four and five each way up.
export function isTurned(rank: number, x: number, y: number): boolean {
    return y > 0.01 || (rank === 9 && y > -0.01 && x !== 0)
}

export function rankLabel(rank: number): string {
    return rank === 1
        ? 'A'
        : rank === 11
          ? 'J'
          : rank === 12
            ? 'Q'
            : rank === 13
              ? 'K'
              : String(rank)
}
