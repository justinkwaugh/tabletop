import './styles.css'
import { Definition } from '@tabletop/1848'
import type { HydratedState1848, State1848 } from '@tabletop/1848'
import {
    DefaultColorizer,
    mountDynamicComponent,
    type GameUIRuntime
} from '@tabletop/frontend-components'
import { Session1848 } from './session.svelte.js'
import Table from './Table.svelte'

export const UiRuntime: GameUIRuntime<State1848, HydratedState1848> = {
    ...Definition.runtime,
    gameUI: { component: Table, load: async () => Table, mount: mountDynamicComponent },
    sessionClass: Session1848,
    colorizer: new DefaultColorizer()
}
