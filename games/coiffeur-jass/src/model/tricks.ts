import {
    cardContributionSchema,
    completedTrickSchema,
    follows,
    followSuit,
    legalCards,
    rankingBy,
    trickSchema,
    winningContribution,
    type PlayRule,
    type Ranking
} from '@tabletop/card-games'
import * as Type from 'typebox'
import {
    CardIdSchema,
    isPuur,
    isTrump,
    strength,
    suitOf,
    trumpOf,
    type TrickRule
} from '../components/cards.js'

export type TrickPlay = Type.Static<typeof TrickPlay>
export const TrickPlay = cardContributionSchema(CardIdSchema)

export type Trick = Type.Static<typeof Trick>
export const Trick = trickSchema(TrickPlay)

export type CompletedTrick = Type.Static<typeof CompletedTrick>
export const CompletedTrick = completedTrickSchema(TrickPlay)

export const TricksPerHand = 12

export function legalPlays(
    hand: readonly string[],
    plays: readonly TrickPlay[],
    rule: TrickRule
): string[] {
    const [led] = plays
    if (led === undefined) {
        return [...hand]
    }
    return legalCards({ hand, plays, ranking: rankingUnder(rule) }, playRules(led.cardId, rule))
}

export function trickWinner(plays: readonly TrickPlay[], rule: TrickRule): string {
    return winningContribution(plays, rankingUnder(rule)).playerId
}

function rankingUnder(rule: TrickRule): Ranking {
    return rankingBy({
        suitOf,
        strength: (cardId) => strength(cardId, rule),
        trump: trumpOf(rule)
    })
}

function playRules(ledCardId: string, rule: TrickRule): PlayRule[] {
    if (trumpOf(rule) === undefined) {
        return [followSuit]
    }
    return isTrump(ledCardId, rule)
        ? [neverForcePuur(rule)]
        : [followOrTrump(rule), neverUndertrump(rule)]
}

// Pagat: the Puur is never forced.
function neverForcePuur(rule: TrickRule): PlayRule {
    return (allowed, situation) =>
        situation.hand.some((cardId) => follows(cardId, situation) && !isPuur(cardId, rule))
            ? followSuit(allowed, situation)
            : allowed
}

// Pagat: a player may trump instead of following.
function followOrTrump(rule: TrickRule): PlayRule {
    return (allowed, situation) =>
        situation.hand.some((cardId) => follows(cardId, situation))
            ? allowed.filter((cardId) => follows(cardId, situation) || isTrump(cardId, rule))
            : allowed
}

// Pagat: nobody may undertrump the trick unless they hold nothing but trumps.
function neverUndertrump(rule: TrickRule): PlayRule {
    return (allowed, { hand, plays, ranking }) => {
        if (hand.every((cardId) => isTrump(cardId, rule))) {
            return allowed
        }
        const best = winningContribution(plays, ranking).cardId
        return allowed.filter((cardId) => !isTrump(cardId, rule) || ranking.beats(cardId, best))
    }
}
