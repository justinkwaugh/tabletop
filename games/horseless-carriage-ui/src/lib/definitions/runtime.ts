import type {
    GameUIRuntime,
    PlayerColorPalette
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { Color } from '@tabletop/common'
import {
    HorselessRuntime,
    type HorselessProjectedState,
    type HydratedHorselessGameState
} from '@tabletop/horseless-carriage'
import { mountDynamicComponent } from '@tabletop/frontend-components/utils/dynamicComponent'
import { HorselessGameColorizer } from './colorizer.js'
import GameTable from '../components/GameTable.svelte'
import { HorselessGameSession } from '$lib/model/session.svelte.js'
import '../../app.css'

// The enamel of the brand signs in the box.
const ink = '#141312'
const white = '#fbf9f4'
const palette: PlayerColorPalette = {
    [Color.Red]: { fill: '#d0382b', text: white, contrast: white },
    [Color.Blue]: { fill: '#3a59ad', text: white, contrast: white },
    [Color.Yellow]: { fill: '#f2c62f', text: ink, contrast: ink },
    [Color.Green]: { fill: '#5cb45c', text: ink, contrast: ink },
    [Color.Purple]: { fill: '#8558b0', text: white, contrast: white },
    [Color.Black]: { fill: '#2c2a28', text: white, contrast: white },
    [Color.White]: { fill: '#fbf9f4', text: ink, contrast: ink },
    [Color.Orange]: { fill: '#e07b28', text: ink, contrast: ink },
    [Color.Pink]: { fill: '#dd7ba6', text: ink, contrast: ink },
    [Color.Brown]: { fill: '#7f5330', text: white, contrast: white },
    [Color.Gray]: { fill: '#9a9a9c', text: ink, contrast: ink }
}

export const HorselessUiRuntime: GameUIRuntime<
    HorselessProjectedState,
    HydratedHorselessGameState
> = {
    ...HorselessRuntime,
    gameUI: {
        component: GameTable,
        load: async () => GameTable,
        mount: mountDynamicComponent
    },
    sessionClass: HorselessGameSession,
    colorizer: new HorselessGameColorizer(),
    playerColorPalette: palette
}
