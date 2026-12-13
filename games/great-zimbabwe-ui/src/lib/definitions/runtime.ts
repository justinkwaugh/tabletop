import type { GameUIRuntime } from '@tabletop/frontend-components/definition/gameUiDefinition'
import {
    ZimbabweRuntime,
    type HydratedZimbabweGameState,
    type ZimbabweGameState
} from '@tabletop/great-zimbabwe'
import { mountDynamicComponent } from '@tabletop/frontend-components/utils/dynamicComponent'
import GameTable from '../components/GameTable.svelte'
import { ZimbabweGameSession } from '$lib/model/session.svelte.js'
import { ZimbabweColorizer } from './colorizer.js'
import { ZimbabweSeatPalette } from './seatPalette.js'
import '../../app.css'

export const ZimbabweUiRuntime: GameUIRuntime<ZimbabweGameState, HydratedZimbabweGameState> = {
    ...ZimbabweRuntime,
    gameUI: {
        component: GameTable,
        load: async () => GameTable,
        mount: mountDynamicComponent
    },
    sessionClass: ZimbabweGameSession,
    colorizer: new ZimbabweColorizer(),
    playerColorPalette: ZimbabweSeatPalette
}
