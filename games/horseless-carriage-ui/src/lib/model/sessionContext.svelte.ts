import { createGameSessionContext } from '@tabletop/frontend-components'
import type { HorselessGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<HorselessGameSession>()

export function setGameSession(session: HorselessGameSession) {
    setContext(session)
}

export function getGameSession(): HorselessGameSession {
    return getContext()
}
