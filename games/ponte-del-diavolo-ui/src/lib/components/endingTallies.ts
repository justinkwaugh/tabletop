import type { Standing } from '@tabletop/ponte-del-diavolo'

export type Tally = {
    kind: keyof Standing
    // The winner's count first; on a draw, either side's.
    first: number
    second: number
    decides: boolean
}

// The counts the end panel shows: points, then islands while points are tied, then bridges while
// islands are tied too. The last decides the game unless every count is tied, a draw.
export function endingTallies(first: Standing, second: Standing): Tally[] {
    const tallies: Tally[] = []
    for (const kind of ['points', 'islands', 'bridges'] as const) {
        const decides = first[kind] !== second[kind]
        tallies.push({ kind, first: first[kind], second: second[kind], decides })
        if (decides) break
    }
    return tallies
}
