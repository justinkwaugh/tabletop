import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { CityKind, PRAIRIE_MAP } from '@tabletop/prairie-railroads'
import { placeLook } from './placeStyle.js'

function first(kind: CityKind) {
    const city = PRAIRIE_MAP.cities.find((candidate) => candidate.kind === kind)
    assertExists(city, `The board has a ${kind}`)
    return city
}

const town = first(CityKind.Town)
const city = first(CityKind.City)

describe('a place’s look', () => {
    it('fills a grown town and a grown city wheat, with a heavier ink ring and a thin outer ring', () => {
        for (const place of [town, city]) {
            const before = placeLook(place, false)
            const after = placeLook(place, true)
            expect(before.shape).toBe('circle')
            expect(after.shape).toBe('circle')
            if (before.shape !== 'circle' || after.shape !== 'circle') continue
            expect(after.fill).toBe('var(--pr-grown)')
            expect(after.outerRing).toBe(true)
            expect(after.strokeWidth).toBeGreaterThan(before.strokeWidth)
            expect(after.radius).toBeGreaterThan(before.radius)
        }
    })

    it('leaves an ungrown town in paper, and gives an ungrown city its grey rim', () => {
        const plain = placeLook(town, false)
        const rimmed = placeLook(city, false)
        expect(plain).toMatchObject({ shape: 'circle', fill: 'var(--pr-spot)', outerRing: false })
        expect(plain.shape === 'circle' && plain.rim).toBe(false)
        expect(rimmed).toMatchObject({ shape: 'circle', fill: 'var(--pr-spot)', outerRing: false })
        expect(rimmed.shape === 'circle' && rimmed.rim).toBe(true)
    })

    it('draws a hub as a hexagon and a start city as a square, grown or not', () => {
        for (const grown of [false, true]) {
            expect(placeLook(first(CityKind.Hub), grown).shape).toBe('hexagon')
            expect(placeLook(first(CityKind.Start), grown).shape).toBe('square')
        }
    })
})
