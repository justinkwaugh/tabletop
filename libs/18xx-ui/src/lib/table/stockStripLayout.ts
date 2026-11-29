/** How the stock round strip places its choices around the turn action (Pass / End turn). */
export type StockStripArrangement =
    /** Centred in the strip, the turn action at the right. */
    | 'centred'
    /** Filling the room left of the turn action. */
    | 'beside'
    /** On a row of their own, above the turn action. */
    | 'stacked'

const minimumPadding = 4
// The toggle's own inset (2px each side) and a gap before the turn action.
const toggleInset = 4
const gap = 8

/**
 * Places the stock round choices so every one stays readable and clickable: the room left
 * beside the labels is shared evenly as padding, and when even the smallest padding does not
 * fit beside the turn action, the choices take a row of their own.
 */
export function stockStripLayout({
    stripWidth,
    labelsWidth,
    turnActionWidth,
    count,
    preferredPadding
}: {
    stripWidth: number
    labelsWidth: number
    turnActionWidth: number
    count: number
    preferredPadding: number
}): { arrangement: StockStripArrangement; padding: number } {
    const sides = 2 * Math.max(1, count)
    const paddingWithin = (room: number) =>
        Math.max(minimumPadding, Math.min(preferredPadding, (room - labelsWidth) / sides))
    const besideRoom = stripWidth - turnActionWidth - toggleInset - gap
    if (labelsWidth + sides * minimumPadding > besideRoom)
        return { arrangement: 'stacked', padding: paddingWithin(stripWidth - toggleInset - gap) }
    const padding = paddingWithin(besideRoom)
    const selectionsWidth = labelsWidth + sides * padding + toggleInset
    return {
        arrangement: selectionsWidth + 2 * turnActionWidth > stripWidth ? 'beside' : 'centred',
        padding
    }
}
