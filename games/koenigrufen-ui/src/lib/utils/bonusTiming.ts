import {
    Birds,
    Bonus,
    BonusScope,
    announcedWorth,
    Bonuses,
    TricksPerHand,
    type AnnouncedBonus,
    type ContractDefinition,
    type Side
} from '@tabletop/koenigrufen'
import { bonusName } from './announcementText.js'

// What a player is about to decide on, for warning them when a card's timing scores a bonus.
export type TimingSituation = {
    readonly definition: ContractDefinition
    // The player's cards, before playing to the trick in play.
    readonly hand: readonly string[]
    // The cards of `hand` the player may play now.
    readonly playable: readonly string[]
    // How many tricks are complete: 0 while the first is played.
    readonly tricksDone: number
    readonly side: Side
    // The called King, when the player holds it and it scores King ultimo.
    readonly calledKing?: string
    readonly announced: readonly AnnouncedBonus[]
}

// A card whose play now decides a bonus, and why: one entry per card, its reasons in one text.
export type TimingWarning = { readonly cardId: string; readonly text: string }

const LastTrick = TricksPerHand - 1

const TrickNames = ['last', 'second-last', 'third-last', 'fourth-last'] as const

// Bird and King ultimo bonuses turn on which trick a card is played to (playtest): a bird played
// in its trick tries for it, scoring if the trick is won and costing if not, announced or silent;
// and with two cards left, playing the other card keeps the Pagat or the called King for the last
// trick. Only contracts that score these bonuses warn, and not once a Valat is announced, which
// replaces them, nor for a bonus only the other side announced, which a silent try cannot score.
// Only a card the player may play is warned about, and only when there is a choice to make.
export function timingWarnings(situation: TimingSituation): TimingWarning[] {
    const { definition, hand, playable, tricksDone } = situation
    if (definition.bonuses !== BonusScope.All || playable.length < 2) {
        return []
    }
    if (situation.announced.some((entry) => entry.bonus === Bonus.Valat)) {
        return []
    }
    const warnings: TimingWarning[] = []
    for (const bonus of [Bonus.Quapil, Bonus.Kakadu, Bonus.Uhu, Bonus.Pagat]) {
        const bird = Birds[bonus]
        if (bird === undefined || !hand.includes(bird.cardId)) {
            continue
        }
        const stake = stakeOf(situation, bonus)
        if (stake === undefined) {
            continue
        }
        const name = bonusName(bonus)
        const trick = TrickNames[LastTrick - bird.trick]
        if (tricksDone === bird.trick) {
            warnings.push({
                cardId: bird.cardId,
                text: `Played now, in the ${trick} trick, the ${name} ${stake}`
            })
        } else if (bird.trick === LastTrick && hand.length === 2) {
            for (const cardId of hand.filter((other) => other !== bird.cardId)) {
                warnings.push({
                    cardId,
                    text: `Keeps the ${name} for the last trick, where it ${stake}`
                })
            }
        }
    }
    const king = situation.calledKing
    if (king !== undefined && hand.includes(king) && hand.length === 2) {
        const stake = stakeOf(situation, Bonus.KingUltimo)
        if (stake !== undefined) {
            for (const cardId of hand.filter((other) => other !== king)) {
                warnings.push({
                    cardId,
                    text: `Keeps the called King for the last trick, where King ultimo ${stake.replace('it takes', 'your side takes')}`
                })
            }
        }
    }
    return byCard(warnings.filter((warning) => playable.includes(warning.cardId)))
}

// A card warned about twice, such as the Uhu in its trick beside the Pagat, gets one entry.
function byCard(warnings: readonly TimingWarning[]): TimingWarning[] {
    const texts = new Map<string, string[]>()
    for (const { cardId, text } of warnings) {
        texts.set(cardId, [...(texts.get(cardId) ?? []), text])
    }
    return [...texts].map(([cardId, reasons]) => ({ cardId, text: reasons.join(' ') }))
}

// "scores 2 if it takes the trick, and costs 2 if not", at the value it would count for.
function stakeOf(situation: TimingSituation, bonus: Bonus): string | undefined {
    const entries = situation.announced.filter((entry) => entry.bonus === bonus)
    const mine = entries.find((entry) => entry.side === situation.side)
    if (entries.length > 0 && mine === undefined) {
        return undefined
    }
    const factor = situation.definition.bonusesDoubled ? 2 : 1
    const value = mine
        ? announcedWorth(bonus) * factor * 2 ** mine.doubles
        : (Bonuses[bonus].silent ?? 0) * factor
    if (value === 0) {
        return undefined
    }
    const said = mine ? ' (announced)' : ''
    return `scores ${value}${said} if it takes the trick, and costs ${value} if not.`
}
