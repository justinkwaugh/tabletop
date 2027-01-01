import type { Point } from '@tabletop/common'

function lengthsOf(path: readonly Point[]): number[] {
    const lengths = [0]
    for (let index = 1; index < path.length; index += 1) {
        const [a, b] = [path[index - 1], path[index]]
        lengths.push(lengths[index - 1] + Math.hypot(b.x - a.x, b.y - a.y))
    }
    return lengths
}

export function pointAlong(path: readonly Point[], t: number): Point {
    const lengths = lengthsOf(path)
    const total = lengths[lengths.length - 1]
    const reached = total * t
    const segment = Math.max(
        1,
        lengths.findIndex((length) => length >= reached)
    )
    const [a, b] = [path[segment - 1], path[segment]]
    const span = lengths[segment] - lengths[segment - 1]
    const part = span > 0 ? (reached - lengths[segment - 1]) / span : 1
    return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part }
}

/** In board units: about 2 px on a phone. */
const MarkStep = 4

/** They lie in the same places however many frames the way is drawn in. */
export function marksBetween(path: readonly Point[], from: number, to: number): Point[] {
    const turns = lengthsOf(path)
    const total = turns[turns.length - 1]
    const steps = Array.from({ length: Math.ceil(total / MarkStep) }, (_, step) => step * MarkStep)
    return [...turns, ...steps]
        .filter((mark) => mark > total * from && mark < total * to)
        .toSorted((a, b) => a - b)
        .map((mark) => pointAlong(path, mark / total))
}
