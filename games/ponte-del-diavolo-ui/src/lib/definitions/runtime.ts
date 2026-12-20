import type {
    GameUIRuntime,
    PlayerColorPalette
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { Color } from '@tabletop/common'
import type { HydratedPonteGameState, PonteGameState } from '@tabletop/ponte-del-diavolo'
import { PonteRuntime } from '@tabletop/ponte-del-diavolo'
import { mountDynamicComponent } from '@tabletop/frontend-components/utils/dynamicComponent'
import { PonteGameColorizer } from './colorizer.js'
import GameTable from '../components/GameTable.svelte'
import { PonteGameSession } from '$lib/model/session.svelte.js'
import '../../app.css'

const pontePlayerColorPalette: PlayerColorPalette = {
    [Color.White]: { fill: '#eee3c8', text: '#2a241a', contrast: '#2a241a' },
    [Color.Black]: { fill: '#18181a', text: '#f2efe8', contrast: '#f2efe8' },
    [Color.Red]: { fill: '#b13c32', text: '#ffffff', contrast: '#ffffff' },
    [Color.Orange]: { fill: '#f97316', text: '#ffffff', contrast: '#ffffff' },
    [Color.Yellow]: { fill: '#f3c244', text: '#1b1b1b', contrast: '#1b1b1b' },
    [Color.Green]: { fill: '#3fa96a', text: '#ffffff', contrast: '#ffffff' },
    [Color.Blue]: { fill: '#2f6bbf', text: '#ffffff', contrast: '#ffffff' },
    [Color.Purple]: { fill: '#8a55a8', text: '#ffffff', contrast: '#ffffff' },
    [Color.Pink]: { fill: '#e2589f', text: '#ffffff', contrast: '#ffffff' },
    [Color.Brown]: { fill: '#9a5a2e', text: '#ffffff', contrast: '#ffffff' },
    [Color.Gray]: { fill: '#9aa3a6', text: '#111111', contrast: '#111111' }
}

export const PonteUiRuntime: GameUIRuntime<PonteGameState, HydratedPonteGameState> = {
    ...PonteRuntime,
    gameUI: {
        component: GameTable,
        load: async () => GameTable,
        mount: mountDynamicComponent
    },
    sessionClass: PonteGameSession,
    colorizer: new PonteGameColorizer(),
    playerColorPalette: pontePlayerColorPalette
}
