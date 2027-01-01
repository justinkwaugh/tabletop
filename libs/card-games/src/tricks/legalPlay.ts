import { ledSuit, winningContribution, type Ranking } from './ranking.js'
import type { CardContribution } from './trick.js'

export type PlaySituation = {
    readonly hand: readonly string[]
    readonly plays: readonly CardContribution[]
    readonly ranking: Ranking
}

// One rule of legal play: which of the Cards still allowed it leaves.
export type PlayRule = (allowed: readonly string[], situation: PlaySituation) => readonly string[]

// Applies the rules in order, each to what the ones before it left of the Hand.
export function legalCards(situation: PlaySituation, rules: readonly PlayRule[]): string[] {
    return [
        ...rules.reduce<readonly string[]>(
            (allowed, rule) => rule(allowed, situation),
            situation.hand
        )
    ]
}

// An obligation that binds only a player who can meet it.
export function ifAble(wanted: (cardId: string, situation: PlaySituation) => boolean): PlayRule {
    return (allowed, situation) => {
        const meeting = allowed.filter((cardId) => wanted(cardId, situation))
        return meeting.length > 0 ? meeting : allowed
    }
}

export function onLead(rule: PlayRule): PlayRule {
    return (allowed, situation) =>
        situation.plays.length === 0 ? rule(allowed, situation) : allowed
}

export const followSuit: PlayRule = ifAble(follows)

// For a player who holds no Card of the suit led.
export function whenVoid(rule: PlayRule): PlayRule {
    return (allowed, situation) =>
        ledSuit(situation.plays, situation.ranking) === undefined ||
        situation.hand.some((cardId) => follows(cardId, situation))
            ? allowed
            : rule(allowed, situation)
}

export const beatIfAble: PlayRule = ifAble(
    (cardId, { plays, ranking }) =>
        plays.length > 0 && ranking.beats(cardId, winningContribution(plays, ranking).cardId)
)

export function follows(
    cardId: string,
    { plays, ranking }: Pick<PlaySituation, 'plays' | 'ranking'>
): boolean {
    const led = ledSuit(plays, ranking)
    return led !== undefined && ranking.suitOf(cardId) === led
}
