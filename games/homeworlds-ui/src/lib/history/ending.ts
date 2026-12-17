import { assertExists } from '@tabletop/common'
import { EndReason, type HydratedHomeworldsGameState } from '@tabletop/homeworlds'

type DrawReason = Exclude<EndReason, EndReason.Eliminated>

export const DRAWN: Record<DrawReason, string> = {
    [EndReason.BothEliminated]: 'Drawn: both homeworlds lost',
    [EndReason.Repetition]: 'Drawn: position repeated three times'
}

export type Ending =
    | { kind: 'won'; winnerId: string; loserId: string; homeworldGone: boolean }
    | { kind: 'drawn'; reason: DrawReason }

export function endingOf(state: HydratedHomeworldsGameState): Ending {
    const reason = state.endReason
    assertExists(reason, 'A finished game records why it ended')
    if (reason !== EndReason.Eliminated) return { kind: 'drawn', reason }
    const [winnerId] = state.winningPlayerIds
    assertExists(winnerId, 'A won game names its winner')
    const loserId = state.opponentOf(winnerId)
    return {
        kind: 'won',
        winnerId,
        loserId,
        homeworldGone: state.starMap.homeworldOf(loserId) === undefined
    }
}
