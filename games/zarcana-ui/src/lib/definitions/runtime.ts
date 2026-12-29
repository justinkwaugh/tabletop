import type { GameUIRuntime } from '@tabletop/frontend-components/definition/gameUiDefinition'
import type { ZarcanaProjectedState, HydratedZarcanaGameState } from '@tabletop/zarcana'
import { ZarcanaRuntime } from '@tabletop/zarcana'
import { mountDynamicComponent } from '@tabletop/frontend-components/utils/dynamicComponent'
import { PyramidColorizer, pyramidPlayerColorPalette } from '@tabletop/card-territory-ui'
import GameTable from '../components/GameTable.svelte'
import { ZarcanaGameSession } from '$lib/model/session.svelte.js'
import '../../app.css'

export const ZarcanaUiRuntime: GameUIRuntime<ZarcanaProjectedState, HydratedZarcanaGameState> = {
    ...ZarcanaRuntime,
    gameUI: {
        component: GameTable,
        load: async () => GameTable,
        mount: mountDynamicComponent
    },
    sessionClass: ZarcanaGameSession,
    colorizer: new PyramidColorizer(),
    playerColorPalette: pyramidPlayerColorPalette
}
