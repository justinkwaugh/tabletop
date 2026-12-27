import type {
    GameUIRuntime,
    PlayerColorPalette
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { Color } from '@tabletop/common'
import type { HydratedKingsValleyGameState, KingsValleyGameState } from '@tabletop/kings-valley'
import { KingsValleyRuntime } from '@tabletop/kings-valley'
import { mountDynamicComponent } from '@tabletop/frontend-components/utils/dynamicComponent'
import { KingsValleyGameColorizer } from './colorizer.js'
import GameTable from '../components/GameTable.svelte'
import { KingsValleyGameSession } from '$lib/model/session.svelte.js'
import '../../app.css'

const kingsValleyPlayerColorPalette: PlayerColorPalette = {
    [Color.White]: { fill: '#d6a62c', text: '#17140f', contrast: '#17140f' },
    [Color.Black]: { fill: '#1d2524', text: '#f1e6dc', contrast: '#f1e6dc' },
    [Color.Red]: { fill: '#e2513f', text: '#ffffff', contrast: '#ffffff' },
    [Color.Orange]: { fill: '#f97316', text: '#ffffff', contrast: '#ffffff' },
    [Color.Yellow]: { fill: '#f3c244', text: '#1b1b1b', contrast: '#1b1b1b' },
    [Color.Green]: { fill: '#3fa96a', text: '#ffffff', contrast: '#ffffff' },
    [Color.Blue]: { fill: '#3f8fd0', text: '#ffffff', contrast: '#ffffff' },
    [Color.Purple]: { fill: '#8a55a8', text: '#ffffff', contrast: '#ffffff' },
    [Color.Pink]: { fill: '#e2589f', text: '#ffffff', contrast: '#ffffff' },
    [Color.Brown]: { fill: '#9a5a2e', text: '#ffffff', contrast: '#ffffff' },
    [Color.Gray]: { fill: '#9aa3a6', text: '#111111', contrast: '#111111' }
}

export const KingsValleyUiRuntime: GameUIRuntime<
    KingsValleyGameState,
    HydratedKingsValleyGameState
> = {
    ...KingsValleyRuntime,
    gameUI: {
        component: GameTable,
        load: async () => GameTable,
        mount: mountDynamicComponent
    },
    sessionClass: KingsValleyGameSession,
    colorizer: new KingsValleyGameColorizer(),
    playerColorPalette: kingsValleyPlayerColorPalette
}
