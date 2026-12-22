import { isClubQueen, isFox, type Side } from '@tabletop/doppelkopf'
import { trickOnTable, type TrickTable } from './trickMotion.js'

// The cards lying face down in a player's pile: every trick they won, the last once it has left
// the table. `keep`: the viewer keeps won tricks on the table until the next lead.
export function wonCardCount(table: TrickTable, playerId: string, keep = true): number {
    const onTable = trickOnTable(table, keep)
    return table.tricks
        .filter((trick) => trick.winnerId === playerId && trick !== onTable)
        .reduce((count, trick) => count + trick.plays.length, 0)
}

// A fox caught from the other side, or one whose side the viewer cannot tell yet.
export type CaughtFox = 'opposing' | 'unknown'

// The foxes (Aces of Diamonds) in a player's pile that another player led or played into their
// tricks: each from the other side, or of a side not yet known. A partner's fox is no catch.
export function caughtFoxes(
    table: TrickTable,
    playerId: string,
    sideOf: (playerId: string) => Side | undefined,
    keep = true
): CaughtFox[] {
    const onTable = trickOnTable(table, keep)
    return table.tricks
        .filter((trick) => trick.winnerId === playerId && trick !== onTable)
        .flatMap((trick) => trick.plays)
        .filter((play) => isFox(play.cardId) && play.playerId !== playerId)
        .flatMap((play): CaughtFox[] => {
            const catcher = sideOf(playerId)
            const owner = sideOf(play.playerId)
            if (catcher === undefined || owner === undefined) {
                return ['unknown']
            }
            return catcher === owner ? [] : ['opposing']
        })
}

// A silent Hochzeit is a solo, so its foxes score nothing. Everyone knows it once one player has
// played both Queens of Clubs; its holder knows it from the deal.
export function silentHochzeitKnown(
    table: TrickTable,
    viewerId: string | undefined,
    viewerHand: readonly string[]
): boolean {
    const queenPlayers = [
        ...table.tricks.flatMap((trick) => trick.plays),
        ...(table.trick?.plays ?? [])
    ]
        .filter((play) => isClubQueen(play.cardId))
        .map((play) => play.playerId)
    if (queenPlayers.length === 2 && queenPlayers[0] === queenPlayers[1]) {
        return true
    }
    if (viewerId === undefined) {
        return false
    }
    const played = queenPlayers.filter((playerId) => playerId === viewerId).length
    return played + viewerHand.filter(isClubQueen).length === 2
}
