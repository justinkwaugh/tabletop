import type { LocalSelection } from '@tabletop/frontend-components'

export type Pressed = 'passing' | 'lasting'

export type PressOrder = {
    selection: LocalSelection
    pressed(which: Pressed): void
}

// Two selections behind the one Undo, which takes back the latest press of either. A new state
// ends the passing one; the lasting one is no step of an action and stays, but its presses
// are then older than what happened, so Undo no longer reaches them.
export function latestPressFirst(passing: LocalSelection, lasting: LocalSelection): PressOrder {
    let sinceLastState: Pressed[] = []
    const lastingInReach = () => sinceLastState.includes('lasting') && lasting.hasManual()
    return {
        pressed: (which) => sinceLastState.push(which),
        selection: {
            hasManual: () => passing.hasManual() || lastingInReach(),
            undo: () => {
                while (sinceLastState.length > 0) {
                    const latest = sinceLastState.pop()
                    if (latest === 'lasting' ? lasting.undo() : passing.undo()) return true
                }
                return passing.undo()
            },
            clear: () => {
                passing.clear()
                sinceLastState = []
            }
        }
    }
}
