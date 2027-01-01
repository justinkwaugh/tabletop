import { vi } from 'vitest'
import type { FeudumGameSession } from '$lib/model/session.svelte.js'

export function slotsAsPlayed(
    session: FeudumGameSession,
    read: (session: FeudumGameSession) => string
): string[] {
    const seen: string[] = []
    const plan = session.flightAnimator.plan.bind(session.flightAnimator)
    vi.spyOn(session.flightAnimator, 'plan').mockImplementation((change) => {
        seen.push(read(session))
        return plan(change)
    })
    return seen
}
