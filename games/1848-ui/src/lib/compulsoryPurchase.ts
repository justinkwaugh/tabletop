import { CompulsoryLoanRules1848, compulsoryPurchase as mustBorrow } from '@tabletop/1848'
import { loanTakeMove } from '@tabletop/18xx'
import { assertExists } from '@tabletop/common'
import type { HydratedState1848 } from '@tabletop/1848'

/** The terms a company that must buy a train it cannot pay for borrows on (§8.4, §5.6.2). */
export type CompulsoryPurchase = {
    companyId: string
    loanValue: number
    /** Spaces left its price moves for the first loan of the turn, and for each further one. */
    firstSteps: number
    furtherSteps: number
}

export function compulsoryPurchase(
    state: HydratedState1848,
    companyId: string
): CompulsoryPurchase | undefined {
    if (!mustBorrow(state)) return undefined
    const first = loanTakeMove(CompulsoryLoanRules1848, 0)
    const further = loanTakeMove(CompulsoryLoanRules1848, 1)
    assertExists(first, 'A compulsory loan moves the price')
    assertExists(further, 'A further compulsory loan moves the price')
    return {
        companyId,
        loanValue: CompulsoryLoanRules1848.value,
        firstSteps: first.steps,
        furtherSteps: further.steps
    }
}
