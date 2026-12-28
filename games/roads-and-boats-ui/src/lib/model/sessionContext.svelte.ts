import { createGameSessionContext } from '@tabletop/frontend-components'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<RoadsAndBoatsGameSession>()

export function setGameSession(session: RoadsAndBoatsGameSession) {
    setContext(session)
}

export function getGameSession(): RoadsAndBoatsGameSession {
    return getContext()
}
