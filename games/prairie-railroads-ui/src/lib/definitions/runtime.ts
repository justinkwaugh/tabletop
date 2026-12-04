import type { GameUIRuntime } from '@tabletop/frontend-components/definition/gameUiDefinition'
import type { HydratedPrairieGameState, PrairieProjectedState } from '@tabletop/prairie-railroads'
import { PrairieRuntime } from '@tabletop/prairie-railroads'
import { mountDynamicComponent } from '@tabletop/frontend-components/utils/dynamicComponent'
import { PrairieGameColorizer } from './colorizer.js'
import { PrairieSeatPalette } from './seatPalette.js'
import GameTable from '../components/GameTable.svelte'
import { PrairieGameSession } from '$lib/model/session.svelte.js'
import '../../app.css'

export const PrairieUiRuntime: GameUIRuntime<PrairieProjectedState, HydratedPrairieGameState> = {
    ...PrairieRuntime,
    gameUI: {
        component: GameTable,
        load: async () => GameTable,
        mount: mountDynamicComponent
    },
    sessionClass: PrairieGameSession,
    colorizer: new PrairieGameColorizer(),
    playerColorPalette: PrairieSeatPalette
}
