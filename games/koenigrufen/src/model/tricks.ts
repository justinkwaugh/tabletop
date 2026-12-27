import * as Type from 'typebox'
import { assert } from '@tabletop/common'
import {
    card,
    CardIdSchema,
    isTrull,
    isTrump,
    Pagat,
    suitOf,
    trumpId,
    type Card
} from '../components/cards.js'
import { Goal, type ContractDefinition } from '../components/contracts.js'

export type TrickPlay = Type.Static<typeof TrickPlay>
export const TrickPlay = Type.Object({
    playerId: Type.String(),
    cardId: CardIdSchema
})

export type Trick = Type.Static<typeof Trick>
export const Trick = Type.Object({
    leaderId: Type.String(),
    plays: Type.Array(TrickPlay)
})

export type CompletedTrick = Type.Static<typeof CompletedTrick>
export const CompletedTrick = Type.Object({
    plays: Type.Array(TrickPlay),
    winnerId: Type.String(),
    // Trischaken with the talon by trick: the talon card shown and given to the winner.
    talonCardId: Type.Optional(CardIdSchema)
})

export const TricksPerHand = 12

// How the contract changes trick play.
export type PlayRules = {
    // Colour games (Farbensolo, Farbendreier) set this false: trumps do not beat the suit led and
    // may not be led while the leader holds a suit card. Without the suit led, a trump must still be
    // played before any other suit, as in other contracts...
    readonly trumpsWin: boolean
    // ...except under ruleset 1, where a colour game held trumps back while suit cards remained.
    readonly trumpWhenVoid: boolean
    // Negative games and Trischaken: beat the highest card so far if possible, and play the Pagat
    // only as your last trump.
    readonly mustBeat: boolean
}

export const OrdinaryPlay: PlayRules = { trumpsWin: true, mustBeat: false, trumpWhenVoid: true }

export function playRules(definition: ContractDefinition, trumpWhenVoid = true): PlayRules {
    return {
        trumpsWin: definition.trumpsWin,
        mustBeat: definition.goal !== Goal.TakePoints,
        trumpWhenVoid
    }
}

// Follow suit; without the suit led, play a trump; only then anything. The contract's rules then
// narrow that.
export function legalPlays(
    hand: readonly string[],
    plays: readonly TrickPlay[],
    rules: PlayRules = OrdinaryPlay
): string[] {
    const options = rules.mustBeat
        ? withoutEarlyPagat(hand, followingOptions(hand, plays, rules))
        : followingOptions(hand, plays, rules)
    const led = plays[0]
    if (!rules.mustBeat || led === undefined) {
        return options
    }
    const best = card(winningPlay(plays, rules.trumpsWin).cardId)
    const beating = options.filter((cardId) =>
        beats(card(cardId), best, card(led.cardId), rules.trumpsWin)
    )
    return beating.length > 0 ? beating : options
}

function followingOptions(
    hand: readonly string[],
    plays: readonly TrickPlay[],
    rules: PlayRules
): string[] {
    const suitCards = hand.filter((cardId) => !isTrump(cardId))
    const led = plays[0]
    if (led === undefined) {
        return !rules.trumpsWin && suitCards.length > 0 ? suitCards : [...hand]
    }
    const ledSuit = suitOf(led.cardId)
    const following = hand.filter((cardId) => suitOf(cardId) === ledSuit)
    if (following.length > 0) {
        return following
    }
    if (!rules.trumpsWin && !rules.trumpWhenVoid) {
        return suitCards.length > 0 ? suitCards : [...hand]
    }
    const trumps = hand.filter(isTrump)
    return trumps.length > 0 ? trumps : [...hand]
}

const PagatId = trumpId(Pagat)

function withoutEarlyPagat(hand: readonly string[], options: string[]): string[] {
    const otherTrumps = hand.some((cardId) => isTrump(cardId) && cardId !== PagatId)
    const rest = options.filter((cardId) => cardId !== PagatId)
    return otherTrumps && rest.length > 0 ? rest : options
}

// The highest trump wins; without trumps, or where trumps do not win, the highest card of the suit
// led. With the Emperor Trick (house rule), a trick that a trump wins goes to the Pagat when Sküs,
// Mond and Pagat are all in it.
export function trickWinner(
    plays: readonly TrickPlay[],
    trumpsWin: boolean,
    emperorTrick = false
): string {
    const winner = winningPlay(plays, trumpsWin)
    if (emperorTrick && isTrump(winner.cardId)) {
        const pagat = plays.find((play) => play.cardId === PagatId)
        if (pagat !== undefined && isEmperorTrick(plays)) {
            return pagat.playerId
        }
    }
    return winner.playerId
}

export function isEmperorTrick(plays: readonly TrickPlay[]): boolean {
    return plays.filter((play) => isTrull(play.cardId)).length === 3
}

// Whether the Emperor Trick decided a completed trick. Beside the Sküs and the Mond, the Pagat can
// win no other way.
export function wonByEmperorTrick({ plays, winnerId }: CompletedTrick): boolean {
    return (
        isEmperorTrick(plays) &&
        plays.some((play) => play.cardId === PagatId && play.playerId === winnerId)
    )
}

function winningPlay(plays: readonly TrickPlay[], trumpsWin: boolean): TrickPlay {
    const led = plays[0]
    assert(led !== undefined, 'An empty trick has no winner')
    const ledCard = card(led.cardId)
    let winner = led
    for (const play of plays.slice(1)) {
        if (beats(card(play.cardId), card(winner.cardId), ledCard, trumpsWin)) {
            winner = play
        }
    }
    return winner
}

function beats(challenger: Card, best: Card, led: Card, trumpsWin: boolean): boolean {
    if (challenger.kind === 'trump') {
        if (best.kind === 'trump') {
            return challenger.number > best.number
        }
        return trumpsWin || led.kind === 'trump'
    }
    if (best.kind === 'trump') {
        return false
    }
    return challenger.suit === best.suit && challenger.strength > best.strength
}
