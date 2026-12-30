/** R-6 */
export function seatsAhead(
    scores: readonly { readonly playerId: string; readonly score: number }[]
): readonly string[] {
    if (scores.every(({ score }) => score === 0)) {
        return []
    }
    const top = Math.max(...scores.map(({ score }) => score))
    return scores.filter(({ score }) => score === top).map(({ playerId }) => playerId)
}
