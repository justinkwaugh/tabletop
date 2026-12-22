import type {
    GameUIRuntime,
    PlayerColorPalette
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { Color } from '@tabletop/common'
import type { HydratedStreetcarGameState, StreetcarGameState } from '@tabletop/streetcar-suburb'
import { StreetcarRuntime } from '@tabletop/streetcar-suburb'
import { mountDynamicComponent } from '@tabletop/frontend-components/utils/dynamicComponent'
import { StreetcarGameColorizer } from './colorizer.js'
import GameTable from '../components/GameTable.svelte'
import { StreetcarGameSession } from '$lib/model/session.svelte.js'
import '../../app.css'

const streetcarPlayerColorPalette: PlayerColorPalette = {
    [Color.Red]: { fill: '#d7322b', text: '#ffffff', contrast: '#ffffff' },
    [Color.Purple]: { fill: '#7b3a96', text: '#ffffff', contrast: '#ffffff' },
    [Color.White]: { fill: '#f1ede4', text: '#1b1b1b', contrast: '#1b1b1b' },
    [Color.Black]: { fill: '#1d2524', text: '#f1e6dc', contrast: '#f1e6dc' },
    [Color.Orange]: { fill: '#f97316', text: '#ffffff', contrast: '#ffffff' },
    [Color.Yellow]: { fill: '#f3c244', text: '#1b1b1b', contrast: '#1b1b1b' },
    [Color.Green]: { fill: '#3fa96a', text: '#ffffff', contrast: '#ffffff' },
    [Color.Blue]: { fill: '#3f6fd0', text: '#ffffff', contrast: '#ffffff' },
    [Color.Pink]: { fill: '#e2589f', text: '#ffffff', contrast: '#ffffff' },
    [Color.Brown]: { fill: '#9a5a2e', text: '#ffffff', contrast: '#ffffff' },
    [Color.Gray]: { fill: '#9aa3a6', text: '#111111', contrast: '#111111' }
}

export const StreetcarUiRuntime: GameUIRuntime<StreetcarGameState, HydratedStreetcarGameState> = {
    ...StreetcarRuntime,
    gameUI: {
        component: GameTable,
        load: async () => GameTable,
        mount: mountDynamicComponent
    },
    sessionClass: StreetcarGameSession,
    colorizer: new StreetcarGameColorizer(),
    playerColorPalette: streetcarPlayerColorPalette
}
