import type { GameAction } from '@tabletop/common'
import {
    isAwardShare,
    isBuildTrack,
    isCompleteExpansion,
    isEndExpansion,
    isExpand,
    type BuildTrack,
    type Expand,
    type RailroadId
} from '@tabletop/wabash-cannonball'
import { capitalised, hexName } from './describeAction.js'

// An Expansion turn in short: the railroad chosen (none for Build nothing), each space built with
// its cost and the total, the railroad's dividend before and after, whether it is still running, the
// actions that closed it, and whatever else the turn set off (an auction, a dividend).
export type ExpansionSummary = {
    chose: boolean
    railroadId?: RailroadId
    builds: { id: string; place: string; cost?: number }[]
    total: number
    // The railroad's dividend a share just before and just after; none while it runs or with no
    // space built.
    dividend?: { before: number; after: number }
    running: boolean
    // The Expand and the action that ended the Expansion, whose results (the Wabash opening, the
    // track's end) follow the spaces.
    closing: GameAction[]
    others: GameAction[]
}

function closesExpansion(action: GameAction): boolean {
    return isEndExpansion(action) || isCompleteExpansion(action)
}

// What a share paid before an Expansion's first space and after its last, as the railroad's card
// showed it then: its income, which each space records, over the shares sold by then, rounded up.
// The sales are the game's own, so an earlier turn keeps its figures as more shares are sold.
function dividendChange(
    builds: readonly BuildTrack[],
    expand: Expand,
    game: readonly GameAction[]
): ExpansionSummary['dividend'] {
    const first = builds.at(0)?.metadata
    const last = builds.at(-1)?.metadata
    const earlier = game.slice(0, game.indexOf(expand))
    const sold = earlier
        .filter(isAwardShare)
        .filter((award) => award.metadata?.sale.railroadId === expand.railroadId).length
    if (!first || !last || sold === 0) return undefined
    return {
        before: Math.ceil((first.incomeAfter - first.incomeGain) / sold),
        after: Math.ceil(last.incomeAfter / sold)
    }
}

// An Expansion turn's actions in short. `game` is every action of the game in order, the turn's
// among them.
export function expansionSummary(
    actions: readonly GameAction[],
    game: readonly GameAction[]
): ExpansionSummary {
    const expand = actions.find(isExpand)
    const tracks = actions.filter(isBuildTrack)
    const builds = tracks.map((action) => ({
        id: action.id,
        place: capitalised(hexName(action.hexId)),
        cost: action.metadata?.cost
    }))
    const ends = actions.filter(closesExpansion)
    const running = expand?.railroadId !== undefined && ends.length === 0
    return {
        chose: expand !== undefined,
        railroadId: expand?.railroadId,
        builds,
        total: builds.reduce((sum, build) => sum + (build.cost ?? 0), 0),
        dividend: expand && !running ? dividendChange(tracks, expand, game) : undefined,
        running,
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

// "$3 → $4", or "$3, no change".
export function dividendLine({ before, after }: { before: number; after: number }): string {
    return before === after ? `$${after}, no change` : `$${before} → $${after}`
}
