import type { GameAction } from '@tabletop/common'
import { isEndTurn, isResolveTopple, isTopple, type Empire } from '@tabletop/pax-pamir'

export enum ToppleEnd {
    Supremacy = 'supremacy',
    Failed = 'failed',
    Lapsed = 'lapsed'
}

export type ToppleGone = { end: ToppleEnd; empire?: Empire }

// How each Topple that is gone ended, in order, as the Actions tell it.
export function toppleEnds(actions: readonly GameAction[]): ToppleGone[] {
    return actions.flatMap((action): ToppleGone[] => {
        if (isResolveTopple(action)) {
            const { empire } = action.metadata ?? {}
            return [empire ? { end: ToppleEnd.Supremacy, empire } : { end: ToppleEnd.Failed }]
        }
        const lapsed = isEndTurn(action) ? (action.metadata?.lapsed ?? []) : []
        return lapsed.filter(isTopple).map(() => ({ end: ToppleEnd.Lapsed }))
    })
}
