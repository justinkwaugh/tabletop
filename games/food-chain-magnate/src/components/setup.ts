import { assertExists } from '@tabletop/common'

export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 5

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

const LIMITED_COPIES: Record<number, number> = { 2: 1, 3: 1, 4: 2, 5: 3 }

export function limitedCopies(playerCount: number): number {
    const copies = LIMITED_COPIES[playerCount]
    assertExists(copies, `No card counts for ${playerCount} players`)
    return copies
}
