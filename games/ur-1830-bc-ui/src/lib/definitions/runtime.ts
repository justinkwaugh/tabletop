import type { GameUIRuntime } from '@tabletop/frontend-components/definition/gameUiDefinition'
import { UrRuntime, type HydratedUrGameState, type UrGameState } from '@tabletop/ur-1830-bc'
import { mountDynamicComponent } from '@tabletop/frontend-components/utils/dynamicComponent'
import GameTable from '../components/GameTable.svelte'
import { UrGameSession } from '$lib/model/session.svelte.js'
import { UrColorizer } from './colorizer.js'
import { UrSeatPalette } from './seatPalette.js'
import '../../app.css'

export const UrUiRuntime: GameUIRuntime<UrGameState, HydratedUrGameState> = {
    ...UrRuntime,
    gameUI: {
        component: GameTable,
        load: async () => GameTable,
        mount: mountDynamicComponent
    },
    sessionClass: UrGameSession,
    colorizer: new UrColorizer(),
    playerColorPalette: UrSeatPalette
}
