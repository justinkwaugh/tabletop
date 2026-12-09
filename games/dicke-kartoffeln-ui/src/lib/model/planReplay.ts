import type { GameAction } from '@tabletop/common'
import {
    isSubmitPlan,
    type DickeKartoffelnProjectedState,
    type MachineState
} from '@tabletop/dicke-kartoffeln'

// Farmers who plan in the same round of the same year seal together.
export function planGroupId(year: number, round: MachineState): string {
    return `${year}-${round}`
}

// A plan kept from an earlier year is sealed with the farmers planning now.
export function planSealedNow(
    state: DickeKartoffelnProjectedState,
    action: GameAction
): GameAction | undefined {
    const year = state.years.series.findLast((round) => !round.end)?.number
    if (!isSubmitPlan(action) || year === undefined) {
        return undefined
    }
    return { ...action, simultaneousGroupId: planGroupId(year, state.machineState) }
}
