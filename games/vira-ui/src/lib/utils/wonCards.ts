import { trickOnTable, type TrickTable } from './trickMotion.js'

// The tricks lying face down in a player's pile: their won tricks, but for one still on the table.
// `keep`: the viewer keeps won tricks on the table until the next lead (see trickOnTable).
export function wonTrickCount(table: TrickTable, playerId: string, keep = true): number {
    const onTable = trickOnTable(table, keep)
    return table.tricks.filter((trick) => trick.winnerId === playerId && trick !== onTable).length
}
