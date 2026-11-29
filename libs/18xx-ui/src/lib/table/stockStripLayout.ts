/** Where the stock round choices sit relative to the turn action (Pass / End turn). */
export type StockStripArrangement = 'centred' | 'beside' | 'stacked'

const minimumPadding = 4
// SlidingToggle's own padding, 2px on each side.
const toggleInset = 4
// Room for measured widths rounding against fractional label widths.
const slack = 8

/** Shares the room beside the labels evenly as padding, stacking when none is left. */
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
    const besideRoom = stripWidth - turnActionWidth - toggleInset - slack
    if (turnActionWidth > 0 && labelsWidth + sides * minimumPadding > besideRoom)
        return { arrangement: 'stacked', padding: paddingWithin(stripWidth - toggleInset - slack) }
    const padding = paddingWithin(besideRoom)
    const selectionsWidth = labelsWidth + sides * padding + toggleInset
    return {
        arrangement: selectionsWidth + 2 * turnActionWidth > stripWidth ? 'beside' : 'centred',
        padding
    }
}
