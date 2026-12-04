import type { Point } from '@tabletop/common'
import { gsap } from 'gsap'
import type { DrawnPiece } from '$lib/board/pieces.js'
import { TEMPO } from './tempo.js'

// What the board animator and the action effects it plays share: timings, eases, and how a step's
// pieces and flights are described.

export type Timeline = gsap.core.Timeline

// Where a piece stands as the move begins, once room is made, once it has moved, and at the end.
export type Spots = readonly [DrawnPiece, DrawnPiece, DrawnPiece, DrawnPiece]
// A piece the step moves, and its spots.
export type Track = { piece: number; spots: Spots }
// When a piece's flight starts, how long it lasts and how high it arcs.
export type Flight = { start: number; duration: number; arc: number }
// Called each time a moving piece is drawn: its offset on the table, its body's height, how far
// through its flight it is, and how far the map closing up has carried it.
export type Follow = (x: number, y: number, body: number, flown: number, settled: Point) => void
// Has `follow` called each time the piece is drawn.
export type Follower = (piece: number, follow: Follow) => void

// A piece lands with a small hop.
export const HOP = { height: 3, duration: 0.15 * TEMPO }
// A catastrophe goes off as two shockwaves in its colour, the second just after the first, and
// flings its pieces off to the Bank; `lead` is how long they tremble first.
export const BLAST = {
    duration: 0.5 * TEMPO,
    radius: 120,
    lead: 0.38 * TEMPO,
    second: 0.08 * TEMPO
}

export const softly = gsap.parseEase('power1.inOut')
export const settling = gsap.parseEase('power2.inOut')

// A state a timeline tweens, which draws with `write` whenever a value changes.
export function progress<T extends Record<string, number>>(state: T, write: () => void): T {
    return new Proxy(state, {
        set: (target, key, value) => {
            const done = Reflect.set(target, key, value)
            write()
            return done
        }
    })
}

// A colour mixed `share` of the way to white.
export function lighter(hex: string, share: number): string {
    const channels = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))
    return `rgb(${channels.map((value) => Math.round(value + (255 - value) * share)).join(' ')})`
}
