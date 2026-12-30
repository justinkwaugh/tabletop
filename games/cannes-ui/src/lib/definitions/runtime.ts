import type {
    GameUIRuntime,
    PlayerColorPalette
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { Color } from '@tabletop/common'
import {
    CannesRuntime,
    type CannesProjectedState,
    type HydratedCannesGameState
} from '@tabletop/cannes'
import { mountDynamicComponent } from '@tabletop/frontend-components/utils/dynamicComponent'
import { CannesColorizer } from './colorizer.js'
import GameTable from '../components/GameTable.svelte'
import { CannesGameSession } from '$lib/model/session.svelte.js'
import '../../app.css'

const LIGHT = '#ffffff'
const DARK = '#1c1712'

const palette: PlayerColorPalette = {
    [Color.Red]: { fill: '#d2402f', text: LIGHT, contrast: LIGHT },
    [Color.Blue]: { fill: '#2c63b4', text: LIGHT, contrast: LIGHT },
    [Color.Yellow]: { fill: '#f0b320', text: DARK, contrast: DARK },
    [Color.Black]: { fill: '#3a3634', text: LIGHT, contrast: LIGHT },
    [Color.Green]: { fill: '#2b8f50', text: LIGHT, contrast: LIGHT },
    [Color.Purple]: { fill: '#8d4fbd', text: LIGHT, contrast: LIGHT },
    [Color.Orange]: { fill: '#e67a22', text: DARK, contrast: DARK },
    [Color.White]: { fill: '#f7f2e8', text: DARK, contrast: DARK },
    [Color.Pink]: { fill: '#e07bb0', text: DARK, contrast: DARK },
    [Color.Brown]: { fill: '#8a5a33', text: LIGHT, contrast: LIGHT },
    [Color.Gray]: { fill: '#9b9a9c', text: DARK, contrast: DARK }
}

export const CannesUiRuntime: GameUIRuntime<CannesProjectedState, HydratedCannesGameState> = {
    ...CannesRuntime,
    gameUI: {
        component: GameTable,
        load: async () => GameTable,
        mount: mountDynamicComponent
    },
    sessionClass: CannesGameSession,
    colorizer: new CannesColorizer(),
    playerColorPalette: palette
}
