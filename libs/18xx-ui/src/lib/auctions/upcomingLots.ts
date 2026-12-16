import type { BidBoxGroup } from './BidBoxes.svelte'

/** A stack's lots still to come, lined up by the boxes in the order it deals them. */
export type UpcomingLots = { label: string; lotIds: readonly string[] }

/** The stack a kind of box fills from, or each box's own stack, leaving out those now empty. */
export function upcomingLots(group: BidBoxGroup): UpcomingLots[] {
    if (!group.boxStacks)
        return group.upcoming.length ? [{ label: 'Upcoming', lotIds: group.upcoming }] : []
    return group.boxStacks.flatMap((lotIds, index) =>
        lotIds.length ? [{ label: `Upcoming, box ${index + 1}`, lotIds }] : []
    )
}
