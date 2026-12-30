import { createGameSessionContext } from '@tabletop/frontend-components'
import type { CannesGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<CannesGameSession>()

export function setGameSession(session: CannesGameSession) {
    setContext(session)
}

export function getGameSession(): CannesGameSession {
    return getContext()
}
