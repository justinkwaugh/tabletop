import type { GameAction } from '@tabletop/common'
import {
    isBuildTrack,
    isCompleteExpansion,
    isEndExpansion,
    isExpand,
    type RailroadId
} from '@tabletop/wabash-cannonball'
import { capitalised, hexName } from './describeAction.js'

// An Expansion turn in short: the railroad chosen (none for Build nothing), each space built with
// its cost and the total, whether it is still running, the actions that closed it, and whatever
// else the turn set off (an auction, a dividend).
export type ExpansionSummary = {
    chose: boolean
    railroadId?: RailroadId
    builds: { id: string; place: string; cost?: number }[]
    total: number
    running: boolean
    // The Expand and the action that ended the Expansion, whose results (the Wabash opening, the
    // track's end) follow the spaces.
    closing: GameAction[]
    others: GameAction[]
}

function closesExpansion(action: GameAction): boolean {
    return isEndExpansion(action) || isCompleteExpansion(action)
}

export function expansionSummary(actions: readonly GameAction[]): ExpansionSummary {
    const expand = actions.find(isExpand)
    const builds = actions.filter(isBuildTrack).map((action) => ({
        id: action.id,
        place: capitalised(hexName(action.hexId)),
        cost: action.metadata?.cost
    }))
    const ends = actions.filter(closesExpansion)
    return {
        chose: expand !== undefined,
        railroadId: expand?.railroadId,
        builds,
        total: builds.reduce((sum, build) => sum + (build.cost ?? 0), 0),
        running: expand?.railroadId !== undefined && ends.length === 0,
        closing: [...(expand ? [expand] : []), ...ends],
        others: actions.filter(
            (action) => !isExpand(action) && !isBuildTrack(action) && !closesExpansion(action)
        )
    }
}

// The summary's opening line after its railroad: "expanded 3 spaces" once it is over, and while
// it runs "building" or "has built 1 space".
export function expansionHeadline(summary: ExpansionSummary): string {
    const spaces = `${summary.builds.length} ${summary.builds.length === 1 ? 'space' : 'spaces'}`
    if (!summary.running) return `expanded ${spaces}`
    return summary.builds.length === 0 ? 'building' : `has built ${spaces}`
}
