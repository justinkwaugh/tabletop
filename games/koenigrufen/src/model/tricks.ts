import {
    beatIfAble,
    cardContributionSchema,
    completedTrickSchema,
    followSuit,
    ifAble,
    legalCards,
    onLead,
    rankingBy,
    trickSchema,
    whenVoid,
    winningContribution,
    type PlayRule,
    type Ranking
} from '@tabletop/card-games'
import * as Type from 'typebox'
import { card, CardIdSchema, isTrull, isTrump, Pagat, trumpId } from '../components/cards.js'
import { Goal, type ContractDefinition } from '../components/contracts.js'

export type TrickPlay = Type.Static<typeof TrickPlay>
export const TrickPlay = cardContributionSchema(CardIdSchema)

export type Trick = Type.Static<typeof Trick>
export const Trick = trickSchema(TrickPlay)

export type CompletedTrick = Type.Static<typeof CompletedTrick>
export const CompletedTrick = Type.Object({
    ...completedTrickSchema(TrickPlay).properties,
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

const PagatId = trumpId(Pagat)
const isSuitCard = (cardId: string) => !isTrump(cardId)

const keepPagatForLast: PlayRule = (allowed, situation) =>
    situation.hand.some((cardId) => isTrump(cardId) && cardId !== PagatId)
        ? ifAble((cardId) => cardId !== PagatId)(allowed, situation)
        : allowed

// Follow suit; without the suit led, play a trump; only then anything. The contract's rules then
// narrow that.
export function legalPlays(
    hand: readonly string[],
    plays: readonly TrickPlay[],
    { trumpsWin, trumpWhenVoid, mustBeat }: PlayRules = OrdinaryPlay
): string[] {
    const holdsTrumpsBack = !trumpsWin && !trumpWhenVoid
    return legalCards({ hand, plays, ranking: rankingWhere(trumpsWin) }, [
        ...(trumpsWin ? [] : [onLead(ifAble(isSuitCard))]),
        followSuit,
        whenVoid(ifAble(holdsTrumpsBack ? isSuitCard : isTrump)),
        ...(mustBeat ? [keepPagatForLast, beatIfAble] : [])
    ])
}

const TrumpSuit = 'trump'

function rankingWhere(trumpsWin: boolean): Ranking {
    return rankingBy({
        suitOf: (cardId) => card(cardId).suit,
        strength: (cardId) => {
            const found = card(cardId)
            return found.kind === 'trump' ? found.number : found.strength
        },
        trump: trumpsWin ? TrumpSuit : undefined
    })
}

// The highest trump wins; without trumps, or where trumps do not win, the highest card of the suit
// led. With the Emperor Trick (house rule), a trick that a trump wins goes to the Pagat when Sküs,
// Mond and Pagat are all in it.
export function trickWinner(
    plays: readonly TrickPlay[],
    trumpsWin: boolean,
    emperorTrick = false
): string {
    const winner = winningContribution(plays, rankingWhere(trumpsWin))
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
