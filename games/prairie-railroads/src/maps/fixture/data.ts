import { CityKind, RailroadId, type MapDefinition } from '../types.js'

// A small invented network for specs, standing in until the Kansas board is transcribed.
export const FIXTURE_MAP: MapDefinition = {
    name: 'Fixture',
    cities: [
        {
            id: 'ash',
            name: 'Ash',
            kind: CityKind.Start,
            position: { row: 'A', column: 1 },
            baseIncome: 0,
            grownIncome: 0
        },
        {
            id: 'birch',
            name: 'Birch',
            kind: CityKind.Town,
            position: { row: 'A', column: 2 },
            baseIncome: 1,
            grownIncome: 2
        },
        {
            id: 'cedar',
            name: 'Cedar',
            kind: CityKind.City,
            position: { row: 'A', column: 3 },
            baseIncome: 2,
            grownIncome: 3
        },
        {
            id: 'dogwood',
            name: 'Dogwood',
            kind: CityKind.Town,
            position: { row: 'B', column: 2 },
            baseIncome: 1,
            grownIncome: 2
        },
        {
            id: 'elm',
            name: 'Elm',
            kind: CityKind.City,
            position: { row: 'B', column: 3 },
            baseIncome: 3,
            grownIncome: 4
        },
        {
            id: 'fir',
            name: 'Fir',
            kind: CityKind.Town,
            position: { row: 'B', column: 4 },
            baseIncome: 2,
            grownIncome: 3
        },
        {
            id: 'gum',
            name: 'Gum',
            kind: CityKind.Town,
            position: { row: 'C', column: 4 },
            baseIncome: 1,
            grownIncome: 2
        },
        {
            id: 'hazel',
            name: 'Hazel',
            kind: CityKind.Town,
            position: { row: 'C', column: 1 },
            baseIncome: 2,
            grownIncome: 3
        },
        {
            id: 'juniper',
            name: 'Juniper',
            kind: CityKind.Start,
            position: { row: 'C', column: 5 },
            baseIncome: 0,
            grownIncome: 0
        }
    ],
    links: [
        { id: 'ash-birch', ends: ['ash', 'birch'] },
        { id: 'birch-cedar', ends: ['birch', 'cedar'] },
        { id: 'birch-dogwood', ends: ['birch', 'dogwood'] },
        { id: 'cedar-elm', ends: ['cedar', 'elm'] },
        { id: 'dogwood-elm', ends: ['dogwood', 'elm'] },
        { id: 'elm-fir', ends: ['elm', 'fir'], oneWayFrom: 'elm' },
        { id: 'fir-gum', ends: ['fir', 'gum'] },
        { id: 'gum-hazel', ends: ['gum', 'hazel'], oneWayFrom: 'hazel' },
        { id: 'ash-hazel', ends: ['ash', 'hazel'] },
        { id: 'gum-juniper', ends: ['gum', 'juniper'] }
    ],
    growthChart: [
        { roll: 11, primaryId: 'birch', secondaryId: 'cedar' },
        { roll: 12, primaryId: 'cedar', secondaryId: 'elm' },
        { roll: 13, primaryId: 'elm', secondaryId: 'fir' },
        { roll: 14, primaryId: 'fir', secondaryId: 'gum' },
        { roll: 15, primaryId: 'gum', secondaryId: 'hazel' },
        { roll: 16, primaryId: 'hazel', secondaryId: 'dogwood' },
        { roll: 21, primaryId: 'birch', secondaryId: 'dogwood' },
        { roll: 22, primaryId: 'cedar', secondaryId: 'birch' },
        { roll: 23, primaryId: 'elm', secondaryId: 'cedar' },
        { roll: 24, primaryId: 'fir', secondaryId: 'elm' },
        { roll: 25, primaryId: 'gum', secondaryId: 'fir' },
        { roll: 26, primaryId: 'hazel', secondaryId: 'gum' },
        { roll: 31, primaryId: 'birch', secondaryId: 'elm' },
        { roll: 32, primaryId: 'cedar', secondaryId: 'fir' },
        { roll: 33, primaryId: 'elm', secondaryId: 'gum' },
        { roll: 34, primaryId: 'fir', secondaryId: 'hazel' },
        { roll: 35, primaryId: 'gum', secondaryId: 'dogwood' },
        { roll: 36, primaryId: 'hazel', secondaryId: 'birch' },
        { roll: 41, primaryId: 'birch', secondaryId: 'fir' },
        { roll: 42, primaryId: 'cedar', secondaryId: 'gum' },
        { roll: 43, primaryId: 'elm', secondaryId: 'hazel' },
        { roll: 44, primaryId: 'fir', secondaryId: 'dogwood' },
        { roll: 45, primaryId: 'gum', secondaryId: 'birch' },
        { roll: 46, primaryId: 'hazel', secondaryId: 'cedar' },
        { roll: 51, primaryId: 'birch', secondaryId: 'gum' },
        { roll: 52, primaryId: 'cedar', secondaryId: 'hazel' },
        { roll: 53, primaryId: 'elm', secondaryId: 'dogwood' },
        { roll: 54, primaryId: 'fir', secondaryId: 'birch' },
        { roll: 55, primaryId: 'gum', secondaryId: 'cedar' },
        { roll: 56, primaryId: 'hazel', secondaryId: 'elm' },
        { roll: 61, primaryId: 'birch', secondaryId: 'hazel' },
        { roll: 62, primaryId: 'cedar', secondaryId: 'dogwood' },
        { roll: 63, primaryId: 'elm', secondaryId: 'birch' },
        { roll: 64, primaryId: 'fir', secondaryId: 'cedar' },
        { roll: 65, primaryId: 'gum', secondaryId: 'elm' },
        { roll: 66, primaryId: 'hazel', secondaryId: 'fir' }
    ],
    westernBuildBoxes: [
        { id: 'west-a', linkId: 'ash-birch' },
        { id: 'west-c', linkId: 'ash-hazel' }
    ],
    freeFirstBuilds: {
        [RailroadId.CRIP]: { originIds: ['ash'], destinationIds: ['birch', 'hazel'] },
        [RailroadId.ATSF]: { originIds: ['ash'], destinationIds: ['hazel'] },
        [RailroadId.KP]: { originIds: ['juniper'] },
        [RailroadId.MKT]: { originIds: ['juniper', 'ash'] },
        [RailroadId.SLSF]: { originIds: ['hazel', 'juniper'] },
        [RailroadId.MP]: { originIds: ['ash', 'juniper', 'hazel'] }
    }
}
