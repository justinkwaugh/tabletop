import type { Point } from '@tabletop/common'
import { LargeEmpireSetSize, LocationKinds, type LocationKind } from '@tabletop/feudum'

/** R-6.2 Its middle in board units. */
export interface RuledLocation {
    readonly kind: LocationKind
    readonly at: Point
}

/** R-6.2 */
export interface EmpireSet<Location extends RuledLocation> {
    readonly three: readonly Location[]
    readonly middle: Location
}

const farFrom = (from: RuledLocation, others: readonly RuledLocation[]) =>
    others.reduce((far, { at }) => far + Math.hypot(at.x - from.at.x, at.y - from.at.y), 0)

/**
 * R-6.2, R-6.2-H3 Whole threes of a kind; then the kinds that need the fewest feudums, each in one
 * set only; then feudums alone.
 */
export function empireSets<Location extends RuledLocation>(
    ruled: readonly Location[]
): readonly EmpireSet<Location>[] {
    const fromTheLeft = ruled.toSorted((a, b) => a.at.x - b.at.x)
    const ofKind = (kind: LocationKind) => fromTheLeft.filter((location) => location.kind === kind)
    const threes: Location[][] = []
    const wild = ofKind('feudum')
    const over = LocationKinds.filter((kind) => kind !== 'feudum').map((kind) => {
        const held = ofKind(kind)
        while (held.length >= LargeEmpireSetSize) {
            threes.push(held.splice(0, LargeEmpireSetSize))
        }
        return held
    })
    const mostFirst = over
        .filter(({ length }) => length > 0)
        .toSorted((a, b) => b.length - a.length)
    for (const held of mostFirst) {
        const short = LargeEmpireSetSize - held.length
        if (short <= wild.length) {
            threes.push([...held, ...wild.splice(0, short)])
        }
    }
    while (wild.length >= LargeEmpireSetSize) {
        threes.push(wild.splice(0, LargeEmpireSetSize))
    }
    return threes.map((three) => ({
        three,
        middle: three.reduce((best, one) =>
            farFrom(one, three) < farFrom(best, three) ? one : best
        )
    }))
}
