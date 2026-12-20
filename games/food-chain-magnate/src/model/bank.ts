import { MilestoneId } from '../components/milestones.js'
import { Module } from '../components/modules.js'
import { CASH_FOR_RESERVE_PEEK } from '../components/setup.js'
import { uses, type Rules } from '../definition/gameConfig.js'
import type { HydratedFoodChainGameState } from './gameState.js'
import { reachMilestone } from './milestones.js'
import type { HydratedFoodChainPlayerState } from './playerState.js'
import { reserveOutcome, type ReserveOutcome } from './reserve.js'

// The game ends at the dinnertime in or after which the bank has run dry for the last time.
export function breaksToEnd(rules: Rules): number {
    return rules.reserve ? 2 : 1
}

export function bankIsBroken(state: HydratedFoodChainGameState, rules: Rules): boolean {
    return state.bankBreaks >= breaksToEnd(rules)
}

export function openReserve(state: HydratedFoodChainGameState, rules: Rules): ReserveOutcome {
    const cards = state.players
        .flatMap((player) => (player.reserve !== undefined ? [player.reserve] : []))
        .sort((a, b) => a - b)
    const setsPrice = uses(rules, Module.ReservePrices)
    state.reserve = { cards, setsPrice, round: state.round() }
    const outcome = reserveOutcome(state.reserve)
    state.bank += outcome.added
    for (const player of state.players) {
        player.reserve = undefined
        player.reservesSeen = undefined
    }
    return outcome
}

// Pays chains from the bank and takes what they owe it, noting when the bank runs dry.
export class Till {
    broke = 0
    reserveOpened?: ReserveOutcome
    // What each chain still owes the bank for what it sold below cost.
    private readonly owed = new Map<string, number>()
    // What each chain has made here, less what its sales below cost took from it.
    private readonly earned = new Map<string, number>()

    constructor(
        private readonly state: HydratedFoodChainGameState,
        private readonly rules: Rules
    ) {}

    // Money a chain makes comes from the bank, and money it loses on a price below nothing goes
    // to the bank.
    settle(player: HydratedFoodChainPlayerState, amount: number) {
        if (amount > 0) this.pay(player, amount)
        if (amount < 0) this.charge(player, -amount)
    }

    // A chain is bankrupt when the whole of a dinnertime leaves it owing, as the players count it
    // on the forum (2016) and another published implementation does: what it makes later in the
    // same dinnertime pays its debt first.
    get bankrupt(): string[] {
        return [...this.owed].filter(([, debt]) => debt > 0).map(([playerId]) => playerId)
    }

    earningsOf(playerId: string): number {
        return this.earned.get(playerId) ?? 0
    }

    private earn(playerId: string, amount: number) {
        this.earned.set(playerId, this.earningsOf(playerId) + amount)
    }

    // After the last break the bank pays what it owes all the same.
    private pay(player: HydratedFoodChainPlayerState, amount: number) {
        const state = this.state
        const debt = this.owed.get(player.playerId) ?? 0
        const repaid = Math.min(debt, amount)
        if (repaid > 0) this.owed.set(player.playerId, debt - repaid)
        const due = amount - repaid
        while (state.bank < due && !bankIsBroken(state, this.rules)) this.breakBank()
        state.bank = Math.max(0, state.bank - due)
        player.cash += due
        this.earn(player.playerId, amount)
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

    // A chain that cannot pay what a sale costs it owes the rest.
    private charge(player: HydratedFoodChainPlayerState, amount: number) {
        const paid = Math.min(player.cash, amount)
        player.cash -= paid
        this.earn(player.playerId, -amount)
        this.state.bank += paid
        if (paid < amount) {
            this.owed.set(player.playerId, (this.owed.get(player.playerId) ?? 0) + amount - paid)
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
