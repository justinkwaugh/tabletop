import type { GameUIRuntime } from '@tabletop/frontend-components/definition/gameUiDefinition'
import { PaxRuntime, type HydratedPaxGameState, type PaxGameState } from '@tabletop/pax-pamir'
import { mountDynamicComponent } from '@tabletop/frontend-components/utils/dynamicComponent'
import GameTable from '../components/GameTable.svelte'
import { PaxGameSession } from '$lib/model/session.svelte.js'
import { PaxColorizer } from './colorizer.js'
import { PaxSeatPalette } from './seatPalette.js'
import '../../app.css'

export const PaxUiRuntime: GameUIRuntime<PaxGameState, HydratedPaxGameState> = {
    ...PaxRuntime,
    gameUI: {
        component: GameTable,
        load: async () => GameTable,
        mount: mountDynamicComponent
    },
    sessionClass: PaxGameSession,
    colorizer: new PaxColorizer(),
    playerColorPalette: PaxSeatPalette
}
