import type { GameAction } from '@tabletop/common'
import { isChooseStartingGoods, isFinaliseHand, isRevealPouches } from '@tabletop/feudum'
import { linedActions, type HistoryGroup } from '$lib/utils/actionAggregator.js'
import { pictureOf } from './actionRow.js'
import type { Looker } from './perspective.js'
import type { ActionPicture } from './rowParts.js'

export interface ActionLine {
    readonly action: GameAction
    readonly picture?: ActionPicture
    /** Anyone but the seat the entry is already named for. */
    readonly seat?: string
}

export type HistoryLine = { readonly id: string; readonly actions: readonly ActionLine[] }

export interface EntryRows {
    readonly lines: readonly HistoryLine[]
    readonly unshown: readonly GameAction[]
}

function isBackOfHand({ action, picture }: ActionLine): boolean {
    return (
        isFinaliseHand(action) &&
        picture?.rows.every((parts) => parts.every(({ kind }) => kind === 'hand')) === true
    )
}

/** R-3.1-H1 No seat put a good in its pouch, so nothing was turned up. */
function revealedNothing(action: GameAction): boolean {
    return isRevealPouches(action) && action.metadata?.pouches.length === 0
}

function unshownActions(entry: HistoryGroup): readonly GameAction[] {
    const told = linedActions(entry)
    const unshown = told.filter(revealedNothing)
    return unshown.length < told.length ? unshown : []
}

/** R-3.1 */
export function entryRows(entry: HistoryGroup, looker: Looker): EntryRows {
    const unshown = unshownActions(entry)
    const shown = linedActions(entry).filter((action) => !unshown.includes(action))
    const told = shown.map((action): ActionLine => {
        const picture = pictureOf(action, looker)
        const { playerId } = action
        return {
            action,
            ...(picture ? { picture } : {}),
            ...(picture && playerId && playerId !== entry.playerId ? { seat: playerId } : {})
        }
    })
    const backs = told.filter(isBackOfHand).map(({ seat: _seat, ...line }) => line)
    const own = told
        .filter((line) => !isBackOfHand(line))
        .map((line) => ({ id: line.action.id, actions: [line] }))
    const lines = backs.length > 0 ? [{ id: `backs-${entry.id}`, actions: backs }, ...own] : own
    return { lines, unshown }
}

/**
 * R-1.6, R-3.2 The start player moves on each round, but the order round the table stays, and the
 * first seat in it was the first to choose its goods.
 */
export function openingOrder(
    actions: readonly GameAction[],
    turnOrder: readonly string[]
): readonly string[] {
    const opener = actions.find(isChooseStartingGoods)?.playerId
    const first = opener ? Math.max(turnOrder.indexOf(opener), 0) : 0
    return [...turnOrder.slice(first), ...turnOrder.slice(0, first)]
}
