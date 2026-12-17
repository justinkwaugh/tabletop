import { ActionSource } from '@tabletop/common'
import type { DistributeEarnings, EarningsChoice, RunTrains } from '@tabletop/18xx'

const fields = { gameId: 'g', source: ActionSource.User, playerId: 'alex' }

export function recordedRun(id: string, companyId: string): RunTrains {
    return { ...fields, id, companyId, type: 'RunTrains', routes: [] }
}

export function recordedDistribution(
    id: string,
    companyId: string,
    choice: EarningsChoice,
    separateChoice?: EarningsChoice
): DistributeEarnings {
    const metadata = {
        companyId,
        choice,
        revenue: 0,
        retained: 0,
        dividendPerShare: 0,
        bonusPerShare: 0,
        bankAdjustment: 0,
        payments: [],
        privateEffects: [],
        round: { number: 1, roundNumber: 1 }
    }
    return {
        ...fields,
        id,
        companyId,
        type: 'DistributeEarnings',
        choice,
        ...(separateChoice ? { separateChoice } : {}),
        metadata
    }
}
