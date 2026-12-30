import { Brand } from './brands.js'
import { Vehicle } from './vehicles.js'

export type CardSpot = { column: number; row: number; vehicle: Vehicle }
export type DemandCard = {
    id: string
    brand: Brand
    number: number
    year: number
    clocks: number
    spots: readonly CardSpot[]
}
export type NeutralCard = { id: string; spot: CardSpot }

const VEHICLE_LETTERS: Record<string, Vehicle> = {
    F: Vehicle.Family,
    S: Vehicle.Sports,
    T: Vehicle.Truck
}

// Every deck has the same years and punch clocks; only the spots differ.
const YEARS = [2, 1, 1, 3, 2, 3, 4, 2, 3, 1, 2, 3, 3, 1, 2, 2, 3]
const CLOCKS = [2, 0, 1, 0, 0, 3, 1, 4, 1, 0, 2, 3, 1, 0, 1, 2, 3]

// Each spot is its vehicle, then its column from the left and its row from the top.
const LAYOUTS: Record<Brand, readonly string[]> = {
    [Brand.Vauxhall]: [
        'F20 F11',
        'F22',
        'F12',
        'F30 F31 F02',
        'F03 F13',
        'F00 F12 F22',
        'F10 F20 F21 F21',
        '',
        'T00 T11 T12',
        'S10',
        'S32',
        'S20 S31 F03',
        'S30 S21 F13',
        'T22',
        'T02',
        'T01 T03',
        'T13 T23 T33'
    ],
    [Brand.Fiat]: [
        'F32 F23',
        'F01',
        'F02',
        'F30 F31 F03',
        'F12 F13',
        'F01 F02 F23',
        'F10 F20 F20 F21',
        '',
        'T00 T11 T02',
        'S32',
        'S10',
        'S20 S31 F13',
        'S30 S21 F12',
        'T01',
        'T12',
        'T13 T33',
        'T22 T03 T23'
    ],
    [Brand.Ford]: [
        'F21 F12',
        'F23',
        'F13',
        'F31 F32 F03',
        'F02 F12',
        'F11 F13 F23',
        'F20 F30 F30 F21',
        '',
        'T22 T13 T33',
        'S32',
        'S10',
        'S20 S31 F12',
        'S30 S21 F02',
        'T23',
        'T12',
        'T00 T02',
        'T01 T11 T03'
    ],
    [Brand.Peugeot]: [
        'F31 F22',
        'F11',
        'F12',
        'F10 F20 F13',
        'F02 F03',
        'F11 F12 F33',
        'F30 F21 F31 F31',
        '',
        'T12 T22 T33',
        'S32',
        'S10',
        'S20 S31 F02',
        'S30 S21 F03',
        'T23',
        'T13',
        'T11 T03',
        'T00 T01 T02'
    ],
    [Brand.Benz]: [
        'F10 F01',
        'F23',
        'F13',
        'F20 F30 F03',
        'F02 F12',
        'F01 F13 F23',
        'F21 F21 F31 F32',
        '',
        'T00 T01 T12',
        'S10',
        'S32',
        'S20 S31 F02',
        'S30 S21 F12',
        'T11',
        'T02',
        'T03 T23',
        'T22 T13 T33'
    ]
}

const NEUTRAL_LAYOUTS = ['T03', 'F12', 'F23', 'F13', 'F01', 'F03', 'F02']

function spotOf(text: string): CardSpot {
    const [letter, column, row] = text
    return { vehicle: VEHICLE_LETTERS[letter], column: Number(column), row: Number(row) }
}

function deckOf(brand: Brand): DemandCard[] {
    return LAYOUTS[brand].map((layout, index) => ({
        id: `${brand}-${String(index + 1).padStart(2, '0')}`,
        brand,
        number: index + 1,
        year: YEARS[index],
        clocks: CLOCKS[index],
        spots: layout === '' ? [] : layout.split(' ').map(spotOf)
    }))
}

const DECKS: Record<Brand, readonly DemandCard[]> = {
    [Brand.Ford]: deckOf(Brand.Ford),
    [Brand.Fiat]: deckOf(Brand.Fiat),
    [Brand.Benz]: deckOf(Brand.Benz),
    [Brand.Vauxhall]: deckOf(Brand.Vauxhall),
    [Brand.Peugeot]: deckOf(Brand.Peugeot)
}

const NEUTRAL_DECK: readonly NeutralCard[] = NEUTRAL_LAYOUTS.map((layout, index) => ({
    id: `neutral-${String(index + 1).padStart(2, '0')}`,
    spot: spotOf(layout)
}))

const CARDS = new Map(
    Object.values(DECKS)
        .flat()
        .map((card) => [card.id, card])
)

const isFamily = ({ vehicle }: CardSpot) => vehicle === Vehicle.Family

export function deckFor(brand: Brand, introductory: boolean): readonly DemandCard[] {
    return introductory ? DECKS[brand].filter(({ spots }) => spots.every(isFamily)) : DECKS[brand]
}

export function neutralDeck(introductory: boolean): readonly NeutralCard[] {
    return introductory ? NEUTRAL_DECK.filter(({ spot }) => isFamily(spot)) : NEUTRAL_DECK
}

export function demandCard(cardId: string): DemandCard {
    const card = CARDS.get(cardId)
    if (!card) throw Error(`There is no card ${cardId}`)
    return card
}
