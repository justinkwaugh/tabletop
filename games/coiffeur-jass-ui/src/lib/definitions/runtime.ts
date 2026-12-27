import type {
    GameUIRuntime,
    PlayerColorPalette
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { Color } from '@tabletop/common'
import { DefaultColorizer } from '@tabletop/frontend-components'
import { mountDynamicComponent } from '@tabletop/frontend-components/utils/dynamicComponent'
import { CoiffeurJassRuntime } from '@tabletop/coiffeur-jass'
import type {
    HydratedCoiffeurJassGameState,
    CoiffeurJassProjectedState
} from '@tabletop/coiffeur-jass'
import GameTable from '../components/GameTable.svelte'
import { CoiffeurJassGameSession } from '$lib/model/session.svelte.js'
import '../../app.css'

const coiffeurJassPlayerColorPalette: PlayerColorPalette = {
    [Color.Red]: { fill: '#b8322a', text: '#ffffff', contrast: '#ffffff' },
    [Color.Blue]: { fill: '#2c5f9e', text: '#ffffff', contrast: '#ffffff' },
    [Color.Green]: { fill: '#c9a227', text: '#000000', contrast: '#000000' }
}

export const CoiffeurJassUiRuntime: GameUIRuntime<
    CoiffeurJassProjectedState,
    HydratedCoiffeurJassGameState
> = {
    ...CoiffeurJassRuntime,
    gameUI: {
        component: GameTable,
        load: async () => GameTable,
        mount: mountDynamicComponent
    },
    sessionClass: CoiffeurJassGameSession,
    colorizer: new DefaultColorizer(),
    playerColorPalette: coiffeurJassPlayerColorPalette
}
