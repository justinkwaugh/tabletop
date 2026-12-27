import * as Type from 'typebox'
import { cardPoints, isKing, isTrull, Mond, Skus, trumpId } from '../components/cards.js'
import type { TrullRules } from '../definition/config.js'
import { BonusScope, type ContractDefinition } from '../components/contracts.js'
import {
    announcedWorth,
    Birds,
    Bonus,
    Bonuses,
    BonusOrder,
    BonusSchema,
    isPlayedAtTable,
    MaxDoubles,
    SackPoints,
    Side,
    SideSchema,
    type Announcements
} from './announcements.js'
import type { CompletedTrick } from './tricks.js'

const SkusId = trumpId(Skus)
const MondId = trumpId(Mond)

export type BonusResult = Type.Static<typeof BonusResult>
export const BonusResult = Type.Object({
    bonus: BonusSchema,
    side: SideSchema,
    announced: Type.Boolean(),
    doubles: Type.Integer({ minimum: 0, maximum: MaxDoubles }),
    made: Type.Boolean(),
    // What each player of the other side pays `side` (negative: is paid by it), as for the game.
    points: Type.Integer()
})

export type BonusHand = {
    readonly definition: ContractDefinition
    readonly announcements: Announcements
    readonly tricks: readonly CompletedTrick[]
    readonly sideOf: (playerId: string) => Side
    // Each side's tricks with its share of the talon.
    readonly cards: Readonly<Record<Side, readonly string[]>>
    // The called King, in a king-calling contract.
    readonly isCalledKing?: (cardId: string, playerId: string) => boolean
    // Whether announced bonuses count beside a Valat (ruleset 2), or the Valat replaces them too
    // (ruleset 1). Counted unless said otherwise.
    readonly announcedBesideValat?: boolean
    readonly trull?: TrullRules
}

export type BonusScoring = {
    results: BonusResult[]
    // A Valat, announced or made, replaces the game; beside it only announced bonuses count.
    valat: boolean
}

// Bonuses score for or against the side that went for them. Announced, each is won or lost at its
// announced value; silent, the Trull, Four Kings and Valat score for the side that took them, and a
// bird or the called King played to its trick wins or loses for its side. Each Kontra doubles, and
// Solo contracts double all but Valat. The colour games score only Valat and Four Kings. Mondfang
// and Sküsfang (house rules, table options) are silent only and score for the capturing side.
// A Valat, announced or made silently, replaces the game, and beside it only announced bonuses
// count, each won or lost on its own: a failed Valat does not lose them (Upper Austrian tournament
// rules, Tarockcup 2023, by user ruling).
export function scoreBonuses(hand: BonusHand): BonusScoring {
    const { definition } = hand
    if (definition.bonuses === BonusScope.None) {
        return { results: [], valat: false }
    }
    const valat = scoreValat(hand)
    if (valat.length > 0 && hand.announcedBesideValat === false) {
        return { results: valat, valat: true }
    }
    const others = otherBonuses(hand, valat.length === 0)
    return { results: [...valat, ...others], valat: valat.length > 0 }
}

// Every bonus but Valat: announced ones always, silent ones only when `silentCount`.
function otherBonuses(hand: BonusHand, silentCount: boolean): BonusResult[] {
    const { definition, announcements } = hand
    const factor = definition.bonusesDoubled ? 2 : 1
    const results: BonusResult[] = []
    for (const bonus of BonusOrder) {
        if (
            bonus === Bonus.Valat ||
            (definition.bonuses === BonusScope.ValatAndFourKings && bonus !== Bonus.FourKings) ||
            !isPlayedAtTable(bonus, hand.trull)
        ) {
            continue
        }
        const value = Bonuses[bonus]
        const announced = announcements.bonuses.filter((entry) => entry.bonus === bonus)
        for (const entry of announced) {
            const made = achieved(hand, bonus, entry.side)
            const worth = value.announced
            if (worth === undefined) {
                continue
            }
            results.push({
                bonus,
                side: entry.side,
                announced: true,
                doubles: entry.doubles,
                made,
                points: (made ? 1 : -1) * worth * factor * 2 ** entry.doubles
            })
        }
        const silent = value.silent
        if (announced.length > 0 || silent === undefined || !silentCount) {
            continue
        }
        const attempt = silentAttempt(hand, bonus)
        if (attempt) {
            results.push({
                bonus,
                side: attempt.side,
                announced: false,
                doubles: 0,
                made: attempt.made,
                points: (attempt.made ? 1 : -1) * silent * factor
            })
        }
    }
    return results
}

function trickWith(hand: BonusHand, cardId: string) {
    for (const trick of hand.tricks) {
        const play = trick.plays.find((candidate) => candidate.cardId === cardId)
        if (play !== undefined) {
            return { trick, playerId: play.playerId }
        }
    }
    return undefined
}

// Mondfang: the Sküs takes a trick holding the other side's Mond.
function mondfang(hand: BonusHand): Side | undefined {
    const skus = trickWith(hand, SkusId)
    const mond = trickWith(hand, MondId)
    if (skus === undefined || mond === undefined || skus.trick !== mond.trick) {
        return undefined
    }
    const side = hand.sideOf(skus.playerId)
    return skus.trick.winnerId === skus.playerId && hand.sideOf(mond.playerId) !== side
        ? side
        : undefined
}

// Sküsfang: the other side takes the trick holding a player's Sküs.
function skusfang(hand: BonusHand): Side | undefined {
    const skus = trickWith(hand, SkusId)
    if (skus === undefined) {
        return undefined
    }
    const side = hand.sideOf(skus.trick.winnerId)
    return side !== hand.sideOf(skus.playerId) ? side : undefined
}

function scoreValat(hand: BonusHand): BonusResult[] {
    const value = Bonuses[Bonus.Valat]
    const game = hand.definition.win
    const announced = hand.announcements.bonuses.filter((entry) => entry.bonus === Bonus.Valat)
    if (announced.length > 0) {
        return announced.map((entry) => {
            const made = achieved(hand, Bonus.Valat, entry.side)
            return {
                bonus: Bonus.Valat,
                side: entry.side,
                announced: true,
                doubles: entry.doubles,
                made,
                points: (made ? 1 : -1) * (announcedWorth(Bonus.Valat) * game) * 2 ** entry.doubles
            }
        })
    }
    const side = valatSide(hand)
    if (side === undefined || value.silent === undefined) {
        return []
    }
    return [
        {
            bonus: Bonus.Valat,
            side,
            announced: false,
            doubles: 0,
            made: true,
            points: value.silent * game
        }
    ]
}

function valatSide(hand: BonusHand): Side | undefined {
    const sides = new Set(hand.tricks.map((trick) => hand.sideOf(trick.winnerId)))
    const [side] = sides
    return sides.size === 1 && hand.tricks.length === 12 ? side : undefined
}

function lastTrickWithCalledKing(hand: BonusHand): CompletedTrick | undefined {
    const last = hand.tricks.at(-1)
    const isCalledKing = hand.isCalledKing
    return last !== undefined &&
        isCalledKing !== undefined &&
        last.plays.some((play) => isCalledKing(play.cardId, play.playerId))
        ? last
        : undefined
}

// A bird played to its own trick, and whether it won it.
function birdPlay(hand: BonusHand, bonus: Bonus) {
    const bird = Birds[bonus]
    const trick = bird === undefined ? undefined : hand.tricks[bird.trick]
    const play = trick?.plays.find((candidate) => candidate.cardId === bird?.cardId)
    return play && trick
        ? { playerId: play.playerId, won: trick.winnerId === play.playerId }
        : undefined
}

function achieved(hand: BonusHand, bonus: Bonus, side: Side): boolean {
    const cards = hand.cards[side]
    switch (bonus) {
        case Bonus.Trull:
            return cards.filter(isTrull).length === 3
        case Bonus.FourKings:
            return cards.filter(isKing).length === 4
        case Bonus.KingUltimo: {
            const last = lastTrickWithCalledKing(hand)
            return last !== undefined && hand.sideOf(last.winnerId) === side
        }
        case Bonus.Valat:
            return valatSide(hand) === side
        case Bonus.Sack:
            return cardPoints(cards) >= SackPoints
        case Bonus.Mondfang:
            return mondfang(hand) === side
        case Bonus.Skusfang:
            return skusfang(hand) === side
        default: {
            const play = birdPlay(hand, bonus)
            return play !== undefined && play.won && hand.sideOf(play.playerId) === side
        }
    }
}

function silentAttempt(hand: BonusHand, bonus: Bonus): { side: Side; made: boolean } | undefined {
    switch (bonus) {
        case Bonus.Trull:
        case Bonus.FourKings: {
            const side = [Side.Declarer, Side.Defenders].find((candidate) =>
                achieved(hand, bonus, candidate)
            )
            return side === undefined ? undefined : { side, made: true }
        }
        case Bonus.KingUltimo: {
            const last = lastTrickWithCalledKing(hand)
            return last === undefined
                ? undefined
                : { side: Side.Declarer, made: hand.sideOf(last.winnerId) === Side.Declarer }
        }
        case Bonus.Valat:
        case Bonus.Sack:
            return undefined
        case Bonus.Mondfang: {
            const side = mondfang(hand)
            return side === undefined ? undefined : { side, made: true }
        }
        case Bonus.Skusfang: {
            const side = skusfang(hand)
            return side === undefined ? undefined : { side, made: true }
        }
        default: {
            const play = birdPlay(hand, bonus)
            return play === undefined
                ? undefined
                : { side: hand.sideOf(play.playerId), made: play.won }
        }
    }
}
