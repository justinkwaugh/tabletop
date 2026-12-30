import type { FeudumGameSession } from './session.svelte.js'

type Screen = Pick<
    FeudumGameSession,
    | 'game'
    | 'historyLog'
    | 'isActingAdmin'
    | 'isExploring'
    | 'isViewingAsNonActivePlayer'
    | 'isViewingHistory'
    | 'myPlayer'
    | 'protectedView'
>

/**
 * R-3.1, R-4.4.4 The platform's own answer there is the seat active at the step shown; the other
 * seat's view, an administrator's, a protected one and exploring have a rule of their own.
 */
function looksBackAsItWas(screen: Screen): boolean {
    return (
        screen.isViewingHistory &&
        screen.game.hotseat &&
        !screen.isViewingAsNonActivePlayer &&
        !screen.isActingAdmin &&
        !screen.isExploring &&
        !screen.protectedView
    )
}

/** In its players' order, as the platform counts them. */
export function firstActiveSeat(game: Screen['game'], active: readonly string[]) {
    return game.players.find(({ id }) => active.includes(id))?.id
}

/** `activeNow` is the seats the live game waits on. A replay keeps whoever it began with. */
export function seatThatLooks(
    screen: Screen,
    activeNow: () => readonly string[]
): string | undefined {
    const { replayedFor } = screen.historyLog
    if (replayedFor) {
        return replayedFor.viewerId
    }
    if (looksBackAsItWas(screen)) {
        return firstActiveSeat(screen.game, activeNow())
    }
    return screen.myPlayer?.id
}

export function passesWithTheTurn(screen: Screen): boolean {
    return (
        (screen.game.hotseat || screen.isExploring) &&
        !screen.isViewingAsNonActivePlayer &&
        !screen.historyLog.replaying &&
        !looksBackAsItWas(screen)
    )
}
