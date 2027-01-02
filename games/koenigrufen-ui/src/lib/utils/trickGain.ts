import { cardPoints, Goal, type CompletedTrick } from '@tabletop/koenigrufen'

// What a won trick is worth in the contract played: one trick where tricks decide it, otherwise its
// card points, counted as any pile of four cards is.
export function trickGain({ plays }: CompletedTrick, goal: Goal): number {
    return goal === Goal.TakeTricks ? 1 : cardPoints(plays.map((play) => play.cardId))
}
