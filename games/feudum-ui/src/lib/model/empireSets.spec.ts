import { describe, expect, it } from 'vitest'
import { largeEmpireSets, LocationKinds, type LocationKind } from '@tabletop/feudum'
import { empireSets, type RuledLocation } from './empireSets.js'

interface Named extends RuledLocation {
    readonly name: string
}

function ruling(counts: Readonly<Record<LocationKind, number>>): readonly Named[] {
    const all = LocationKinds.flatMap((kind) =>
        Array.from({ length: counts[kind] }, (_, index) => ({ kind, name: `${kind} ${index}` }))
    )
    return all.map((one, index) => ({
        ...one,
        at: { x: 500 + ((index * 7) % all.length) * 90, y: 200 + ((index * 5) % 6) * 100 }
    }))
}

const UpToFour = [0, 1, 2, 3, 4] as const
const mixes = UpToFour.flatMap((outpost) =>
    UpToFour.flatMap((farm) =>
        UpToFour.flatMap((town) => UpToFour.map((feudum) => ({ outpost, farm, town, feudum })))
    )
)

describe('R-6.2 which three locations make each set', () => {
    it('as many as the final scoring counts, for every mix of up to four of each kind', () => {
        expect(mixes).toHaveLength(625)
        for (const mix of mixes) {
            const ruled = ruling(mix)
            const sets = empireSets(ruled)
            expect(sets.length, JSON.stringify(mix)).toBe(
                largeEmpireSets(ruled.map(({ kind }) => kind))
            )
        }
    })

    it('R-6.2-H3 no location is in two sets, and each set is three alike, a feudum as any', () => {
        for (const mix of mixes) {
            const sets = empireSets(ruling(mix))
            const used = sets.flatMap(({ three }) => three.map(({ name }) => name))
            expect(new Set(used).size, JSON.stringify(mix)).toBe(used.length)
            for (const { three, middle } of sets) {
                expect(three).toHaveLength(3)
                expect(three).toContain(middle)
                const kinds = new Set(
                    three.map(({ kind }) => kind).filter((one) => one !== 'feudum')
                )
                expect(kinds.size).toBeLessThanOrEqual(1)
            }
        }
    })

    it('a kind that needs one feudum takes it before a kind that needs two', () => {
        const sets = empireSets(ruling({ outpost: 1, farm: 0, town: 2, feudum: 2 }))
        expect(sets.map(({ three }) => three.map(({ kind }) => kind))).toEqual([
            ['town', 'town', 'feudum']
        ])
    })

    it('the locations are taken from the left, and the middle one is the nearest to the other two', () => {
        const at = (name: string, x: number, y = 300): Named => ({
            kind: 'outpost',
            name,
            at: { x, y }
        })
        const [{ three, middle }, ...others] = empireSets([
            at('far', 1900),
            at('east', 900),
            at('west', 500),
            at('between', 760, 340)
        ])
        expect(others).toEqual([])
        expect(three.map(({ name }) => name)).toEqual(['west', 'between', 'east'])
        expect(middle.name).toBe('between')
    })

    it('two sets for one seat', () => {
        const sets = empireSets(ruling({ outpost: 4, farm: 2, town: 0, feudum: 1 }))
        expect(sets.map(({ three }) => three.map(({ kind }) => kind))).toEqual([
            ['outpost', 'outpost', 'outpost'],
            ['farm', 'farm', 'feudum']
        ])
    })
})
