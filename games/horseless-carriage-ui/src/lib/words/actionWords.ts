import type { GameAction } from '@tabletop/common'
import {
    ASSEMBLY,
    DIMENSION_NAMES,
    isAdvanceResearch,
    isPassFocus,
    isPlayCard,
    isSellCars,
    isSetFocus,
    isSubmitBuild,
    isWithdrawBuild,
    QUADRANT_NAMES
} from '@tabletop/horseless-carriage'
import { vehicleWords } from './counted.js'

/** What a player did, in a few words for the Undo and Redo lists. */
export function actionWords(action: GameAction): string | undefined {
    if (isSubmitBuild(action)) return 'Submitted a building plan'
    if (isWithdrawBuild(action)) return 'Withdrew the building plan'
    if (isAdvanceResearch(action)) {
        const { track, metadata } = action
        const name = track === ASSEMBLY ? 'assembly capacity' : DIMENSION_NAMES[track].toLowerCase()
        return `Raised ${name}${metadata ? ` to ${metadata.level}` : ''}`
    }
    if (isSetFocus(action)) return `Chose garage ${action.slot + 1}`
    if (isPassFocus(action)) return 'Kept all Gantt charts'
    if (isSellCars(action)) {
        return action.metadata
            ? `Sold ${vehicleWords(action.metadata.sold)} for $${action.metadata.proceeds}`
            : 'Sold cars'
    }
    if (isPlayCard(action)) return `Played a card in quadrant ${QUADRANT_NAMES[action.quadrant]}`
    return undefined
}
