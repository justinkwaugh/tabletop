import { GameSession } from '@tabletop/frontend-components'
import type { HydratedPrairieGameState, PrairieProjectedState } from '@tabletop/prairie-railroads'

export class PrairieGameSession extends GameSession<
    PrairieProjectedState,
    HydratedPrairieGameState
> {}
