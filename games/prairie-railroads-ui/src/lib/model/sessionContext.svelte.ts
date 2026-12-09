import { createGameSessionContext } from '@tabletop/frontend-components'
import { PrairieGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<PrairieGameSession>()

export function setGameSession(session: PrairieGameSession) {
    setContext(session)
}

export function getGameSession(): PrairieGameSession {
    return getContext()
}
