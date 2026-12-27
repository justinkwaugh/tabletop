import type {
    GameUIRuntime,
    PlayerColorPalette
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { Color } from '@tabletop/common'
import {
    RoadsAndBoatsRuntime,
    type HydratedRoadsAndBoatsGameState,
    type RoadsAndBoatsProjectedState
} from '@tabletop/roads-and-boats'
import { mountDynamicComponent } from '@tabletop/frontend-components/utils/dynamicComponent'
import { RoadsAndBoatsColorizer } from './colorizer.js'
import GameTable from '../components/GameTable.svelte'
import { RoadsAndBoatsGameSession } from '$lib/model/session.svelte.js'
import '../../app.css'

const LIGHT = '#ffffff'
const DARK = '#1d1713'

const palette: PlayerColorPalette = {
    [Color.Red]: { fill: '#c8372d', text: LIGHT, contrast: LIGHT },
    [Color.Blue]: { fill: '#2f6fc0', text: LIGHT, contrast: LIGHT },
    [Color.Yellow]: { fill: '#f2c230', text: DARK, contrast: DARK },
    [Color.Green]: { fill: '#2b8f50', text: LIGHT, contrast: LIGHT },
    [Color.Purple]: { fill: '#9a55c9', text: LIGHT, contrast: LIGHT },
    [Color.Orange]: { fill: '#e67a22', text: DARK, contrast: DARK },
    [Color.Black]: { fill: '#3d3840', text: LIGHT, contrast: LIGHT },
    [Color.White]: { fill: '#f7f2e8', text: DARK, contrast: DARK },
    [Color.Pink]: { fill: '#e07bb0', text: DARK, contrast: DARK },
    [Color.Brown]: { fill: '#8a5a33', text: LIGHT, contrast: LIGHT },
    [Color.Gray]: { fill: '#9b9a9c', text: DARK, contrast: DARK }
}

export const RoadsAndBoatsUiRuntime: GameUIRuntime<
    RoadsAndBoatsProjectedState,
    HydratedRoadsAndBoatsGameState
> = {
    ...RoadsAndBoatsRuntime,
    gameUI: {
        component: GameTable,
        load: async () => GameTable,
        mount: mountDynamicComponent
    },
    sessionClass: RoadsAndBoatsGameSession,
    colorizer: new RoadsAndBoatsColorizer(),
    playerColorPalette: palette
}
