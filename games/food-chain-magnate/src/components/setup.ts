import { assertExists } from '@tabletop/common'

export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 6

export const BANK_PER_PLAYER = 50
export const INTRODUCTORY_BANK_PER_PLAYER = 75

export const RESTAURANTS_PER_PLAYER = 3
export const RESTAURANT_SIZE = 2

export const CEO_SLOTS = 3
export const CEO_HIRES = 1

export const UNIT_PRICE = 10
export const SALARY = 5
export const RECRUITING_DISCOUNT = 5
export const TRAINING_DISCOUNT = 15
export const SALARIES_FOR_MILESTONE = 20

export const WAITRESS_TIP = 3
export const WAITRESS_TIP_WITH_MILESTONE = 5
export const HOME_OF_THE_ORIGINAL_BONUS = 5
export const LOWER_PRICES_DISCOUNT = 1

export const HOUSE_DEMAND = 3
export const GARDEN_DEMAND = 5
export const GARDEN_PRICE_FACTOR = 2

export const FREEZER_SIZE = 10
export const HIRES_FOR_MILESTONE = 3
export const TRAINEES_FOR_HIRING_MILESTONE = 2
export const CASH_FOR_RESERVE_PEEK = 20
export const CASH_FOR_CFO_MILESTONE = 100
export const AIRPLANE_ORDER_SLOTS = 2

export const GARDEN_TILES = 8
export const NEW_HOUSE_NUMBERS: readonly number[] = [1, 3, 6, 9, 11, 14, 17, 19]

// `amount` joins the bank when it first runs dry; `ceoSlots` is the card's vote for every CEO.
export type ReserveCard = { amount: number; ceoSlots: number }
export const RESERVE_CARDS: readonly ReserveCard[] = [
    { amount: 100, ceoSlots: 2 },
    { amount: 200, ceoSlots: 3 },
    { amount: 300, ceoSlots: 4 }
]

export function reserveCard(amount: number): ReserveCard {
    const card = RESERVE_CARDS.find((candidate) => candidate.amount === amount)
    assertExists(card, `No reserve card adds ${amount}`)
    return card
}

// The reserve cards of the reserve prices module: each is a vote for what an item costs once the
// bank has first run dry, and the bank gains the same whatever was chosen.
export const RESERVE_PRICES: readonly number[] = [5, 10, 20]
export const RESERVE_PRICE_BANK_PER_PLAYER = 200
// Of prices chosen equally often, $20 wins, and $5 wins over $10.
const RESERVE_PRICE_PRECEDENCE: readonly number[] = [20, 5, 10]

export function reservePriceWins(a: number, b: number): number {
    return RESERVE_PRICE_PRECEDENCE.indexOf(a) - RESERVE_PRICE_PRECEDENCE.indexOf(b)
}

export const PARK_PRICE_FACTOR = 2
export const GARDEN_AND_PARK_PRICE_FACTOR = 3
export const APARTMENT_DEMAND_FACTOR = 2
export const GIANT_BILLBOARD_GOODS = 2
export const DEMAND_TOKEN_BONUS = 5
export const SALARY_WITH_MILESTONE = 3
export const PIZZA_RADIOS = 3
export const PIZZA_RADIO_TURNS = 2
export const DISCOUNT_FOR_BANK_DRAIN = 3
export const BANK_DRAIN = 100
export const DRINKS_FACTOR_WITH_MILESTONE = 2
export const KETCHUP_STEPS_NEARER = 1
export const ORIGINALS_STEPS_NEARER = 2
export const KIMCHI_PER_HOUSE = 1
export const OFFRAMPS = 3
export const COFFEE_SHOPS_PER_PLAYER = 3
export const COFFEE_SHOP_RANGE = 2
export const CEO_SLOTS_WITH_MILESTONE = 4

const LIMITED_COPIES: Record<number, number> = { 2: 1, 3: 1, 4: 2, 5: 3, 6: 3 }

export function limitedCopies(playerCount: number): number {
    const copies = LIMITED_COPIES[playerCount]
    assertExists(copies, `No card counts for ${playerCount} players`)
    return copies
}
