import { createHoldPopoverTrigger } from '../utils/holdPopover.js'
import type { ReplayPlan } from './gameRedo.js'

type ReplayListSession = {
    readonly replayPlan: ReplayPlan | undefined
    readonly redoPlan: ReplayPlan | undefined
    replayListShown: boolean
    redo(): Promise<void>
}

/**
 * The one button a header draws for Redo and Replay: a press redoes one Action or opens the
 * Replay list, and a hold opens the list of a Redo of several Actions.
 */
export function createReplayListTrigger(session: () => ReplayListSession, blocked: () => boolean) {
    const opensReplay = () => !blocked() && (session().replayPlan?.runnableCount ?? 0) > 0
    const listsRedo = () => !blocked() && !session().replayPlan && session().redoPlan !== undefined
    return createHoldPopoverTrigger({
        canOpen: () => opensReplay() || listsRedo(),
        isOpen: () => session().replayListShown,
        setOpen: (open) => {
            session().replayListShown = open
        },
        onClick: () => {
            if (opensReplay()) session().replayListShown = true
            else if (!session().replayPlan) void session().redo()
        }
    })
}
