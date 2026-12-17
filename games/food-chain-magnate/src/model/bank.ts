import { MilestoneId } from '../components/milestones.js'
import { Module } from '../components/modules.js'
import {
    CASH_FOR_RESERVE_PEEK,
    CEO_SLOTS,
    RESERVE_PRICE_BANK_PER_PLAYER,
    UNIT_PRICE,
    reserveCard,
    reservePriceWins
} from '../components/setup.js'
import { uses, type Rules } from '../definition/gameConfig.js'
import type { HydratedFoodChainGameState, OpenedReserve } from './gameState.js'
import { reachMilestone } from './milestones.js'
import type { HydratedFoodChainPlayerState } from './playerState.js'

// The number most cards show, and the higher number when two are shown equally often.
export function reserveCeoSlots(cards: number[]): number {
    return mostChosen(
        cards.map((amount) => reserveCard(amount).ceoSlots),
        (a, b) => b - a
    )
}

export function reserveUnitPrice(cards: number[]): number {
    return mostChosen(cards, reservePriceWins)
}

// Price cards add the same to the bank whatever they show; the others add what they show.
export function reserveMoney(cards: readonly number[], prices: boolean): number {
    return prices
        ? RESERVE_PRICE_BANK_PER_PLAYER * cards.length
        : cards.reduce((total, amount) => total + amount, 0)
}

function mostChosen(votes: number[], amongEquals: (a: number, b: number) => number): number {
    const counts = new Map<number, number>()
    for (const vote of votes) counts.set(vote, (counts.get(vote) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || amongEquals(a[0], b[0]))[0][0]
}

// The game ends at the dinnertime in or after which the bank has run dry for the last time.
export function breaksToEnd(rules: Rules): number {
    return rules.reserve ? 2 : 1
}

export function bankIsBroken(state: HydratedFoodChainGameState, rules: Rules): boolean {
    return state.bankBreaks >= breaksToEnd(rules)
}

export function openReserve(state: HydratedFoodChainGameState, rules: Rules): OpenedReserve {
    const cards = state.players
        .flatMap((player) => (player.reserve !== undefined ? [player.reserve] : []))
        .sort((a, b) => a - b)
    const prices = uses(rules, Module.ReservePrices)
    const added = reserveMoney(cards, prices)
    const opened: OpenedReserve = prices
        ? { cards, ceoSlots: CEO_SLOTS, unitPrice: reserveUnitPrice(cards), added, setsPrice: true }
        : {
              cards,
              ceoSlots: reserveCeoSlots(cards),
              unitPrice: UNIT_PRICE,
              added,
              setsPrice: false
          }
    state.reserve = opened
    state.bank += added
    for (const player of state.players) {
        player.reserve = undefined
        player.reservesSeen = undefined
    }
    return opened
}

// Pays chains from the bank and takes what they owe it, noting when the bank runs dry.
export class Till {
    broke = 0
    reserveOpened?: OpenedReserve
    readonly bankrupt: string[] = []

    constructor(
        private readonly state: HydratedFoodChainGameState,
        private readonly rules: Rules,
        // Whether the money counts towards what a CFO adds to at dinnertime.
        private readonly earned: boolean
    ) {}

    // Money a chain makes comes from the bank, and money it loses on a price below nothing goes
    // to the bank.
    settle(player: HydratedFoodChainPlayerState, amount: number) {
        if (amount > 0) this.pay(player, amount)
        if (amount < 0) this.charge(player, -amount)
    }

    // After the last break the bank pays what it owes all the same.
    private pay(player: HydratedFoodChainPlayerState, amount: number) {
        const state = this.state
        while (state.bank < amount && !bankIsBroken(state, this.rules)) this.breakBank()
        state.bank = Math.max(0, state.bank - amount)
        player.cash += amount
        if (this.earned) player.earned += amount
        if (player.cash >= CASH_FOR_RESERVE_PEEK) {
            reachMilestone(state, player, MilestoneId.FirstToHaveTwenty, this.rules)
        }
    }

    // Money that leaves the game: when the bank is short it breaks, and the rest goes all the
    // same once the reserve is in (players on the forum, 2020).
    drain(amount: number) {
        const state = this.state
        while (state.bank < amount && !bankIsBroken(state, this.rules)) this.breakBank()
        state.bank = Math.max(0, state.bank - amount)
    }

    // A chain that cannot pay what a sale costs it is bankrupt.
    private charge(player: HydratedFoodChainPlayerState, amount: number) {
        const paid = Math.min(player.cash, amount)
        player.cash -= paid
        if (this.earned) player.earned -= amount
        this.state.bank += paid
        if (paid < amount && !this.bankrupt.includes(player.playerId)) {
            this.bankrupt.push(player.playerId)
        }
    }

    private breakBank() {
        const state = this.state
        state.bankBreaks += 1
        this.broke += 1
        if (state.bankBreaks === 1 && this.rules.reserve) {
            this.reserveOpened = openReserve(state, this.rules)
        }
    }
}
