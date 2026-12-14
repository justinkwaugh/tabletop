import type { CellId } from '@tabletop/great-zimbabwe'
import type { RitualPart } from './ritualPlan.js'

const MONUMENT_PRESS = 'monument:'

export function monumentPress(cell: CellId): string {
    return `${MONUMENT_PRESS}${cell}`
}

export type PressedPlan = {
    // Monuments in the plan, in the order they came into it.
    cells: CellId[]
    avoided: Set<RitualPart>
}

// Each press takes its monument into the plan or out of it, or leaves its part out or brings
// it back.
export function pressedPlan(presses: readonly string[]): PressedPlan {
    let cells: CellId[] = []
    const avoided = new Set<RitualPart>()
    for (const press of presses) {
        if (press.startsWith(MONUMENT_PRESS)) {
            const cell = press.slice(MONUMENT_PRESS.length)
            cells = cells.includes(cell) ? cells.filter((held) => held !== cell) : [...cells, cell]
        } else if (!avoided.delete(press)) {
            avoided.add(press)
        }
    }
    return { cells, avoided }
}
