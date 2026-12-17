import type { GameAction } from '@tabletop/common'
import { createHoldPopoverTrigger } from '../utils/holdPopover.js'

type UndoListSession = {
    readonly undoableTargets: readonly GameAction[]
    readonly hasLocalSelection: boolean
    undo(): Promise<void>
}

export function createUndoListTrigger(session: () => UndoListSession, blocked: () => boolean) {
    let shownFor: readonly GameAction[] | undefined = $state.raw()
    const offered = () => !session().hasLocalSelection && session().undoableTargets.length > 1
    // The list closes when what it lists changes under it.
    const shown = () => offered() && shownFor === session().undoableTargets
    const trigger = createHoldPopoverTrigger({
        canOpen: () => !blocked() && offered(),
        isOpen: shown,
        setOpen: (open) => {
            shownFor = open ? session().undoableTargets : undefined
        },
        onClick: () => {
            void session().undo()
        }
    })
    return {
        ...trigger,
        get offered() {
            return offered()
        },
        get shown() {
            return shown()
        },
        close() {
            shownFor = undefined
        }
    }
}
