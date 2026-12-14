import { sameCoordinates, type AxialCoordinates } from '@tabletop/common'
import { birdColor, otherColor, type BirdColor, type BoardBird } from '@tabletop/volo'
import type { HistoryEntry } from '$lib/history/historyEntries.js'
import { restingHeading } from './headings.js'

export type MarkedBird = { coords: AxialCoordinates; heading: number }

export type LastMove = {
    color: BirdColor
    arrived: MarkedBird[]
    left: MarkedBird[]
    cleared: { color: BirdColor; bird: MarkedBird }[]
}

function markedAt(birds: readonly BoardBird[], coords: AxialCoordinates): MarkedBird {
    const bird = birds.find((candidate) => sameCoordinates(candidate.coords, coords))
    return { coords, heading: bird?.heading ?? restingHeading(coords) }
}

export function lastMoveOf(
    entry: HistoryEntry | undefined,
    birds: readonly BoardBird[]
): LastMove | undefined {
    if (entry === undefined || entry.kind === 'call' || entry.kind === 'pass') return undefined
    const cleared = (entry.cleared ?? []).map((bird) => ({
        color: birdColor(bird.id),
        bird: { coords: bird.coords, heading: bird.heading ?? restingHeading(bird.coords) }
    }))
    switch (entry.kind) {
        case 'add':
            return {
                color: birdColor(entry.birdId),
                arrived: [markedAt(birds, entry.coords)],
                left: [],
                cleared
            }
        case 'fly':
            return {
                color: birdColor(entry.birdIds[0]),
                arrived: entry.to.map((coords) => markedAt(birds, coords)),
                left: entry.from
                    .filter((from) => !entry.to.some((to) => sameCoordinates(from, to)))
                    .map((coords) => ({ coords, heading: entry.direction })),
                cleared
            }
        case 'keep':
            return {
                color: otherColor(birdColor(entry.cleared[0].id)),
                arrived: [],
                left: [],
                cleared
            }
    }
}
