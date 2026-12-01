import './styles.css'
import { Definition } from '@tabletop/1880-romania'
import type { HydratedStateRomania, StateRomania } from '@tabletop/1880-romania'
import {
    DefaultColorizer,
    mountDynamicComponent,
    type GameUIRuntime
} from '@tabletop/frontend-components'
import { SessionRomania } from './session.svelte.js'
import Table from './Table.svelte'

export const UiRuntime: GameUIRuntime<StateRomania, HydratedStateRomania> = {
    ...Definition.runtime,
    gameUI: { component: Table, load: async () => Table, mount: mountDynamicComponent },
    sessionClass: SessionRomania,
    colorizer: new DefaultColorizer()
}
