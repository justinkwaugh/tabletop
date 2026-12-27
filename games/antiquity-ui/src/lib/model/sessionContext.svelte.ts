import { createGameSessionContext } from '@tabletop/frontend-components'
import type { AntiquityGameSession } from './session.svelte.js'

const [getContext, setContext] = createGameSessionContext<AntiquityGameSession>()

export function setGameSession(session: AntiquityGameSession) {
    setContext(session)
}

export function getGameSession(): AntiquityGameSession {
    return getContext()
}
