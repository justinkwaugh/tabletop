import { brownPrivateToClose } from './conversions.js'
import type { HydratedState1839 } from './state.js'

/** Whether a finished turn still brings nationalizations or locals for closed privates (§8.3). */
export function turnConsequencesAwait(state: HydratedState1839): boolean {
    return (
        !!state.nationalizationDue ||
        !!state.nationalizing ||
        state.conversions.length > 0 ||
        !!brownPrivateToClose(state)
    )
}
