import { describe, expect, it } from 'vitest'
import { BERLIN, MapId, boardMap } from '@tabletop/preussische-ostbahn'
import { namedCityIds } from './cityNames.js'

describe('namedCityIds', () => {
    it('names the cities a Must Connect railroad has to reach on a board without city names', () => {
        const map = boardMap(MapId.PreussischeOstbahn)

        expect([...namedCityIds(map, false)]).toEqual(['hamburg'])
    })

    it('names every city but the urban zone on a board with city names', () => {
        const map = boardMap(MapId.PreussischeOstbahn)
        const named = namedCityIds(map, true)

        expect(named.size).toBe(map.spaces.filter((space) => space.city).length - 1)
        expect(named.has(BERLIN)).toBe(false)
    })
})
