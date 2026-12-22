import { assert } from '@tabletop/common'
import * as Type from 'typebox'
import { CardIdSchema, isDulle } from '../components/cards.js'
import { beats, isTrump, ledSuit, NormalRanking, type Ranking } from '../components/ranking.js'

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
    winnerId: Type.String()
})

// TSR 5.2: follow the trump or suit led; without it, play anything.
export function legalPlays(
    hand: readonly string[],
    plays: readonly TrickPlay[],
    ranking: Ranking = NormalRanking
): string[] {
    const [led] = plays
    if (led === undefined) {
        return [...hand]
    }
    const suit = ledSuit(led.cardId, ranking)
    const following = hand.filter((cardId) => ledSuit(cardId, ranking) === suit)
    return following.length > 0 ? following : [...hand]
}

export type WinnerRules = {
    readonly ranking?: Ranking
    readonly secondDulleWins: boolean
}

// TSR 5.3.3: of two equal cards the first wins, unless the second Dulle does where it is a trump.
export function winningPlay(
    plays: readonly TrickPlay[],
    { ranking = NormalRanking, secondDulleWins }: WinnerRules
): TrickPlay {
    const [led, ...rest] = plays
    assert(led !== undefined, 'An empty trick has no winner')
    return rest.reduce((winner, play) => {
        const isSecondDulle =
            isDulle(play.cardId) && isDulle(winner.cardId) && isTrump(play.cardId, ranking)
        return (isSecondDulle && secondDulleWins) || beats(play.cardId, winner.cardId, ranking)
            ? play
            : winner
    }, led)
}
