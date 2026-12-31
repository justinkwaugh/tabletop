import type {
    GameUIRuntime,
    PlayerColorPalette
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { Color } from '@tabletop/common'
import { DefaultColorizer } from '@tabletop/frontend-components'
import { mountDynamicComponent } from '@tabletop/frontend-components/utils/dynamicComponent'
import { ViraRuntime, type HydratedViraGameState, type ViraProjectedState } from '@tabletop/vira'
import GameTable from '../components/GameTable.svelte'
import { ViraGameSession } from '$lib/model/session.svelte.js'
import '../../app.css'

const viraPlayerColorPalette: PlayerColorPalette = {
    [Color.Red]: { fill: '#b8322a', text: '#ffffff', contrast: '#ffffff' },
    [Color.Blue]: { fill: '#4a86d0', text: '#ffffff', contrast: '#ffffff' },
    [Color.Green]: { fill: '#3f8f4f', text: '#ffffff', contrast: '#ffffff' }
}

export const ViraUiRuntime: GameUIRuntime<ViraProjectedState, HydratedViraGameState> = {
    ...ViraRuntime,
    gameUI: {
        component: GameTable,
        load: async () => GameTable,
        mount: mountDynamicComponent
    },
    sessionClass: ViraGameSession,
    colorizer: new DefaultColorizer(),
    playerColorPalette: viraPlayerColorPalette
}
