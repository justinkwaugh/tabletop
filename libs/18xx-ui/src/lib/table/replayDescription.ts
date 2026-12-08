import { isFinishStations, isFinishTrack } from '@tabletop/18xx'
import type { GameAction } from '@tabletop/common'
import type { ReplayStep } from '@tabletop/frontend-components'
import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
import { actionTypeName, type TitleActionDescription } from './historyDescription.js'
import { lastActionPrice, type LastActionPrice } from './lastAction.js'
import { describeLastAction } from './lastActionDescription.js'

export type ActionRowDisplay = {
    text: string
    detail?: string
    price?: LastActionPrice
}

export function describeReplayStep(
    session: EighteenXXSessionView,
    step: ReplayStep,
    describeAction?: TitleActionDescription
): ActionRowDisplay {
    const notes: string[] = []
    for (const bridge of step.bridgeActions ?? []) {
        if (isFinishTrack(bridge)) notes.push('Skips remaining track')
        else if (isFinishStations(bridge)) notes.push('Skips station')
    }
    if (step.adapted) notes.push('Routes updated')
    return describeActionRow(session, step.describedAction, describeAction, notes)
}

export function describeActionRow(
    session: EighteenXXSessionView,
    action: GameAction,
    describeAction?: TitleActionDescription,
    extraNotes: readonly string[] = []
): ActionRowDisplay {
    try {
        const description = describeLastAction(session, action, describeAction, {
            companyName: (id) => session.historyCompanyName(id)
        })
        const notes: string[] = []
        if (description.detail) notes.push(description.detail)
        notes.push(...extraNotes)
        return {
            text: description.afterActorText ?? description.text,
            detail: notes.length > 0 ? notes.join(' · ') : undefined,
            price: lastActionPrice(action, description)
        }
    } catch {
        // A blocked or pending action from an undone branch may reference a lot or share that no
        // longer exists on the diverged branch.
        return { text: actionTypeName(action) }
    }
}
