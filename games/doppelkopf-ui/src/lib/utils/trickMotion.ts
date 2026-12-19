import type { CompletedTrick, HydratedDoppelkopfGameState, TrickPlay } from '@tabletop/doppelkopf'

export type WonTrick = { plays: TrickPlay[]; winnerId: string }

export type ShownTrick = {
    // The trick in play.
    plays: TrickPlay[]
    // The last trick won. It stays on the table, its winning card ringed, until a card is led to
    // the next trick; then its winner takes it.
    won?: WonTrick
}

// The part of a state the trick motion reads: the trick in play and the tricks won so far.
export type TrickTable = {
    readonly trick?: HydratedDoppelkopfGameState['trick']
    readonly tricks: readonly CompletedTrick[]
}

// The won trick still lying on the table: the last one, until a card is led to the next, for a
// player who keeps tricks on the table ("Don't clear tricks"). For everyone else a won trick is
// cleared to its winner's pile once it has been seen, so none lies on the table between changes.
export function trickOnTable(state: TrickTable, keep = true): CompletedTrick | undefined {
    return !keep || state.trick?.plays.length ? undefined : state.tricks.at(-1)
}

function wonTrick(trick: CompletedTrick): WonTrick {
    return { plays: trick.plays, winnerId: trick.winnerId }
}

export function shownTrickOf(state: TrickTable, keep = true): ShownTrick {
    const plays = state.trick?.plays ?? []
    const won = trickOnTable(state, keep)
    return won ? { plays, won: wonTrick(won) } : { plays }
}

// Every card on the table, the won trick's first.
export function cardsOnTable(trick: ShownTrick): TrickPlay[] {
    return [...(trick.won?.plays ?? []), ...trick.plays]
}

export type TrickMotion = {
    // Cards on the table after the change that were not before, including a won trick's last.
    arriving: TrickPlay[]
    // The trick the change completed; it stays on the table.
    completed?: WonTrick
    // The won trick the change took off the table, to its winner's pile.
    taken?: WonTrick
    // The trick the change completed, cleared to its winner's pile once it has been seen, for a
    // player who does not keep tricks on the table.
    cleared?: WonTrick
    // What the table shows while the change plays out: the trick it ends on, with a trick taken
    // or cleared still there until it has gone.
    shown: ShownTrick
}

export function trickMotion(from: TrickTable, to: TrickTable, keep = true): TrickMotion {
    const before = shownTrickOf(from, keep)
    const after = shownTrickOf(to, keep)
    const last = to.tricks.at(-1)
    const completed =
        to.tricks.length === from.tricks.length + 1 && last ? wonTrick(last) : undefined
    const cleared = keep ? undefined : completed
    // While the change plays out, a trick it completes lies on the table until it is cleared.
    const ending: ShownTrick = cleared ? { plays: after.plays, won: cleared } : after
    const beforeIds = new Set(cardsOnTable(before).map((play) => play.cardId))
    const endingIds = new Set(cardsOnTable(ending).map((play) => play.cardId))
    const arriving = cardsOnTable(ending).filter((play) => !beforeIds.has(play.cardId))
    const taken =
        before.won && !before.won.plays.some((play) => endingIds.has(play.cardId))
            ? before.won
            : undefined
    const won = ending.won ?? taken
    return {
        arriving,
        ...(completed ? { completed } : {}),
        ...(taken ? { taken } : {}),
        ...(cleared ? { cleared } : {}),
        shown: { plays: ending.plays, ...(won ? { won } : {}) }
    }
}

// A card's move in a direct step (Undo, history, a correction): to or from the table, from or to
// its winner's pile when the step takes a won trick back or gives it.
export type TrickMove = { play: TrickPlay; pileOf?: string }

// A card a direct step puts in its trick's winner's pile, from the table or from its player's hand.
export type PiledCard = { play: TrickPlay; winnerId: string; fromTable: boolean }

export type DirectTrickStep = {
    // Cards that land on the table.
    arriving: TrickMove[]
    // Cards that go back to their players' hands, from the table or from a pile.
    leaving: TrickMove[]
    // Cards that go to their winner's pile: a won trick the step takes off the table, and a trick
    // it completes, which it clears at once for a player who does not keep tricks.
    piled: PiledCard[]
    shown: ShownTrick
}

// The cards in players' piles: every won trick but the one on the table, by its winner.
function piledCards(state: TrickTable, keep: boolean): Map<string, string> {
    const onTable = trickOnTable(state, keep)
    return new Map(
        state.tricks
            .filter((trick) => trick !== onTable)
            .flatMap((trick) => trick.plays.map((play) => [play.cardId, trick.winnerId] as const))
    )
}

// What a step that is not a played card moves. A card comes onto the table from its hand, or from
// its winner's pile when the step takes a won trick back; cards leave it for their hands, or for
// their winner's pile when the step gives a won trick. The table shows the state the step ends on.
export function directTrickStep(from: TrickTable, to: TrickTable, keep = true): DirectTrickStep {
    const before = cardsOnTable(shownTrickOf(from, keep))
    const shown = shownTrickOf(to, keep)
    const after = cardsOnTable(shown)
    const piledBefore = piledCards(from, keep)
    const piledAfter = piledCards(to, keep)
    const move = (play: TrickPlay): TrickMove => {
        const pile = piledBefore.get(play.cardId)
        return pile === undefined ? { play } : { play, pileOf: pile }
    }
    const beforeIds = new Set(before.map((play) => play.cardId))
    const afterIds = new Set(after.map((play) => play.cardId))
    const unpiled = from.tricks
        .flatMap((trick) => trick.plays)
        .filter((play) => piledBefore.has(play.cardId) && !piledAfter.has(play.cardId))
    const piled = to.tricks.flatMap((trick) =>
        trick.plays
            .filter((play) => piledAfter.has(play.cardId) && !piledBefore.has(play.cardId))
            .map((play) => ({
                play,
                winnerId: trick.winnerId,
                fromTable: beforeIds.has(play.cardId)
            }))
    )
    return {
        arriving: after.filter((play) => !beforeIds.has(play.cardId)).map(move),
        leaving: [...before, ...unpiled]
            .filter((play) => !afterIds.has(play.cardId) && !piledAfter.has(play.cardId))
            .map(move),
        piled,
        shown
    }
}
