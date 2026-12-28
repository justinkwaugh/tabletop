import { distance, loopPath, toward, type Point } from './geometry.js'
import { wayPath } from './ways.js'

export type Arrow = { readonly shaft: string; readonly head: string }

const HEAD = { length: 50, width: 58 }
// Clear of the piece it leads to.
const CLEARANCE = 66
const LEAST_SHARE = 0.55

function lengthOf(way: readonly Point[]): number {
    return way.slice(1).reduce((sum, point, index) => sum + distance(way[index], point), 0)
}

function cutAt(way: readonly Point[], length: number): Point[] {
    const cut: Point[] = [way[0]]
    let left = length
    for (const next of way.slice(1)) {
        const last = cut[cut.length - 1]
        const step = distance(last, next)
        if (step >= left) return [...cut, step === 0 ? next : toward(last, next, left / step)]
        cut.push(next)
        left -= step
    }
    return cut
}

export function arrowAlong(way: readonly Point[]): Arrow | undefined {
    const length = lengthOf(way)
    if (length < HEAD.length) return undefined
    const end = Math.max(length - CLEARANCE, length * LEAST_SHARE)
    const tip = cutAt(way, end).at(-1)
    const shaft = cutAt(way, Math.max(0, end - HEAD.length))
    const neck = shaft.at(-1)
    if (!tip || !neck) return undefined
    const reach = distance(neck, tip) || 1
    const across = {
        x: (((tip.y - neck.y) / reach) * HEAD.width) / 2,
        y: (((neck.x - tip.x) / reach) * HEAD.width) / 2
    }
    return {
        shaft: wayPath(shaft),
        head: loopPath([
            tip,
            { x: neck.x + across.x, y: neck.y + across.y },
            { x: neck.x - across.x, y: neck.y - across.y }
        ])
    }
}
