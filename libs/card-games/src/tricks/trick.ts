import { assert, assertExists } from '@tabletop/common'
import * as Type from 'typebox'

// What every Contribution holds. A title adds its Card, its Cards or a declared value.
export type Contribution = { playerId: string }

export type CardContribution = Contribution & { cardId: string }

export type Trick<Added extends Contribution = CardContribution> = {
    leaderId: string
    plays: Added[]
}

export type CompletedTrick<Added extends Contribution = CardContribution> = {
    plays: Added[]
    winnerId: string
}

// The part of a title's Game State that trick play reads and writes.
export type TrickTable<Added extends Contribution = CardContribution> = {
    trick?: Trick<Added>
    tricks: CompletedTrick<Added>[]
}

export function cardContributionSchema<CardId extends Type.TSchema>(cardId: CardId) {
    return Type.Object({ playerId: Type.String(), cardId })
}

export function trickSchema<Added extends Type.TSchema>(contribution: Added) {
    return Type.Object({ leaderId: Type.String(), plays: Type.Array(contribution) })
}

export function completedTrickSchema<Added extends Type.TSchema>(contribution: Added) {
    return Type.Object({ plays: Type.Array(contribution), winnerId: Type.String() })
}

export function startTrick<Added extends Contribution>(table: TrickTable<Added>, leaderId: string) {
    table.trick = { leaderId, plays: [] }
}

export function currentTrick<Added extends Contribution>(table: TrickTable<Added>): Trick<Added> {
    assertExists(table.trick, 'No trick is in play')
    return table.trick
}

export function nextContributor<Added extends Contribution>(
    { leaderId, plays }: Trick<Added>,
    nextSeat: (playerId: string) => string
): string {
    const last = plays.at(-1)
    return last === undefined ? leaderId : nextSeat(last.playerId)
}

// Adds a Contribution and, once the Trick holds `size` of them, moves it to the completed ones.
// It starts no new Trick: who leads next, and whether anyone does, is the title's to say.
export function addToTrick<Added extends Contribution>(
    table: TrickTable<Added>,
    contribution: Added,
    {
        size,
        winnerOf
    }: { readonly size: number; readonly winnerOf: (plays: readonly Added[]) => string }
): CompletedTrick<Added> | undefined {
    const { plays } = currentTrick(table)
    assert(plays.length < size, 'The trick is already complete')
    plays.push(contribution)
    if (plays.length < size) {
        return undefined
    }
    const completed = { plays, winnerId: winnerOf(plays) }
    table.tricks.push(completed)
    table.trick = undefined
    return completed
}

// The Trick just completed, until someone contributes to the next.
export function trickJustWon<Won>({
    trick,
    tricks
}: {
    readonly trick?: Trick<Contribution>
    readonly tricks: readonly Won[]
}): Won | undefined {
    return trick === undefined || trick.plays.length === 0 ? tricks.at(-1) : undefined
}

export function tricksWonBy<Won extends { winnerId: string }>(
    tricks: readonly Won[],
    playerIds: readonly string[]
): Won[] {
    return tricks.filter(({ winnerId }) => playerIds.includes(winnerId))
}

export function cardsInTricks(tricks: readonly { readonly plays: readonly CardContribution[] }[]) {
    return tricks.flatMap(({ plays }) => plays.map(({ cardId }) => cardId))
}
