import type { TrickTable } from '@tabletop/card-games'
import { trickOnTable, type WonCount } from '@tabletop/card-games-ui'
import { Goal, TalonSize, type CompletedTrick } from '@tabletop/koenigrufen'
import {
    defenderCollector,
    talonGoesToDefenders,
    talonViewOf,
    type TalonTable
} from './talonView.js'

export type WonCardsTable = Omit<TalonTable, 'tricks'> &
    Omit<TrickTable, 'tricks'> & {
        tricks: CompletedTrick[]
        getPlayerState(playerId: string): {
            readonly discardCount: number
            readonly shownDiscards: readonly string[]
        }
    }

// What a seat shows beside its pile: its tricks in the contracts decided by tricks, otherwise the
// cards in it.
export function wonPile(table: WonCardsTable, playerId: string, keep = true): WonCount {
    if (table.contract && table.contractDefinition().goal === Goal.TakeTricks) {
        const count = clearedTricks(table, keep).filter(
            (trick) => trick.winnerId === playerId
        ).length
        return { count, unit: 'trick', stacked: count > 1 }
    }
    const count = wonCardCount(table, playerId, keep)
    return { count, unit: 'card', stacked: count > table.turnManager.turnOrder.length }
}

function clearedTricks(table: WonCardsTable, keep: boolean): CompletedTrick[] {
    const onTable = trickOnTable(table, keep)
    return table.tricks.filter((trick) => trick !== onTable)
}

// The cards lying face down in a player's capture pile: won tricks with any talon card given for
// them (the last trick once it has left the table), the declarer's cards laid away face down, and
// the talon cards the defenders' collector gathered. Face-up cards are public,
// so they do not count.
// `keep`: the viewer keeps won tricks on the table until the next lead (see trickOnTable).
export function wonCardCount(table: WonCardsTable, playerId: string, keep = true): number {
    return (
        trickCards(table, playerId, keep) +
        faceDownDiscards(table, playerId) +
        gatheredTalonCards(table, playerId)
    )
}

function trickCards(table: WonCardsTable, playerId: string, keep: boolean): number {
    const onTable = trickOnTable(table, keep)
    return table.tricks
        .filter((trick) => trick.winnerId === playerId)
        .reduce(
            (count, trick) =>
                count +
                (trick === onTable ? 0 : trick.plays.length) +
                (trick.talonCardId === undefined ? 0 : 1),
            0
        )
}

function faceDownDiscards(table: WonCardsTable, playerId: string): number {
    if (table.contract?.declarerId !== playerId) {
        return 0
    }
    const { discardCount, shownDiscards } = table.getPlayerState(playerId)
    return discardCount - shownDiscards.length
}

function gatheredTalonCards(table: WonCardsTable, playerId: string): number {
    if (
        defenderCollector(table) !== playerId ||
        !talonGoesToDefenders(table) ||
        talonViewOf(table).kind !== 'gone'
    ) {
        return 0
    }
    if (table.rejectedTalonHalf) {
        return table.rejectedTalonHalf.length
    }
    return table.contractDefinition().talonCards === 0 ? TalonSize : 0
}
