import { GameSession } from '@tabletop/frontend-components'
import type { HydratedPrairieGameState, PrairieGameState } from '@tabletop/prairie-railroads'

export class PrairieGameSession extends GameSession<PrairieGameState, HydratedPrairieGameState> {}
