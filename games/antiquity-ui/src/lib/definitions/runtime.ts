import type {
    GameUIRuntime,
    PlayerColorPalette
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { Color } from '@tabletop/common'
import {
    AntiquityRuntime,
    type AntiquityProjectedState,
    type HydratedAntiquityGameState
} from '@tabletop/antiquity'
import { mountDynamicComponent } from '@tabletop/frontend-components/utils/dynamicComponent'
import { AntiquityGameColorizer } from './colorizer.js'
import GameTable from '../components/GameTable.svelte'
import { AntiquityGameSession } from '$lib/model/session.svelte.js'
import '../../app.css'

// The colors of the painted wooden men, a little deeper than the box's so that white reads on them.
const palette: PlayerColorPalette = {
    [Color.Red]: { fill: '#ad3226', text: '#fff8e4', contrast: '#fff8e4' },
    [Color.Blue]: { fill: '#2c5f9e', text: '#fff8e4', contrast: '#fff8e4' },
    [Color.Yellow]: { fill: '#dba51f', text: '#22180f', contrast: '#22180f' },
    [Color.Black]: { fill: '#322f2c', text: '#fff8e4', contrast: '#fff8e4' },
    [Color.White]: { fill: '#f3efe4', text: '#22180f', contrast: '#22180f' },
    [Color.Orange]: { fill: '#d2691e', text: '#fff8e4', contrast: '#fff8e4' },
    [Color.Green]: { fill: '#2f7440', text: '#fff8e4', contrast: '#fff8e4' },
    [Color.Purple]: { fill: '#6b3f8f', text: '#fff8e4', contrast: '#fff8e4' },
    [Color.Pink]: { fill: '#cf5a93', text: '#fff8e4', contrast: '#fff8e4' },
    [Color.Brown]: { fill: '#7b4a26', text: '#fff8e4', contrast: '#fff8e4' },
    [Color.Gray]: { fill: '#8c8f8d', text: '#22180f', contrast: '#22180f' }
}

export const AntiquityUiRuntime: GameUIRuntime<
    AntiquityProjectedState,
    HydratedAntiquityGameState
> = {
    ...AntiquityRuntime,
    gameUI: {
        component: GameTable,
        load: async () => GameTable,
        mount: mountDynamicComponent
    },
    sessionClass: AntiquityGameSession,
    colorizer: new AntiquityGameColorizer(),
    playerColorPalette: palette
}
