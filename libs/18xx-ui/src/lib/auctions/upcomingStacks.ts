import type { BidBoxGroup } from './BidBoxes.svelte'

export type UpcomingStack = { box?: number; lotIds: readonly string[] }

/** 1822+ deals each private box from its own stack, numbered by its box. */
export function upcomingStacks(group: BidBoxGroup): UpcomingStack[] {
    return group.boxStacks
        ? group.boxStacks.map((lotIds, index) => ({ box: index + 1, lotIds }))
        : [{ lotIds: group.upcoming }]
}

export function upcomingLabel(stack: UpcomingStack): string {
    return stack.box ? `Upcoming, box ${stack.box}` : 'Upcoming'
}
