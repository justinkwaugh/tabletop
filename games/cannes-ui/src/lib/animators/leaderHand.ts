import { POPULARITY_MAX, POPULARITY_MIN } from '@tabletop/cannes'

// The hand of a film leader as the dashes of a circle with a path length of 100: all the way round
// at the most a movie can earn.
export function sweptTo(price: number): string {
    return `${((price - POPULARITY_MIN + 1) / (POPULARITY_MAX - POPULARITY_MIN + 1)) * 100} 100`
}
