import type { GameUIRuntime } from '@tabletop/frontend-components/definition/gameUiDefinition'
import type { ZarkCityProjectedState, HydratedZarkCityGameState } from '@tabletop/zark-city'
import { ZarkCityRuntime } from '@tabletop/zark-city'
import { mountDynamicComponent } from '@tabletop/frontend-components/utils/dynamicComponent'
import { PyramidColorizer, pyramidPlayerColorPalette } from '@tabletop/card-territory-ui'
import GameTable from '../components/GameTable.svelte'
import { ZarkCityGameSession } from '$lib/model/session.svelte.js'
import '../../app.css'

export const ZarkCityUiRuntime: GameUIRuntime<ZarkCityProjectedState, HydratedZarkCityGameState> = {
    ...ZarkCityRuntime,
    gameUI: {
        component: GameTable,
        load: async () => GameTable,
        mount: mountDynamicComponent
    },
    sessionClass: ZarkCityGameSession,
    colorizer: new PyramidColorizer(),
    playerColorPalette: pyramidPlayerColorPalette
}
