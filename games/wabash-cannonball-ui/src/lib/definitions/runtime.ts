import type { GameUIRuntime } from '@tabletop/frontend-components/definition/gameUiDefinition'
import {
    WabashRuntime,
    type HydratedWabashGameState,
    type WabashGameState
} from '@tabletop/wabash-cannonball'
import { mountDynamicComponent } from '@tabletop/frontend-components/utils/dynamicComponent'
import GameTable from '../components/GameTable.svelte'
import { WabashGameSession } from '$lib/model/session.svelte.js'
import { WabashColorizer } from './colorizer.js'
import { WabashSeatPalette } from './seatPalette.js'
import '../../app.css'

export const WabashUiRuntime: GameUIRuntime<WabashGameState, HydratedWabashGameState> = {
    ...WabashRuntime,
    gameUI: {
        component: GameTable,
        load: async () => GameTable,
        mount: mountDynamicComponent
    },
    sessionClass: WabashGameSession,
    colorizer: new WabashColorizer(),
    playerColorPalette: WabashSeatPalette
}
