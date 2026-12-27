import { createGameSessionContext } from '@tabletop/frontend-components'
import { PonteGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<PonteGameSession>()

export function setGameSession(session: PonteGameSession) {
    setContext(session)
}

export function getGameSession(): PonteGameSession {
    return getContext()
}
