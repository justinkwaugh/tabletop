import { describe, expect, it } from 'vitest'
import { MapId, boardMap } from '@tabletop/preussische-ostbahn'
import { namedCityIds } from './cityNames.js'

describe('namedCityIds', () => {
    it('names the cities a Must Connect railroad has to reach on a board without city names', () => {
        const map = boardMap(MapId.PreussischeOstbahn)

        expect([...namedCityIds(map, false)]).toEqual(['hamburg'])
    })

    it('names every city on a board with city names', () => {
        const map = boardMap(MapId.FranceRails)

        expect(namedCityIds(map, true).size).toBe(
            map.spaces.filter((space) => space.city !== undefined).length
        )
    })
})
