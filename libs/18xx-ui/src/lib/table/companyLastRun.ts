import type { GameAction } from '@tabletop/common'
import { isRunTrains, type RunTrains } from '@tabletop/18xx'
import { runEarningsMark, type EarningsMark } from '../earnings/earningsMark.js'

export type CompanyLastRun = { run: RunTrains; mark: EarningsMark | undefined }

export function companyLastRun(
    actions: readonly GameAction[],
    actionCount: number,
    companyId: string
): CompanyLastRun | undefined {
    const shown = actions.slice(0, actionCount)
    const run = shown.findLast(
        (action): action is RunTrains => isRunTrains(action) && action.companyId === companyId
    )
    return run && { run, mark: runEarningsMark(shown, run) }
}
