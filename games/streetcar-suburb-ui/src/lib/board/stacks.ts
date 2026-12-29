import { HouseColor } from '@tabletop/streetcar-suburb'
import { random } from './art/noise.js'

// How the abstract set's cubes are stacked, for their pictures and for what a stack covers.

// Each cube of a stack sits a little askew on the one below, as a hand stacks them. Each stack is
// drawn in several variants, the board choosing one by the building's id, so no two neighbours need
// lean alike; a variant's lower cubes lie as they do in its shorter stacks, so a cube dropped onto
// a shorter stack makes the taller.
const STACK_TURN = (24 * Math.PI) / 180
const TWIST = { least: 0.09, more: 0.07 }

export function cubePlace(color: HouseColor, variant: number, level: number) {
    const seed = HOUSE_COLORS_ORDER.indexOf(color) * 100 + variant * 10
    const base = (random(seed, 9, 9) - 0.5) * 0.5
    // Turned one way and then the other, never quite square on the cube below, so each cube shows
    // its corners past its neighbours'.
    const way = (random(seed, 8, 8) < 0.5 ? 1 : -1) * (level % 2 === 0 ? 1 : -1)
    return {
        angle: STACK_TURN + base + way * (TWIST.least + random(seed, level, 1) * TWIST.more),
        x: level === 0 ? 0 : (random(seed, level, 2) - 0.5) * 0.04,
        y: level === 0 ? 0 : (random(seed, level, 3) - 0.5) * 0.04
    }
}
const HOUSE_COLORS_ORDER = [HouseColor.Blue, HouseColor.Yellow, HouseColor.Black, HouseColor.White]
