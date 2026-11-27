import { GameSession } from '@tabletop/frontend-components'
import type { HydratedWabashGameState, WabashGameState } from '@tabletop/wabash-cannonball'

export class WabashGameSession extends GameSession<WabashGameState, HydratedWabashGameState> {}
