export enum NationId {
    Ashur = 'ashur',
    Barahshum = 'barahshum',
    Calah = 'calah',
    Der = 'der',
    Eridu = 'eridu',
    FirstAkkadians = 'firstAkkadians'
}

export type NationDefinition = {
    id: NationId
    name: string
    price: number
    yield: number
    assimilable: boolean
}

// List of independent nations.
export const NATIONS: Record<NationId, NationDefinition> = {
    [NationId.Ashur]: {
        id: NationId.Ashur,
        name: 'Ashur',
        price: 20,
        yield: 10,
        assimilable: true
    },
    [NationId.Barahshum]: {
        id: NationId.Barahshum,
        name: 'Barahshum',
        price: 40,
        yield: 20,
        assimilable: true
    },
    [NationId.Calah]: {
        id: NationId.Calah,
        name: 'Calah',
        price: 70,
        yield: 25,
        assimilable: true
    },
    [NationId.Der]: { id: NationId.Der, name: 'Der', price: 110, yield: 30, assimilable: true },
    [NationId.Eridu]: {
        id: NationId.Eridu,
        name: 'Eridu',
        price: 160,
        yield: 35,
        assimilable: true
    },
    [NationId.FirstAkkadians]: {
        id: NationId.FirstAkkadians,
        name: 'First Akkadians',
        price: 220,
        // The second edition (2025) card; the 2003 rules printed 40.
        yield: 35,
        assimilable: false
    }
}

// Dividing the independent nations: the treaty nation is the first in alphabetical order.
export const NATION_IDS: NationId[] = [
    NationId.Ashur,
    NationId.Barahshum,
    NationId.Calah,
    NationId.Der,
    NationId.Eridu,
    NationId.FirstAkkadians
]

export const NEGOTIATION_STEP = 5
export const ASHUR_PRICE_DROP = 5
// Eridu acts as a 2-digging crew.
export const ERIDU_CREW_QUALITY = 2
