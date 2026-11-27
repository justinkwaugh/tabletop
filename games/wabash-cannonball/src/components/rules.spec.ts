import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import {
    BALTIMORE,
    CHICAGO,
    DETROIT,
    FORT_WAYNE,
    NEW_YORK,
    PHILADELPHIA,
    PITTSBURGH,
    WASHINGTON,
    WHEELING
} from './map.js'
import {
    EASTERN_RAILROAD_IDS,
    MAX_TRACK_PER_EXPANSION,
    OPENING_AUCTION_ORDER,
    RAILROAD_IDS,
    RailroadId,
    buildableCubes,
    railroadDefinition,
    wabashOpeningIncome
} from './railroads.js'
import {
    DECISIONS,
    DECISION_STEPS_TO_END,
    DEVELOPMENT_CUBES,
    Decision,
    INDUSTRIAL_CITIES,
    INDUSTRIAL_CITY_TRACKS,
    industrialIncome,
    startingCash
} from './rules.js'

describe('the railroads (Components)', () => {
    it('are the PA, B&O, NYC, C&O and Wabash', () => {
        expect(RAILROAD_IDS).toEqual([
            RailroadId.PA,
            RailroadId.BO,
            RailroadId.NYC,
            RailroadId.CO,
            RailroadId.Wabash
        ])
    })

    it('are red, blue, green, yellow and black', () => {
        expect(RAILROAD_IDS.map((id) => railroadDefinition(id).color)).toEqual([
            Color.Red,
            Color.Blue,
            Color.Green,
            Color.Yellow,
            Color.Black
        ])
    })

    it('sell 3, 4, 5, 6 and 2 shares', () => {
        expect(RAILROAD_IDS.map((id) => railroadDefinition(id).shares)).toEqual([3, 4, 5, 6, 2])
    })

    it('start in Philadelphia, Baltimore, New York, Washington and Fort Wayne', () => {
        expect(RAILROAD_IDS.map((id) => railroadDefinition(id).startHexId)).toEqual([
            PHILADELPHIA,
            BALTIMORE,
            NEW_YORK,
            WASHINGTON,
            FORT_WAYNE
        ])
    })

    it('have 21, 23, 25, 27 and 12 cubes', () => {
        expect(RAILROAD_IDS.map((id) => railroadDefinition(id).cubes)).toEqual([21, 23, 25, 27, 12])
    })

    it('build with every cube but the start-city cube and the income marker (rulings: buildable cubes)', () => {
        expect(RAILROAD_IDS.map((id) => buildableCubes(id))).toEqual([19, 21, 23, 25, 10])
    })
})

describe('setup incomes (Setup)', () => {
    it('start the four eastern railroads at NYC 8, PA 7, B&O 6 and C&O 5', () => {
        expect(EASTERN_RAILROAD_IDS).toEqual([
            RailroadId.PA,
            RailroadId.BO,
            RailroadId.NYC,
            RailroadId.CO
        ])
        expect(railroadDefinition(RailroadId.NYC).startIncome).toBe(8)
        expect(railroadDefinition(RailroadId.PA).startIncome).toBe(7)
        expect(railroadDefinition(RailroadId.BO).startIncome).toBe(6)
        expect(railroadDefinition(RailroadId.CO).startIncome).toBe(5)
    })

    it('open the Wabash at 1, or at 3 when Fort Wayne is developed (The Wabash)', () => {
        expect(wabashOpeningIncome(false)).toBe(1)
        expect(wabashOpeningIncome(true)).toBe(3)
    })

    it('auction the opening shares PA, B&O, C&O, then NYC (Initial auctions)', () => {
        expect(OPENING_AUCTION_ORDER).toEqual([
            RailroadId.PA,
            RailroadId.BO,
            RailroadId.CO,
            RailroadId.NYC
        ])
    })

    it('give each player $120 divided by the number of players (rulings: player counts and cash)', () => {
        expect([2, 3, 4, 5, 6].map(startingCash)).toEqual([60, 40, 30, 24, 20])
    })

    it('have no setup for fewer than 2 or more than 6 players', () => {
        expect(() => startingCash(1)).toThrow()
        expect(() => startingCash(7)).toThrow()
    })

    it('start with 20 development cubes (Components)', () => {
        expect(DEVELOPMENT_CUBES).toBe(20)
    })
})

describe('the decision track (Decisions)', () => {
    it('takes Capitalization 3, Development 4 and Expansion 5 steps to End', () => {
        expect(DECISIONS).toEqual([
            Decision.Capitalization,
            Decision.Development,
            Decision.Expansion
        ])
        expect(DECISION_STEPS_TO_END).toEqual({
            [Decision.Capitalization]: 3,
            [Decision.Development]: 4,
            [Decision.Expansion]: 5
        })
    })

    it('builds up to 3 track in an Expansion (Expansion)', () => {
        expect(MAX_TRACK_PER_EXPANSION).toBe(3)
    })
})

describe('the industrial city income track (Development)', () => {
    it('is kept for Detroit, Wheeling and Pittsburgh', () => {
        expect(INDUSTRIAL_CITIES).toEqual([DETROIT, WHEELING, PITTSBURGH])
    })

    it('runs Detroit 1 to 8, Wheeling 3 to 6 and Pittsburgh 4, 6, 8', () => {
        expect(INDUSTRIAL_CITY_TRACKS).toEqual({
            [DETROIT]: [1, 2, 3, 4, 5, 6, 7, 8],
            [WHEELING]: [3, 4, 5, 6],
            [PITTSBURGH]: [4, 6, 8]
        })
    })

    it('reads a city’s income at its step on the track', () => {
        expect(industrialIncome(DETROIT, 0)).toBe(1)
        expect(industrialIncome(DETROIT, 7)).toBe(8)
        expect(industrialIncome(WHEELING, 3)).toBe(6)
        expect(industrialIncome(PITTSBURGH, 1)).toBe(6)
    })

    it('has no step past the end of a track', () => {
        expect(() => industrialIncome(PITTSBURGH, 3)).toThrow()
    })
})

describe('the named hexes', () => {
    it('include Chicago, the western goal', () => {
        expect(CHICAGO).toBe('chicago')
    })
})
