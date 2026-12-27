import type { Units } from '@tabletop/pax-pamir'

export type UnitShape = 'army' | 'road' | 'cube'
export type UnitChange = { shape: UnitShape; place: string; owner: string; count: number }

const KINDS = [
    ['armies', 'army'],
    ['roads', 'road'],
    ['tribes', 'cube']
] as const satisfies readonly (readonly [keyof Units, UnitShape])[]

type Counts = Units[keyof Units]

function cellsOf(a: Counts, b: Counts): { place: string; owner: string }[] {
    const places = new Set([...Object.keys(a), ...Object.keys(b)])
    return [...places].flatMap((place) => {
        const owners = new Set([...Object.keys(a[place] ?? {}), ...Object.keys(b[place] ?? {})])
        return [...owners].map((owner) => ({ place, owner }))
    })
}

const countAt = (counts: Counts, place: string, owner: string) => counts[place]?.[owner] ?? 0

// How the pieces on the map differ between two positions, each owner's in each place as one.
export function unitChanges(from: Units, to: Units): UnitChange[] {
    return KINDS.flatMap(([kind, shape]) =>
        cellsOf(from[kind], to[kind]).flatMap(({ place, owner }) => {
            const count = countAt(to[kind], place, owner) - countAt(from[kind], place, owner)
            return count === 0 ? [] : [{ shape, place, owner, count }]
        })
    )
}

function fewer(from: Counts, to: Counts): Counts {
    const both: Counts = {}
    for (const { place, owner } of cellsOf(from, to)) {
        const count = Math.min(countAt(from, place, owner), countAt(to, place, owner))
        if (count > 0) both[place] = { ...both[place], [owner]: count }
    }
    return both
}

// The pieces that stand still between two positions.
export function unmoved(from: Units, to: Units): Units {
    return {
        armies: fewer(from.armies, to.armies),
        roads: fewer(from.roads, to.roads),
        tribes: fewer(from.tribes, to.tribes)
    }
}
