import { assert, assertExists } from '@tabletop/common'
import * as Type from 'typebox'

export type CardPlay = { playerId: string; cardId: string }

export type Trick<Play extends { playerId: string } = CardPlay> = {
    leaderId: string
    plays: Play[]
}

export type CompletedTrick<Play extends { playerId: string } = CardPlay> = {
    plays: Play[]
    winnerId: string
}

// The part of a title's Game State that trick play reads and writes.
export type TrickTable<Play extends { playerId: string } = CardPlay> = {
    trick?: Trick<Play>
    tricks: CompletedTrick<Play>[]
}

export function cardPlaySchema<CardId extends Type.TSchema>(cardId: CardId) {
    return Type.Object({ playerId: Type.String(), cardId })
}

export function trickSchema<Play extends Type.TSchema>(play: Play) {
    return Type.Object({ leaderId: Type.String(), plays: Type.Array(play) })
}

export function completedTrickSchema<Play extends Type.TSchema>(play: Play) {
    return Type.Object({ plays: Type.Array(play), winnerId: Type.String() })
}

export function startTrick<Play extends { playerId: string }>(
    table: TrickTable<Play>,
    leaderId: string
) {
    table.trick = { leaderId, plays: [] }
}

export function currentTrick<Play extends { playerId: string }>(
    table: TrickTable<Play>
): Trick<Play> {
    assertExists(table.trick, 'No trick is in play')
    return table.trick
}

export function nextContributor<Play extends { playerId: string }>(
    { leaderId, plays }: Trick<Play>,
    nextSeat: (playerId: string) => string
): string {
    const last = plays.at(-1)
    return last === undefined ? leaderId : nextSeat(last.playerId)
}

// Adds a Contribution and, once the Trick holds `size` of them, moves it to the completed ones.
// It starts no new Trick: who leads next, and whether anyone does, is the title's to say.
export function addToTrick<Play extends { playerId: string }>(
    table: TrickTable<Play>,
    play: Play,
    {
        size,
        winnerOf
    }: { readonly size: number; readonly winnerOf: (plays: readonly Play[]) => string }
): CompletedTrick<Play> | undefined {
    const { plays } = currentTrick(table)
    assert(plays.length < size, 'The trick is already complete')
    plays.push(play)
    if (plays.length < size) {
        return undefined
    }
    const completed = { plays, winnerId: winnerOf(plays) }
    table.tricks.push(completed)
    table.trick = undefined
    return completed
}

// The Trick just completed, until someone contributes to the next.
export function trickJustWon<Play extends { playerId: string }>({
    trick,
    tricks
}: TrickTable<Play>): CompletedTrick<Play> | undefined {
    return trick === undefined || trick.plays.length === 0 ? tricks.at(-1) : undefined
}

export function tricksWonBy<Won extends CompletedTrick>(
    tricks: readonly Won[],
    playerIds: readonly string[]
): Won[] {
    return tricks.filter(({ winnerId }) => playerIds.includes(winnerId))
}

export function cardsInTricks(tricks: readonly { readonly plays: readonly CardPlay[] }[]) {
    return tricks.flatMap(({ plays }) => plays.map(({ cardId }) => cardId))
}
