import { fx, TEMPO } from '@tabletop/card-territory-ui'

// When the marquee's parts come and go, in seconds from its start: its frame opens, each card's number
// comes up in turn, they gather on the sign, they show, and the sign shuts.
export const FRAME_OPENS = 0.55 * TEMPO
export const NUMBERS_START = 0.45 * TEMPO
export const NUMBER_STEP = 0.27 * TEMPO
export const NUMBER_POPS = 0.36 * TEMPO
export const GATHERS = 0.42 * TEMPO
export const GATHER_LAG = 0.13 * TEMPO
export const SIGN_OPENS = NUMBERS_START + NUMBER_STEP * 2 + NUMBER_POPS + 0.16 * TEMPO
export const GATHERED = SIGN_OPENS + GATHERS + GATHER_LAG * 2
export const SHUTS = GATHERED + 2.1 * TEMPO
export const SHUTTING = 0.45 * TEMPO
export const RESTS = SHUTS + SHUTTING

const FLASHES = 0.9 * TEMPO

// The bulbs at a moment: a gap running round between them, then all of them on and off together, and
// on for good.
export type Bulbs = { all: boolean; lit(index: number): boolean }
export function bulbsAt(t: number): Bulbs {
    if (t >= GATHERED + FLASHES) return { all: true, lit: () => true }
    if (t > GATHERED) {
        const on = Math.floor((t - GATHERED) * 6.5) % 2 === 0
        return { all: on, lit: () => on }
    }
    const beat = Math.floor(t * 10)
    return { all: false, lit: (index) => (index + 300 - beat) % 3 !== 0 }
}

export const shuttingAt = (t: number) => fx.through(t, SHUTS, SHUTTING)
