import type { BoardView } from '../board/view.js'
import { round } from './effects/shapes.js'

// A card turned over in the air about its long side, as the tilted table shows it: how it and its
// shadow lie at `angle` through its turn (none, as it lies; half a circle, over), and whether the side
// that lay up still shows. `turn` is how it lies on the table, in degrees, and `short` its width.
export function turningCard(
    { turn, short }: { turn: number; short: number },
    angle: number,
    lift: number,
    view: BoardView
): { card: string; shadow: string; up: boolean } {
    const lies = (turn * Math.PI) / 180
    const cos = Math.cos(lies)
    const sin = Math.sin(lies)
    const flat = Math.cos(angle)
    // The edge nearer the viewer comes up and over, away from them.
    const steep = Math.sin(angle) * (sin < 0 ? -1 : 1)
    // The low edge clears the table all the way round.
    const height = lift + (short / 2) * Math.abs(steep)
    const lay = (x: number, y: number, a: number, b: number) =>
        `translate(${round(x)} ${round(y)}) ` +
        `matrix(${a.toFixed(4)} ${b.toFixed(4)} ${(-sin).toFixed(4)} ${(cos * view.tilt).toFixed(4)} 0 0)`
    const across = cos * flat
    const down = sin * flat * view.tilt + steep * view.rise
    return {
        card: lay(0, -height * view.rise, across, down),
        shadow: lay(
            4 + height * 0.3,
            6 * view.tilt + height * 0.12,
            across,
            sin * flat * view.tilt
        ),
        up: across * cos * view.tilt + down * sin > 0
    }
}
