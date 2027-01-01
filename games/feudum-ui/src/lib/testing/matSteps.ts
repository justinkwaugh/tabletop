import { flushSync } from 'svelte'
import { assertExists, type GameAction } from '@tabletop/common'
import { isDiscardWrit, isPlayMandate } from '@tabletop/feudum'
import type { FeudumGameSession } from '$lib/model/session.svelte.js'
import type { MatHalf, MatView, RaisedWrit } from '$lib/model/writMat.js'
import { settled } from './sessionHarness.js'

export function matOf(session: FeudumGameSession): MatView {
    const mat = session.mat
    assertExists(mat, 'The seat has its mat')
    return mat
}

export function writOf(session: FeudumGameSession, writId: string) {
    const writ = matOf(session).writs.find((one) => one.writId === writId)
    assertExists(writ, `${writId} lies on the mat`)
    return writ
}

export async function pressMat(
    session: FeudumGameSession,
    action: (() => void) | undefined
): Promise<void> {
    assertExists(action, 'The piece takes a press')
    await session.pressDraftChoice({ press: action })
    flushSync()
    await settled(session)
}

export async function raiseWrit(session: FeudumGameSession, writId: string): Promise<RaisedWrit> {
    await pressMat(session, writOf(session, writId).press)
    const raised = matOf(session).raised
    assertExists(raised, `${writId} is raised`)
    if (raised.writId !== writId) {
        throw new Error(`${raised.writId} is raised, not ${writId}`)
    }
    return raised
}

/** `key` is its alternative, or its reward's guild and vessel. */
export function halfOf(session: FeudumGameSession, key: string): MatHalf {
    const found = matOf(session).raised?.halves.find((one) => one.key === key)
    assertExists(found, `${key} is drawn on the raised writ`)
    return found
}

export async function underTheDeck(session: FeudumGameSession, writId: string): Promise<void> {
    const raised = await raiseWrit(session, writId)
    await pressMat(session, raised.under)
}

export function writsPlayed(actions: readonly GameAction[]) {
    return actions.map((action) =>
        isPlayMandate(action)
            ? { type: action.type, writId: action.writId, alternative: action.alternative }
            : isDiscardWrit(action)
              ? { type: action.type, writId: action.writId }
              : { type: action.type }
    )
}
