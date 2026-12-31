import { assertExists } from '@tabletop/common'
import * as Type from 'typebox'
import { SuitCategory } from '../components/cards.js'
import { StockUse, type ContractDefinition, type PoolRates } from '../components/contracts.js'

export const PinnarPerBet = 8

export enum Outcome {
    Won = 'won',
    // One trick short, or in misär one trick taken.
    Simple = 'simple',
    // Two or more tricks short, or in misär two or more taken.
    Codille = 'codille'
}

export const OutcomeSchema = Type.Enum(Outcome)

export function outcomeOf(definition: ContractDefinition, declarerTricks: number): Outcome {
    const shortfall =
        definition.kind === 'suit' ? definition.tricks - declarerTricks : declarerTricks
    if (shortfall <= 0) {
        return Outcome.Won
    }
    return shortfall === 1 ? Outcome.Simple : Outcome.Codille
}

// Whether the tricks still to play can no longer change what the hand pays.
export function isOutcomeSettled(
    definition: ContractDefinition,
    declarerTricks: number,
    tricksLeft: number
): boolean {
    if (tricksLeft === 0) {
        return true
    }
    if (definition.kind === 'misar') {
        return outcomeOf(definition, declarerTricks) === Outcome.Codille
    }
    const best = outcomeOf(definition, declarerTricks + tricksLeft)
    return outcomeOf(definition, declarerTricks) === Outcome.Won || best === Outcome.Codille
}

// The pinnar each opponent pays a winning declarer, or a losing declarer pays each opponent; the
// same for a win, a simple loss and a codille.
export function pinnarRate(definition: ContractDefinition, category: SuitCategory): number {
    return definition.kind === 'misar' ? definition.pinnar : definition.pinnar[category]
}

export type Settlement = Type.Static<typeof Settlement>
export const Settlement = Type.Object({
    outcome: OutcomeSchema,
    // Betar the declarer takes from the pool, or pays into it when negative.
    poolBetar: Type.Integer(),
    // Pinnar each opponent pays the declarer, or the declarer pays each opponent when negative.
    pinnarPerOpponent: Type.Integer()
})

export function settle(
    definition: ContractDefinition,
    outcome: Outcome,
    category: SuitCategory,
    afterSecondExchange: boolean
): Settlement {
    const rates = poolRates(definition, afterSecondExchange)
    const rate = pinnarRate(definition, category)
    switch (outcome) {
        case Outcome.Won:
            return { outcome, poolBetar: rates.won, pinnarPerOpponent: rate }
        case Outcome.Simple:
            return { outcome, poolBetar: paid(rates.lost), pinnarPerOpponent: paid(rate) }
        case Outcome.Codille:
            return { outcome, poolBetar: paid(rates.codille), pinnarPerOpponent: paid(rate) }
    }
}

// A loser's payment as a negative amount; a rate of 0 stays 0 rather than -0.
function paid(amount: number): number {
    return amount === 0 ? 0 : -amount
}

function poolRates(definition: ContractDefinition, afterSecondExchange: boolean): PoolRates {
    if (!afterSecondExchange) {
        return definition.pool
    }
    const rates = definition.secondExchangePool
    if (rates === undefined) {
        throw Error(`${definition.contract} has no second exchange`)
    }
    return rates
}

// Pagat: surrendering after an exchange costs a simple loss; a contract the declarer does not
// exchange in can only be surrendered for a codille.
export function surrenderOutcome(definition: ContractDefinition): Outcome {
    return definition.stock === StockUse.OpponentsOnly ? Outcome.Codille : Outcome.Simple
}

// The pool's betar shared out after the last deal: a third each, in pinnar, rounded down. The odd
// pinnar go to the lowest balance (Pagat), unless the Sydgöken club's rule applies because they
// would lift that player out of last place: then two odd pinnar go one each to the two lowest, and
// one odd pinne, when two players tie for lowest, goes to the third. Ties are ordered by turn.
export function poolShares(
    poolBetar: number,
    balances: readonly { playerId: string; balance: number }[]
): Record<string, number> {
    const pinnar = poolBetar * PinnarPerBet
    const share = Math.floor(pinnar / balances.length)
    const shares: Record<string, number> = Object.fromEntries(
        balances.map(({ playerId }) => [playerId, share])
    )
    for (const playerId of oddPinnarRecipients(pinnar - share * balances.length, balances)) {
        shares[playerId] = (shares[playerId] ?? 0) + 1
    }
    return shares
}

// One entry per odd pinne.
function oddPinnarRecipients(
    odd: number,
    balances: readonly { playerId: string; balance: number }[]
): string[] {
    if (odd === 0) {
        return []
    }
    const [last, secondLast, first] = balances
        .map((entry, seat) => ({ ...entry, seat }))
        .sort((a, b) => a.balance - b.balance || a.seat - b.seat)
    assertExists(last, 'The pool is shared among three')
    assertExists(secondLast, 'The pool is shared among three')
    assertExists(first, 'The pool is shared among three')
    const liftsLast = last.balance + odd > secondLast.balance
    if (!liftsLast) {
        return Array.from({ length: odd }, () => last.playerId)
    }
    return odd === 2 ? [last.playerId, secondLast.playerId] : [first.playerId]
}
