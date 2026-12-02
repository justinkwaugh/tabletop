import type { GameUIRuntime } from '@tabletop/frontend-components/definition/gameUiDefinition'
import {
    BridgesRuntime,
    type BridgesGameState,
    type HydratedBridgesGameState
} from '@tabletop/bridges-of-shangri-la'
import { mountDynamicComponent } from '@tabletop/frontend-components/utils/dynamicComponent'
import { BridgesColorizer } from './colorizer.js'
import { BridgesPalette } from './palette.js'
import GameTable from '../components/GameTable.svelte'
import { BridgesGameSession } from '$lib/model/session.svelte.js'
import '../../app.css'

export const BridgesUiRuntime: GameUIRuntime<BridgesGameState, HydratedBridgesGameState> = {
    ...BridgesRuntime,
    gameUI: {
        component: GameTable,
        load: async () => GameTable,
        mount: mountDynamicComponent
    },
    sessionClass: BridgesGameSession,
    colorizer: new BridgesColorizer(),
    playerColorPalette: BridgesPalette
}
